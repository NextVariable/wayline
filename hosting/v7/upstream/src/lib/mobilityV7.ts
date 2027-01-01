const minute = 60000;
export type RouteEvidence={days:number;extra:number};
// A confirmed margin and a slower new quote already cover part of the observed delay.
export function routeAllowance(history:RouteEvidence|null|undefined,buffer:number,increase=0){
  if(!history||!Number.isInteger(history.days)||history.days<3||history.days>5||
    !Number.isInteger(history.extra)||history.extra>30||history.extra%5!==0)return 0;
  const remaining=history.extra-buffer-Math.max(0,increase);
  return remaining>=5?remaining:0;
}
export interface Timing {
  start:number; now:number; available:number; travel:number;
  early:number; buffer:number; preparation:number; delay:number;
}

export function leaveBy(t:Timing) {
  if (![t.start,t.now,t.available,t.travel,t.early,t.buffer,t.preparation,t.delay].every(Number.isFinite) ||
    [t.travel,t.early,t.buffer,t.preparation,t.delay].some(n=>n<0) || t.now>=t.start) return null;
  const target=t.start-t.early*minute;
  const edge=target-t.travel*minute;
  const leave=edge-t.buffer*minute;
  const prepare=leave-t.preparation*minute;
  const earliest=Math.max(t.available,t.now);
  const arrival=Math.max(leave,earliest)+t.travel*minute;
  const scenario=Math.max(earliest,leave)+t.delay*minute+t.travel*minute;
  const slack=Math.floor((target-arrival)/minute);
  const late=Math.max(0,Math.ceil((arrival-t.start)/minute));
  const phase=late?'late':slack<0?'target':earliest>leave?'buffer':t.now>=leave?'go':
    t.now>=prepare?'prepare':'quiet';
  return {target,edge,leave,prepare,arrival,scenario,slack,late,phase,
    scenarioSlack:Math.floor((target-scenario)/minute)};
}

export function signal(plan:ReturnType<typeof leaveBy>, baseline:number, now:number) {
  if (!plan) return '';
  if (plan.late) return '预计无法按时到达，请查看备选路线';
  if (plan.slack<0) return '提前到场目标可能无法满足';
  if (now>=plan.leave) return '已到建议出发时间，请核对行程';
  if (plan.phase==='buffer') return '上一项安排将占用出行预留';
  if (now>=plan.prepare) return '建议开始准备出发';
  if (baseline-plan.leave>=5*minute) return '建议出发时间已提前，请核对';
  return '';
}

export function calendarAlarm(leave:number,prepare:number,now:number) {
  if (![leave,prepare,now].every(Number.isFinite)||leave<=now||prepare>leave) return '';
  const stamp=(ms:number)=>new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const alarm=(at:number)=>['BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Check Wayline',
    'TRIGGER;VALUE=DATE-TIME:'+stamp(at),'END:VALARM'];
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Wayline//Trip check//EN',
    'BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@wayline','DTSTAMP:'+stamp(now),
    'DTSTART:'+stamp(leave),'DTEND:'+stamp(leave+minute),'SUMMARY:Wayline 出发提醒',
    ...(prepare>now&&prepare<leave?alarm(prepare):[]),...alarm(leave),
    'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}

// Only accept a single explicit constraint. The original sentence stays in the input.
export function parseVisitIntent(raw:string,opening:number,end:number) {
  const dayStart=Math.floor((opening+28800000)/86400000)*86400000-28800000;
  if(![opening,end].every(Number.isSafeInteger)||end<=opening||end>dayStart+86400000)return;
  const digits="零一二三四五六七八九";
  const text=raw.normalize("NFKC").trim().replace(/[。！!]$/,"").replace(/两/g,"二")
    .replace(/[零一二三四五六七八九十]+/g,s=>{
      if(/^十[一二三四五六七八九]?$/.test(s))return String(10+Math.max(0,digits.indexOf(s.slice(1))));
      if(/^[二三四五六七八九]十[一二三四五六七八九]?$/.test(s))return String(10*digits.indexOf(s[0])+Math.max(0,digits.indexOf(s.slice(2))));
      return /^零?[零一二三四五六七八九]$/.test(s)?String(digits.indexOf(s.slice(-1))):s;
    });
  const stay=text.match(/^(?:我想|我要|我)?(?:只参加最后|至少(?:待|留|参加)|留够|待够|参加最后)(半小时|\d{1,3}分钟|\d小时半?)$/);
  if(stay){
    const unit=stay[1];
    const minutes=unit==="半小时"?30:parseInt(unit)*(unit.includes("小时")?60:1)+(unit.endsWith("半")?30:0);
    const target=end-minutes*minute;
    if(target>opening&&target<end)return {kind:"duration" as const,opening,end,target};
    return;
  }
  const time=text.match(/^(?:我想|我要|我)?(?:赶上|赶|最晚)?(早上|上午|下午|晚上)?(?:(\d{1,2}):(\d{2})|(\d{1,2})点(?:(半)|(?:([0-9]{1,2})分?)|整)?)(?:前到场?|到场?|的(?:交流|路演|圆桌|分享|会议|演讲|签到))?$/);
  if(!time)return;
  let hour=Number(time[2]??time[4]);
  const mins=time[5]?30:Number(time[3]??time[6]??0);
  if(mins>59||hour>23||(!time[1]&&!time[2]&&hour<=12))return;
  if(time[1]){
    if(hour<1||hour>11)return;
    if(time[1]==="下午"||time[1]==="晚上")hour+=12;
  }
  const target=dayStart+(hour*60+mins)*minute;
  if(target>opening&&target<end)return {kind:"moment" as const,opening,end,target};
}

type DayEvent={title:string;opening:number;end:number;canArrive:boolean;canCarry:boolean};
type Deadline={kind:"duration"|"moment";opening:number;end:number;target:number};
type DayRequest={important:number[];prefer?:boolean;constraints:{index:number;goal:Deadline;minimum:number}[]};

// Resolve event identities before interpreting times. Never apply a partial sentence.
export function parseDayIntent(raw:string,events:DayEvent[]):DayRequest|{error:string}{
  const clauses=raw.normalize("NFKC").trim().replace(/[。!]$/,"").split(/[,;、。\n]/).map(s=>s.trim());
  if(!raw.trim()||raw.length>160||clauses.length>12||clauses.some(s=>!s))return {error:"请用逗号分开每个要求，每次最多 12 条。"};
  const ordinals="一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四 十五 十六 十七".split(" ");
  const limits=new Map<number,{moment?:Deadline;duration?:Deadline}>();
  const important=new Set<number>();
  let prefer:boolean|undefined;
  for(const clause of clauses){
    const transit=/^(?:有余量就|有时间就|来得及就|尽量|优先)(?:坐|用)?(?:公共交通|公交地铁|地铁|公交)$/.test(clause);
    if(transit||/^(?:时间优先|最快优先|怎么快怎么走)$/.test(clause)){
      if(prefer!==undefined&&prefer!==transit)return {error:"时间和公共交通都写了优先，请选一个。"};
      prefer=transit;continue;
    }
    const position=clause.match(/^第(\d{1,2}|[一二三四五六七八九十]+)场/);
    let index=-1,rest="";
    if(position){
      index=/^\d+$/.test(position[1])?Number(position[1])-1:ordinals.indexOf(position[1]);
      rest=clause.slice(position[0].length);
    }else{
      const matches=events.map((e,i)=>({title:e.title.normalize("NFKC").trim(),i}))
        .filter(e=>e.title&&clause.startsWith(e.title));
      if(matches.length!==1)return {error:"请用下方的场次编号指明日程，例如“第二场至少待20分钟”。"};
      index=matches[0].i;rest=clause.slice(matches[0].title.length);
    }
    const event=events[index];
    if(!event||index>=17)return {error:"没有找到这个场次，请核对下方顺序。"};
    if(!index&&!event.canArrive)return {error:"请启用本次定位安排首程，或单独设置首程提醒。"};
    if(!event.canArrive)return {error:"第"+(index+1)+"场缺少可核实的现场转场，请先核对地点或订单。"};
    if(/^(?:必须准时|不能迟到|最重要|很重要)$/.test(rest.trim())){
      important.add(index);continue;
    }
    const goal=parseVisitIntent(rest.trim(),event.opening,event.end);
    if(!goal)return {error:"第"+(index+1)+"场请写活动时段内的明确时间，或短于全场的参与时长。"};
    const entry=limits.get(index)??{};
    if(entry[goal.kind]&&entry[goal.kind]?.target!==goal.target)return {error:"第"+(index+1)+"场有两个不同的同类要求，请保留一个。"};
    entry[goal.kind]=goal;limits.set(index,entry);
  }
  const constraints:DayRequest["constraints"]=[];
  for(const [index,{duration,moment}] of limits){
    const goal=moment&&(!duration||moment.target<=duration.target)?moment:duration!;
    const minimum=duration?(duration.end-duration.target)/minute:0;
    if(minimum>180)return {error:"连续转场最多保护 180 分钟的停留，请缩短时长或单独设置。"};
    if(minimum&&index<events.length-1&&!events[index].canCarry)
      return {error:"第"+(index+1)+"场之后的转场无法核实，不能保证停留时长，请单独安排。"};
    constraints.push({index,goal,minimum});
  }
  return {prefer,important:[...important].sort((a,b)=>a-b),constraints:constraints.sort((a,b)=>a.index-b.index)};
}

interface TrackedTransfer {
  history?:RouteEvidence;
  id:string; start:number; mode:string; important?:boolean; paused?:boolean; changed?:boolean;
  repeat:boolean; done?:string; departed?:string; skip?:string; notBefore?:number; stayUntil?:number;
  early:number; buffer:number; preparation:number; travel:number;
  report?:{personal?:number;at:number;start:number;travel?:number;ready?:number;leave?:number;msg:string;
    alternative?:{mode:string;travel:number}};
}

// Reduce the live rules to a single next decision. Never reuse an old forecast as current traffic.
export function nextDecision(legs:TrackedTransfer[],now:number){
  const local=(n:number)=>new Date(n+28800000).toISOString();
  const today=local(now).slice(0,10);
  const time=(n:number)=>local(n).slice(11,16);
  const label=(mode:string)=>mode==="driving"?"驾车":mode==="walking"?"步行":"公交地铁";
  const candidates=[];
  for(const leg of legs){
    if(leg.done===today||leg.skip===today||(leg.paused&&!leg.changed))continue;
    const r=leg.report;
    const start=leg.repeat?r?.start:leg.start;
    if(!start||local(start).slice(0,10)!==today||start<=now)continue;
    const target=(leg.important?"重要安排 · ":"")+time(start)+" 到场";
    const item=(rank:number,at:number,action:string,detail:string)=>({id:leg.id,rank,at,action,detail,target,important:!!leg.important});
    if(leg.changed){
      candidates.push(item(2,start,"重新核对日程","安排有变，原提醒已暂停"));continue;
    }
    if(leg.departed===today){
      candidates.push(item(3,start,"正在途中","到达后标记，更新后续转场"));continue;
    }
    const current=r&&r.start===start&&now>=r.at&&now-r.at<=5*minute?r:undefined;
    if(r&&r.start===start&&!r.travel&&r.msg){
      candidates.push(item(1,start,"核对这段行程",current?.msg||"上次未能确认行程，请更新后再出发"));continue;
    }
    const travel=current?.travel??leg.travel;
    const ready=Math.max(now,leg.stayUntil||0,r?.start===start?r.ready??leg.notBefore??0:leg.notBefore||0);
    const allowance=current?.leave!=null?current.personal||0:routeAllowance(leg.history,leg.buffer,travel-leg.travel);
    const leave=current?.leave??start-(travel+leg.early+leg.buffer+allowance)*minute;
    const edge=start-travel*minute;
    const basis=(current?time(current.at)+" 复核":"按原计划估算，请核对路况")+
      (allowance?" · 同向记录多留 "+allowance+" 分钟":"");
    if(ready>edge){
      const alt=current?.alternative;
      const late=Math.ceil((ready-edge)/minute);
      if(alt&&ready+alt.travel*minute<=start){
        candidates.push(item(0,start-alt.travel*minute,"可改用"+label(alt.mode)+"，最迟 "+time(start-alt.travel*minute)+" 走",
          "原方式预计晚 "+late+" 分钟 · 备选不含早到和缓冲"));continue;
      }
      candidates.push(item(0,edge,"预计晚 "+late+" 分钟，核对路线", (ready>now?"最早 "+time(ready)+" 能走 · ":"")+basis));continue;
    }
    const prepare=leave-leg.preparation*minute;
    const action=ready>leave?"预留不足，最迟 "+time(edge)+" 走":now>=leave?"现在出发":now>=prepare?"开始准备，"+time(leave)+" 出发":time(prepare)+" 准备，"+time(leave)+" 出发";
    candidates.push(item(ready>leave||now>=leave?1:now>=prepare?2:4,prepare,action,
      label(leg.mode)+"约 "+travel+" 分钟 · "+basis));
  }
  return candidates.sort((a,b)=>a.rank-b.rank||(a.rank<3?Number(b.important)-Number(a.important):0)||a.at-b.at)[0];
}

// A planning instruction belongs to the local trip editor. No model call or save.
export function tripRequest(raw:string){
  const q=raw.normalize("NFKC").trim().replace(/[。!]+$/,"");
  const lead=q.match(/^(?:请)?(?:帮我|给我)?(?:安排|规划|排)(?:一下|好)?(?:我)?(今天|明天|这天|当天|这趟|整趟|全天)?(?:的)?(?:行程|出行|路线|转场|安排)?(?=$|[,:、\s])/);
  const constraint=/^(?:第[一二三四五六七八九十0-9]+场.*(?:重要|准时|迟到|至少|前到|留够|待够)|(?:优先|尽量|有时间就|来得及就)(?:用|坐)?(?:公交|地铁|公共交通)|时间优先|最快优先|怎么快怎么走)/;
  if(!lead&&(!constraint.test(q)||/[?？]|吗$/.test(q)))return;
  const text=q.slice(lead?.[0].length??0).replace(/^[,:、\s]+/,"");
  return {text,day:lead?.[1]==="今天"?0:lead?.[1]==="明天"?1:undefined};
}

type JourneyDeadline={id:string;targetId:string;at:number;until:number;leave:number;target:number;shortfall:number;count:number;action:string;detail:string};
export function dayFocus(legs:TrackedTransfer[],now:number,deadline?:JourneyDeadline){
  const first=nextDecision(legs,now);
  const date=(at:number)=>new Date(at+28800000).toISOString().slice(0,10);
  const today=date(now);
  const moving=legs.find(w=>w.departed===today&&w.done!==today&&!w.paused&&w.skip!==today&&
    !w.repeat&&w.start<=now&&now-w.start<90*minute);
  if(moving&&(!first||first.rank>1))return {id:moving.id,rank:2,at:moving.start,target:"已过预计到场时间",action:"到达了吗？",detail:"标记到达后，按实际时间核对下一程。",important:!!moving.important};
  if(deadline&&now>=deadline.at&&deadline.until>now&&deadline.leave>now&&
    date(deadline.target)===today&&[deadline.id,deadline.targetId].every(id=>legs.some(w=>w.id===id&&!w.paused&&!w.changed&&w.done!==today&&w.departed!==today&&w.skip!==today))&&
    (!first||first.id===deadline.targetId||first.rank>2&&first.at>=deadline.leave)){
    return {id:deadline.id,rank:1,at:deadline.leave,target:deadline.count+" 段联动 · "+new Date(deadline.target+28800000).toISOString().slice(11,16)+" 到场",action:deadline.action,detail:deadline.detail,chain:true,important:true};
  }
  return first;
}
