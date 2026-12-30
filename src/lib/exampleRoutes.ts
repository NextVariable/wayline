import { useSyncExternalStore } from "react";
import stops from "../../shared/example-stops.json";
import links from "../../shared/example-legs.json";
import { routeProviderMode, type TravelMode } from "./todayMap";
import type { Place,RouteEvidence } from "./tripDomain";
import {validShapes,type RouteShape} from "./routeShapes";
import { localExample } from "./publicPreview";

type Readings={ alternatives:RouteShape[]; observedAt:number; departure?:string };
type RecordState=Readings|"loading"|"failed";
let entries:Record<string,RecordState>={};
const listeners=new Set<()=>void>();
function publish(k:string,value:RecordState){
  entries={...entries,[k]:value};
  listeners.forEach(fn=>fn());
}
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
export function referenceKey(a:Place,b:Place,mode:TravelMode){
  const match=(p:Place)=>Object.entries(stops).find(([,s])=>s[2]===p.lat && s[3]===p.lng)?.[0];
  const id=match(a)+"-"+match(b);
  return Object.hasOwn(links,id)?id+"/"+routeProviderMode(mode):undefined;
}
export function referenceLife(observed:number, now:number) {
  return Number.isFinite(observed) ? Math.max(0,Math.min(1800000,observed+1800000-now)) : 0;
}
export function loadReference(k:string,retry=false){
  if(!localExample || !Object.hasOwn(links,k.split("/")[0]) || !/^[a-z-]+\/(driving|transit|walking)$/.test(k))return;
  if(entries[k] && !(retry && entries[k]==="failed"))return;
  publish(k,"loading");
  fetch("/example/"+k,{signal:AbortSignal.timeout(30000)}).then(async r=>{
    if(!r.ok)throw Error();
    const v=await r.json();
    if(v.id+"/"+v.mode!==k||v.source!=="amap"||!Number.isFinite(v.observedAt)||!validShapes(v.alternatives)||!v.alternatives.length)throw Error();
    const life=referenceLife(v.observedAt, Date.now());
    if(!life)throw Error();
    publish(k,v);
    // An expired example is not evidence. No polling or background renewal.
    setTimeout(()=>{ if(entries[k]===v)publish(k,"failed"); },life);
  }).catch(()=>publish(k,"failed"));
}
const detached = () => () => {};
const empty = {};
export function useReferences(listen=true){
  return useSyncExternalStore<Record<string,RecordState>>(listen?subscribe:detached,()=>listen?entries:empty);
}

// Shapes are immutable. Share the projection across mode changes and reference updates.
const projections = new WeakMap<RouteShape, {latitude:number;longitude:number}[]>();
function project(shape:RouteShape) {
  const hit=projections.get(shape);
  if(hit)return hit;
  const points=shape.segments.flatMap(s=>s.path.map(([longitude,latitude])=>({latitude,longitude})));
  projections.set(shape,points);
  return points;
}
export function withReference(base:RouteEvidence,from:Place,to:Place,data:Record<string,RecordState>,choice=0):RouteEvidence{
  const key=referenceKey(from,to,base.mode);
  const result=key && data[key];
  if(!key || !result || typeof result==="string")return {...base,referenceKey:key,shapeState:result==="failed"?"failed":key && localExample?"loading":"missing"};
  const selected=result.alternatives[choice]??result.alternatives[0];
  return {...base,referenceKey:key,shapeState:"reference",shapeAt:result.observedAt,shapeDeparture:result.departure,
    exampleMinutes:base.source==="synthetic"?base.minutes:undefined,
    alternatives:result.alternatives,choice,minutes:base.source==="synthetic" && !choice?base.minutes:Math.ceil(selected.duration/60),
    ...(choice?{source:"estimate",previousMinutes:undefined}:{}),
    points:project(selected)};
}

export function referenceModes(pair:{from:{place:Place};to:{place:Place}},values:Partial<Record<TravelMode,RouteEvidence>>,data:Record<string,RecordState>){
  return Object.fromEntries(Object.entries(values).map(([m,v])=>[m,withReference(v,pair.from.place,pair.to.place,data)])) as Partial<Record<TravelMode,RouteEvidence>>;
}

export function chosenReading(base:RouteEvidence,index:number){
  const shape=base.alternatives?.[index];
  return !index || !shape?base:{...base,choice:index,minutes:Math.ceil(shape.duration/60),
    source:base.source==="synthetic"?"estimate" as const:base.source,previousMinutes:undefined,
    points:project(shape)};
}
