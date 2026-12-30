import type {ShapePart,RouteShape} from "../lib/routeShapes";
import type {Mode} from "./journey";

type XY=[number,number];
type Step={path?:Array<XY|{lng:number;lat:number}>;instruction?:string;transit_mode?:string;transit?:{lines?:{name?:string}[]}};
type Plan={time:number;distance:number;steps?:Step[];segments?:Step[];walking_distance?:number};
type Service={search(a:XY,b:XY,done:(s:string,r:{routes?:Plan[];plans?:Plan[]})=>void):void};
type SDK={plugin(name:string,cb:()=>void):void;Driving:new()=>Service;Transfer:new(o:{city:string})=>Service};
let resolveSDK:(sdk:SDK)=>void;
const loaded=new Promise<SDK>(resolve=>{resolveSDK=resolve});
export function registerRouteSdk(value:unknown){resolveSDK(value as SDK)}

export function fromPlan(plan:Plan,index:number):RouteShape {
  const parts=plan.steps??plan.segments??[],segments:ShapePart[]=[];
  for(const item of parts){
    const path=item.path?.map((p):XY=>Array.isArray(p)?p:[p.lng,p.lat]);
    if(!path||path.length<2)continue;
    const line=item.transit?.lines?.[0]?.name;
    segments.push({kind:plan.steps?"road":item.transit_mode==="WALK"?"walk":"transit",path,
      instruction:typeof item.instruction==="string"?item.instruction:undefined,
      line:typeof line==="string"?line:undefined});
  }
  return {index,distance:Number(plan.distance),duration:Number(plan.time),missing:parts.length-segments.length,segments,traffic:[]};
}

type Stop={lng:number;lat:number;city:string};
export function viaSDK(a:Stop,b:Stop,mode:Mode,signal:AbortSignal){
  return new Promise<{alternatives:RouteShape[];walk:number[];observedAt:number}>((resolve,reject)=>{
    const fail=()=>reject(Error("SDK route unavailable"));
    if(signal.aborted)return fail();
    signal.addEventListener("abort",fail,{once:true});
    loaded.then(sdk=>{
      if(signal.aborted)return;
      sdk.plugin(mode==="driving"?"AMap.Driving":"AMap.Transfer",()=>{
        if(signal.aborted)return;
        try{
          const service=mode==="driving"?new sdk.Driving():new sdk.Transfer({city:a.city});
          service.search([a.lng,a.lat],[b.lng,b.lat],(status,result)=>{
            if(signal.aborted||status!=="complete")return fail();
            try{
              const plans=(result.routes??result.plans??[]).slice(0,3);
              resolve({alternatives:plans.map(fromPlan),walk:plans.map(p=>Number(p.walking_distance)||0),observedAt:Date.now()});
            }catch{fail()}
          });
        }catch{fail()}
      });
    }).catch(fail);
  });
}
