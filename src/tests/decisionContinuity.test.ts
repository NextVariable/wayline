import { itineraryAnswer } from "../lib/itineraryAnswer";
import { expect, it } from "vitest";
import { parseIntakeText } from "../lib/smartIntake";
import { arrivalSummary, decide, delayedLeg } from "../experience/decisionPlan";
import { buildTravelWorkspace, scheduledRide } from "../lib/tripIntelligence";
import { legPairs } from "../lib/todayMap";
import { createDemoMailbox, demoCalendarEntries, DEMO_NOW, isDemoCongestionLeg } from "../lib/demoWorkspace";

const parse = (s:string) => parseIntakeText(s,{now:new Date(DEMO_NOW)}).items;
it.each([
  ["12月6日14:00在长江商学院上海校区与团队讨论合作，15:00结束","14:00","15:00"],
  ["下午两点开会，三点结束","14:00","15:00"],
  ["14:00–15:00 开会","14:00","15:00"],
  ["上午九点开始，持续一个半小时","09:00","10:30"],
  ["晚上十一点开始，次日一点结束","23:00","01:00"],
])("recognises an explicit end in %s",(s,time,endTime)=>{
  const items=parse(s);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({time,endTime});
  expect(items[0].title).not.toContain("结束");
});
it("keeps a new appointment separate and leaves uncertain times alone",()=>{
  const items=parse("明天14:00 开会，15:00 再去见客户");
  expect(items.map(i=>i.time)).toEqual(["14:00","15:00"]);
  expect(items[0].endTime).toBe("");
  expect(items[1].date).toBe(items[0].date);
  expect(parse("明天会面")[0].pending).toEqual(expect.arrayContaining(["place","time"]));
  expect(parse("今天晚上十一点开始，次日一点结束")[0].endDate).toBe("2026-12-06");
});
const events=demoCalendarEntries();
it.each(["2026-12-05","2026-12-06"])("preserves local transfers but not an extra taxi on %s",date=>{
  const m=buildTravelWorkspace({events,day:new Date(DEMO_NOW),settings:{home:"苏州",boundaries:{}},cities:["苏州","上海"],selectedDayKey:date,mailbox:createDemoMailbox()});
  expect(m.rides.size).toBe(1);
  const [ride]=m.rides.values();
  expect(ride.confirmed).toBe(true);
  expect(itineraryAnswer("高铁几点出发？",{commutes:[],bookings:[],events:[],actions:[]},DEMO_NOW,date,[
    {start:ride.pair.from.event.start,end:ride.pair.to.event.start,label:ride.label}
  ])).toContain(date.endsWith("05")?"07:36–08:06 · 铁路 · G7209":"16:36–17:00 · 铁路 · G7376");
  expect(m.pairs.some(p=>p.to.event.id===ride.pair.from.event.id)).toBe(true);
  expect(m.pairs.some(p=>p.from.event.id===ride.pair.to.event.id)).toBe(true);
  expect(m.pairs.some(p=>p.id===ride.pair.id)).toBe(false);
});
it("requires endpoint evidence and treats withdrawn bookings as uncertain",()=>{
  const pair=legPairs(events,"2026-12-06").find(p=>p.crossCity)!;
  const ticket={id:"ticket",kind:"flight" as const,source:"Gmail" as const,number:"MU1002",from:{name:pair.from.place.name},to:{name:pair.to.place.name},start:pair.from.event.start,end:pair.to.event.start};
  expect(scheduledRide(pair,[ticket])?.confirmed).toBe(true);
  expect(scheduledRide(pair,[{...ticket, refunded:true}])?.label).toContain("退款");
  expect(scheduledRide(pair,[ticket,{...ticket,id:"second"}])?.confirmed).toBe(false);
  expect(scheduledRide(pair,[ticket,{...ticket,id:"old",state:"changed"}])?.confirmed).toBe(true);
  const night={...pair,from:{...pair.from,event:{...pair.from.event,start:"2026-12-05T23:45:00+08:00"}},
    to:{...pair.to,event:{...pair.to.event,start:"2026-12-06T00:12:00+08:00"}}};
  expect(scheduledRide(night,[{...ticket,start:night.from.event.start,end:night.to.event.start}])?.label).toContain("27 分钟");
  for(const state of ["changed","cancelled","review"] as const)
    expect(scheduledRide(pair,[{...ticket,state}])?.confirmed).toBe(false);
  expect(scheduledRide(pair,[{...ticket,to:{name:"另一站"}}])).toBeUndefined();
});
it.each([[-8,"提前 2 分"],[-10,"预计准点"],[-11,"预计迟到 1 分"],[-23,"预计迟到 13 分"],[null,"到达时间待确认"]] as const)("separates buffer and late arrival %s",(n,text)=>expect(arrivalSummary(n,10)).toBe(text));
it("finds an option that changes feasibility without auto switching",()=>{
  const pair=legPairs(events,"2026-12-05").find(isDemoCongestionLeg)!;
  const routes={transit:{mode:"transit" as const,minutes:61,source:"estimate" as const,shapeState:"reference" as const,observedAt:DEMO_NOW,points:[],alternatives:[61,51,99].map((n,index)=>({index,distance:1000,duration:n*60,traffic:[],missing:0,segments:[{kind:"transit" as const,path:[[1,1],[2,2]] as [number,number][]}]}))}};
  const inspect=(minutes:number)=>decide(delayedLeg(pair,minutes),routes,{mode:"transit",choice:0},{preferences:{},buffers:{},access:{}},DEMO_NOW);
  expect(inspect(0).best).toMatchObject({choice:1,margin:4});
  const drive={...routes.transit,mode:"driving" as const,minutes:20};
  expect(decide(pair,{...routes,driving:drive},{mode:"transit",choice:0},{preferences:{},buffers:{},access:{}},DEMO_NOW).best)
    .toMatchObject({mode:"transit",choice:1,margin:4});
  expect(inspect(0).plan.remainingMinutes).toBe(-6);
  expect(inspect(70).plan.status).toBe("overlap");
});
