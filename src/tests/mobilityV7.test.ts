import { it,expect } from "vitest";
import { leaveBy,signal,calendarAlarm,readTimeDefaults } from "../lib/mobilityV7";
const min=60000;
const t={start:540*min,now:420*min,available:420*min,early:15,buffer:10,preparation:30,travel:40,delay:15};
const p=leaveBy(t)!;
it("deducts each reserve once",()=>{
  expect([p.prepare,p.leave,p.edge,p.arrival]).toEqual([445,475,485,515].map(n=>n*min));
});
it("replans after 12 minutes of congestion",()=>{
  const q=leaveBy({...t,travel:52})!;
  expect([q.prepare,q.leave]).toEqual([433*min,463*min]);
  expect(signal(q,p.leave,t.now)).toContain("提前");
});
it("leaves stable trips quiet",()=>expect(signal(p,p.leave,t.now)).toBe(""));
it("does not confuse a missed target with lateness",()=>{
  const q=leaveBy({...t,available:490*min})!;
  expect(q.phase).toBe("target");expect(q.late).toBe(0);
});
it("respects the previous meeting",()=>expect(leaveBy({...t,available:515*min})?.late).toBe(15));
it("previews a delay without changing the original choice",()=>{
  expect(p.scenarioSlack).toBe(-5);expect(p.slack).toBe(10);
});
it("stops for expired or invalid trips",()=>{
  expect(leaveBy({...t,now:t.start})).toBeNull();expect(leaveBy({...t,travel:NaN})).toBeNull();
  expect(signal(null,t.start,t.now)).toBe("");
});
it("exports alarms without personal identifiers and drops expired alarms",()=>{
  const data=calendarAlarm(p.leave,p.prepare,t.now);
  expect(data.match(/BEGIN:VALARM/g)).toHaveLength(2);
  expect(data).not.toContain("LOCATION");
  expect(calendarAlarm(p.leave,p.prepare,p.prepare).match(/BEGIN:VALARM/g)).toHaveLength(1);
  expect(calendarAlarm(p.leave,p.prepare,p.leave)).toBe("");
});
it("reads explicitly saved preparation and early arrival defaults",()=>{
  expect(readTimeDefaults('{"prep":30,"early":10}')).toEqual({prep:30,early:10});
});
it("drops damaged, negative or missing timing preferences",()=>{
  for(const s of [null,"oops",'{"prep":999,"early":-1}']) expect(readTimeDefaults(s)).toEqual({prep:0,early:0});
});
