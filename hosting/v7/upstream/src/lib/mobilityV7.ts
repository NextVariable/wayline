const minute = 60000;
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
    if(!index)return {error:"第一场的起点和到场目标请在首程提醒中设置。"};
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
