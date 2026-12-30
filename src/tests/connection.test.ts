import {it, expect} from "vitest";
import { connectionOutcome,departureReading,pathDescription } from "../experience/connection";
import { eventTime } from "../components/PlaceCard";
import { legClock, type LegAssessment } from "../lib/smartRoutes";
import {routeStrokes} from "../lib/spatialMap";

const plan:LegAssessment={
 status:"reference",mode:"transit",availableMinutes:45,routeMinutes:56,
 doorToDoorMinutes:56,remainingMinutes:-21,bufferMinutes:10,shortBy:21,
 estimatedArrival:"2026-12-05T13:26:00+08:00",latestDeparture:"2026-12-05T12:09:00+08:00",
 accessMinutes:0,accessEstimated:false,bufferParts:[],bufferPending:false,bufferOverridden:false,
 reference:true,routeState:"reference",advice:""
};
it("keeps late arrival separate from loss of buffer",()=>{
 const result=departureReading(plan)!;
 expect(legClock(result.departure)).toBe("12:30");
 expect(result.outcome).toBe("预计迟到 11 分钟");
 expect(legClock(plan.latestDeparture!)).toBe("12:09");
 expect(connectionOutcome(-9,10)).toBe("缓冲不足 9 分钟");
 expect(departureReading({...plan,bufferPending:true})).toBeUndefined();
});
it("does not count a delay twice if departure is already constrained",()=>{
 const adjusted=departureReading(plan,"2026-12-05T12:20:00+08:00",15)!;
 expect(legClock(adjusted.arrival)).toBe("13:31");
 expect(adjusted.slack).toBe(-26);
 expect(plan.remainingMinutes).toBe(-21);
});
it("computes walking only along supplied legs and only reveals alternatives on comparison",()=>{
 const shape={distance:125,duration:300,index:0,missing:1,traffic:[],segments:[
  {kind:"walk" as const,path:[[121,31],[121,31.001]] as [number,number][]},
  {kind:"transit" as const,line:"地铁1号线",path:[[122,31],[122,31.001]] as [number,number][]}]};
 expect(pathDescription(shape)).toBe("地铁1号线 · 步行约 111 米");
 const route={id:"trip",late:false,points:[],segments:shape.segments,alternatives:[shape,{...shape,index:1}]};
 for(const comparing of [false,true]){
   const lines=routeStrokes([{...route,comparing}],"trip");
   expect(lines.some(s=>s.focus==="alternative")).toBe(comparing);
   expect(lines.filter(s=>s.focus==="active").map(s=>s.path)).toEqual(shape.segments.map(s=>s.path));
 }
});
it("uses the itinerary clock even for a place viewed abroad",()=>{
 expect(eventTime({start:"2026-12-05T05:15:00Z",end:"2026-12-05T08:15:00Z",allDay:false})).toContain("13:15–16:15");
});
