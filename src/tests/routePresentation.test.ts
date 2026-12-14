import { it,expect } from "vitest";
import { presentRoute } from "../lib/routePresentation";
import { routeStrokes } from "../lib/spatialMap";
import { TIME_AWARE_PLACES as places } from "../lib/timeAwareCase";
import type { TodayLegPair } from "../lib/todayMap";

const pair = { id:"leg",from:{event:{id:"demo-expo"},place:{lat:places.west[2],lng:places.west[3]}},
  to:{event:{id:"demo-visit"},place:{lat:places.zhangjiang[2],lng:places.zhangjiang[3]}} } as TodayLegPair;
const result = {mode:"driving" as const,source:"synthetic" as const,minutes:28,points:[],observedAt:0};
const sample={driving:{at:1,lines:[{path:[[121.46,31.16],[121.47,31.17]] as [number,number][]},
  {path:[[121.49,31.17],[121.61,31.18]] as [number,number][]}]}};
it("keeps sample path gaps, ETA source and direction separate",()=>{
 const layer=presentRoute(pair,result,"driving",false,true,sample);
 expect(routeStrokes([layer],pair.id).map(s=>s.path)).toEqual(sample.driving.lines.map(l=>l.path));
 expect(layer.source).toBe("synthetic");
 expect(result.points).toHaveLength(0);
 expect(presentRoute(pair,result,"walking",false,true,sample).segments).toBeUndefined();
});
it("rejects replay in a private workspace, on moved places or on actual provider results",()=>{
 expect(presentRoute(pair,result,"driving",false,false,sample).segments).toBeUndefined();
 const moved=structuredClone(pair); moved.from.place.lng+=0.03;
 expect(presentRoute(moved,result,"driving",false,true,sample).segments).toBeUndefined();
 expect(presentRoute(pair,{...result,source:"amap"},"driving",false,true,sample).segments).toBeUndefined();
});
