const minute = 60000;
export interface Timing {
  start:number; now:number; available:number; travel:number;
  early:number; buffer:number; preparation:number; delay:number;
}

export function leaveBy(t:Timing) {
  if (!Object.values(t).every(Number.isFinite) ||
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

export function readTimeDefaults(raw:string|null) {
  try {
    const v=JSON.parse(raw??"null");
    if([v?.prep,v?.early].every(n=>Number.isInteger(n)&&n>=0&&n<=120))
      return {prep:Number(v.prep),early:Number(v.early)};
  } catch { /* A damaged preference should not block a trip. */ }
  return {prep:0,early:0};
}
