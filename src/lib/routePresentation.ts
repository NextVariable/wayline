import type { MapRoute } from "./spatialMap";
import type { TodayLegPair, TravelMode } from "./todayMap";
import type { LegResult } from "./useTodayLegs";
import { TIME_AWARE_PLACES } from "./timeAwareCase";

type Recordings = Partial<Record<TravelMode,{at:number;lines:NonNullable<MapRoute["segments"]>}>>;

// Optional, locally captured supplier geometry. Never feed it into time or risk calculations.
export function presentRoute(pair:TodayLegPair, result:LegResult, travelMode:TravelMode, late:boolean, demo:boolean,
  recordings:Recordings|undefined = typeof window === "undefined" ? undefined :
    (window as Window & {waylineSample?:Recordings}).waylineSample):MapRoute {
  const route:MapRoute = {id:pair.id,endpoints:[pair.from.place,pair.to.place],points:result.points,late,travelMode,
    source:result.source === "amap" ? "amap" : result.source === "synthetic" ? "synthetic" : "estimate"};
  if (!demo || !recordings || result.source === "amap" || pair.from.event.id !== "demo-expo" || pair.to.event.id !== "demo-visit") return route;
  const {west,zhangjiang} = TIME_AWARE_PLACES;
  const a=pair.from.place, b=pair.to.place;
  if(a.lat!==west[2] || a.lng!==west[3] || b.lat!==zhangjiang[2] || b.lng!==zhangjiang[3]) return route;
  const sample=recordings[travelMode==="selfDrive"?"driving":travelMode];
  if(!sample?.lines.length) return route;
  return {...route,segments:sample.lines,points:sample.lines.flatMap(line=>line.path.map(([longitude,latitude])=>({longitude,latitude})))};
}
