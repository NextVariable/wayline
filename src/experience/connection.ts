import type { LegAssessment } from "../lib/smartRoutes";
import { haversineKm, localDateKey } from "../lib/todayMap";
import type { RouteShape } from "../lib/routeShapes";

// Slack already includes access time and the safety allowance. Only the
// shortfall beyond that allowance is lateness at the destination.
export function connectionOutcome(slack:number, buffer:number) {
  const margin = slack + buffer;
  if (margin < 0) return "预计迟到 " + -margin + " 分钟";
  if (slack < 0) return "缓冲不足 " + -slack + " 分钟";
  if (margin === 0) return "正好赶上";
  return "提前 " + margin + " 分钟抵达";
}

export function departureReading(plan:LegAssessment, previousEnd?:string, delay=0) {
  const {estimatedArrival, doorToDoorMinutes, remainingMinutes, latestDeparture,bufferMinutes}=plan;
  if (!latestDeparture || !estimatedArrival || doorToDoorMinutes==null || remainingMinutes==null || plan.bufferPending) return;
  const original = Date.parse(estimatedArrival) - doorToDoorMinutes*60000;
  const end = Date.parse(previousEnd ?? "");
  const departure = Number.isFinite(end) && delay ? Math.max(original,end + delay*60000) : original;
  if(!Number.isFinite(departure))return;
  const slack=remainingMinutes - Math.round((departure-original)/60000);
  return {
    departure:new Date(departure).toISOString(),
    arrival:new Date(departure + doorToDoorMinutes*60000).toISOString(),
    slack, outcome:connectionOutcome(slack,bufferMinutes)
  };
}

/** Compare against the appointment itself at the same departure, including any simulated delay.
 * Access time is already in each total. An alternative may need a different safety allowance. */
export function arrivalAt(reading:{departure:string; slack:number}, current:number, buffer:number, alternative:number) {
  const start = Date.parse(reading.departure);
  if (![start, current, buffer, alternative, reading.slack].every(Number.isFinite) || alternative < 0) return null;
  const arrival = new Date(start + alternative * 60000).toISOString();
  return {
    arrival,
    margin:reading.slack + buffer + current - alternative,
    nextDay:localDateKey(start) !== localDateKey(arrival),
  };
}

export function compareArrival(reading: {departure:string; slack:number}, current:number, buffer:number, alternative:number) {
  const saved = current - alternative;
  if (saved <= 0) return null;
  const result = arrivalAt(reading,current,buffer,alternative);
  if (!result) return null;
  const {margin,arrival} = result;
  return {
    saved, late:margin < 0,
    arrival,
    note:margin < 0 ? `仍晚 ${-margin} 分钟` : margin === 0 ? "刚好赶上" : `提前 ${margin} 分钟`,
  };
}

export function pathDescription(shape:RouteShape) {
  const lines=shape.segments.filter(s=>s.kind==="transit").map(s=>s.line?.split("(")[0]).filter(Boolean);
  if(lines.length){
    let meters=0;
    for(const part of shape.segments)if(part.kind==="walk"){
      for(let i=1;i<part.path.length;i++){
        const [lng,lat]=part.path[i-1], [nextLng,nextLat]=part.path[i];
        meters+=1000*haversineKm({lng,lat},{lng:nextLng,lat:nextLat});
      }
    }
    return lines.join(" → ")+(meters>0?" · 步行约 "+Math.max(1,Math.round(meters))+" 米":"");
  }
  const roads=shape.segments.flatMap(s=>s.instruction?.match(/沿([^，,。 ]{1,14}(?:路|街|大道|隧道|高架|大桥))/)?.[1]??[]);
  return [...new Set(roads)].slice(0,2).join(" · ");
}
