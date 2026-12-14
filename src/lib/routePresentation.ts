import type { MapRoute } from "./spatialMap";
import type { TodayLegPair,TravelMode } from "./todayMap";
import type { LegResult } from "./useTodayLegs";

export function presentRoute(pair:TodayLegPair,result:LegResult,travelMode:TravelMode,late:boolean,demo:boolean):MapRoute {
  const shape=result.alternatives?.[result.choice??0];
  const valid=demo ? result.shapeState==="reference" : result.source==="amap";
  const eligible=valid && !pair.crossCity && !pair.sameSpot;
  const traffic=!demo && result.timing==="query-time-road" && result.observedAt && Date.now()-result.observedAt<300000;
  return {id:pair.id,endpoints:[pair.from.place,pair.to.place],points:pair.crossCity ? [pair.from.place,pair.to.place].map(p=>({longitude:p.lng,latitude:p.lat})):result.points,
    intercity:pair.crossCity,late,travelMode,
    source:eligible && result.source==="amap"?"amap":result.source==="synthetic"?"synthetic":"estimate",
    segments:eligible ? shape?.segments:undefined,traffic:eligible && traffic?shape?.traffic:undefined,
    shapeState:result.shapeState,distance:shape?.distance,minutes:pair.crossCity?undefined:result.minutes,
    exampleMinutes:demo?result.exampleMinutes:undefined,
    alternatives:eligible?result.alternatives:undefined,choice:result.choice,shapeAt:result.shapeAt};
}
