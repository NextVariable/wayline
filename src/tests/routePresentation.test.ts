import {it,expect} from "vitest";
import {presentRoute} from "../lib/routePresentation";
import {routeStrokes} from "../lib/spatialMap";
import {demoCalendarEntries} from "../lib/demoWorkspace";
import {legPairs} from "../lib/todayMap";
import {eventDay} from "../lib/tripDay";
import {withReference,referenceKey} from "../lib/exampleRoutes";
import {demoRoute} from "../lib/demoRoute";
const pair=legPairs(demoCalendarEntries(),"2026-12-05",eventDay).find(p=>p.from.event.id==="demo-expo")!;
const base=demoRoute(pair.from.place,pair.to.place,"driving");
const data={"west-zhangjiang/driving":{observedAt:1,alternatives:[{index:0,distance:100,duration:58,missing:0,traffic:[],segments:[
  {kind:"road" as const,path:[[121.46,31.16],[121.47,31.17]] as [number,number][]},
  {kind:"road" as const,path:[[121.49,31.17],[121.61,31.18]] as [number,number][]}]}]}};
it("keeps query geometry separate from synthetic timing",()=>{
 const r=withReference({...base,source:"synthetic",minutes:40},pair.from.place,pair.to.place,data);
 expect(r.minutes).toBe(40);
 expect(routeStrokes([presentRoute(pair,r,"driving",false,true)],pair.id)).toHaveLength(2);
 expect(presentRoute(pair,r,"driving",false,false).segments).toBeUndefined();
});
it("never looks up private or moved coordinates as example routes",()=>{
 expect(referenceKey({...pair.from.place,lng:0},pair.to.place,"walking")).toBeUndefined();
 expect(referenceKey(pair.to.place,pair.from.place,"driving")).toBeUndefined();
});
