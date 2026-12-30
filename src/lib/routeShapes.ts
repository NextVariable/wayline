export type ShapePart = {
  path:[number,number][];
  kind:"road"|"transit"|"walk";
  instruction?:string; line?:string; stops?:string[];
  traffic?:"畅通"|"缓行"|"拥堵"|"严重拥堵";
};
export interface RouteShape {
  index:number;
  distance:number;
  duration:number;
  missing:number;
  segments:ShapePart[];
  traffic:ShapePart[];
}
function validParts(parts:ShapePart[]){
  return Array.isArray(parts) && parts.length<=4000 && parts.every(s=>s &&
    ["walk","transit","road"].includes(s.kind) && Array.isArray(s.path) &&
    s.path.length>=2 && s.path.length<=50000 && s.path.every(p=>Array.isArray(p) && p.length===2 &&
      Number.isFinite(p[0]) && Math.abs(p[0])<=180 && Number.isFinite(p[1]) && Math.abs(p[1])<=90));
}
export function validShapes(value:unknown):value is RouteShape[]{
  return Array.isArray(value) && value.length<=3 && value.every((s:RouteShape)=>s &&
    Number.isInteger(s.index) && Number.isFinite(s.distance) && s.distance>0 &&
    Number.isFinite(s.duration) && s.duration>0 && validParts(s.segments) && s.segments.length && validParts(s.traffic));
}
