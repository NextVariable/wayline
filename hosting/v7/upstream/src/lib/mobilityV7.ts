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
