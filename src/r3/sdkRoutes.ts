import type {ShapePart,RouteShape} from "../lib/routeShapes";
import type {Mode} from "./journey";

type XY=[number,number];
type Path=Array<XY|{lng:number;lat:number}>;
type Step={path?:Path;instruction?:string;transit_mode?:string;transit?:{path?:Path;lines?:{name?:string;path?:Path}[]}};
type Plan={path?:Path;time:number;distance:number;steps?:Step[];segments?:Step[];walking_distance?:number};
type Service={search(a:XY,b:XY,done:(s:string,r:{routes?:Plan[];plans?:Plan[]})=>void):void};
type SDK={plugin(name:string,cb:()=>void):void;Driving:new()=>Service;Transfer:new(o:{city:string})=>Service};
let resolveSDK:(sdk:SDK)=>void;
const loaded=new Promise<SDK>(resolve=>{resolveSDK=resolve});
let registered=false;
export function registerRouteSdk(value:unknown){
  registered=true;
  resolveSDK(value as SDK);
}
export function waitingForRouteSdk(){return !registered}
export function onRouteSdkReady(callback:()=>void){
  let active=true;
  void loaded.then(()=>{if(active)callback()});
  return ()=>{active=false};
}

export function fromPlan(plan:Plan,index:number):RouteShape {
  const parts=plan.steps??plan.segments??[],segments:ShapePart[]=[];
  for(const item of parts){
    const path=[item.path,item.transit?.path,item.transit?.lines?.[0]?.path].find(p=>p&&p.length>1)?.map((p):XY=>Array.isArray(p)?p:[p.lng,p.lat]);
    if(!path||path.length<2)continue;
    const line=item.transit?.lines?.[0]?.name;
    segments.push({kind:plan.steps?"road":item.transit_mode==="WALK"?"walk":"transit",path,
      instruction:typeof item.instruction==="string"?item.instruction:undefined,
      line:typeof line==="string"?line:undefined});
  }
  const missing=parts.length-segments.length;
  if(!segments.length&&plan.path&&plan.path.length>1){
    segments.push({kind:plan.steps?"road":"transit",path:plan.path.map((p):XY=>Array.isArray(p)?p:[p.lng,p.lat])});
  }
  return {index,distance:Number(plan.distance),duration:Number(plan.time),missing,segments,traffic:[]};
}

type Stop={lng:number;lat:number;city:string};
export function viaSDK(a:Stop,b:Stop,mode:Mode,signal:AbortSignal){
  return new Promise<{alternatives:RouteShape[];walk:number[];observedAt:number}>((resolve,reject)=>{
    let stage="地图初始化";
    const fail=()=>reject(Error(stage));
    if(signal.aborted)return fail();
    signal.addEventListener("abort",fail,{once:true});
    loaded.then(sdk=>{
      if(signal.aborted)return;
      stage="路线插件";
      sdk.plugin(mode==="driving"?"AMap.Driving":"AMap.Transfer",()=>{
        if(signal.aborted)return;
        try{
          stage="路线请求";
          const service=mode==="driving"?new sdk.Driving():new sdk.Transfer({city:a.city});
          service.search([a.lng,a.lat],[b.lng,b.lat],(status,result)=>{
            if(signal.aborted)return fail();
            if(status!=="complete"){
              const info=typeof result==="string"?result:String((result as {info?:string})?.info??"");
              const known=info.match(/INVALID_USER_KEY|INVALID_USER_SCODE|USERKEY_PLAT_NOMATCH|SERVICE_NOT_AVAILABLE|INVALID_PARAMS|USER_DAILY_QUERY_OVER_LIMIT|INVALID_USER_DOMAIN|INSUFFICIENT_PRIVILEGES|NOT_SUPPORT_HTTPS|INVALID_SIGNATURE/);
              stage=known?.[0]??(status==="no_data"?"暂无路线":"高德查询失败");
              return fail();
            }
            stage="解析路线";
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
