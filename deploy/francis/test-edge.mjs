import {handlePublicMap as map} from "./worker.mjs";
import assert from "node:assert/strict";
const env={AMAP_JS_KEY:"a".repeat(32),AMAP_JS_SECURITY_CODE:"b".repeat(32),VITE_AMAP_DAY_STYLE:"c".repeat(32),AMAP_WEB_SERVICE_KEY:"d".repeat(32),AMAP_STYLE_DAILY_LIMIT:100,AMAP_QUOTA:{prepare:()=>({bind:()=>({first:async()=>({used:1})})})},AMAP_PUBLIC_HOSTNAME:"site.example"};
const get=(path,conf=env,origin="https://site.example")=>map(new Request("https://site.example/_AMapService/"+path,{headers:{Origin:origin}}),conf,async u=>{
 if(u.hostname==="webapi.amap.com")return Response.json({ok:true});
 const line={polyline:"121.46,31.16;121.49,31.18"};
 const route={distance:6000,duration:1200};
 return Response.json({status:"1",route:{paths:[{...route,steps:[line]}],transits:[{...route,segments:[{bus:{buslines:[line]}}]}]}});
});
assert.equal((await get("config",{AMAP_PUBLIC_HOSTNAME:env.AMAP_PUBLIC_HOSTNAME})).status,503);
assert.equal((await get("config",env,"https://bad.example")).status,403);
assert.deepEqual(await (await get("config")).json(),{key:env.AMAP_JS_KEY,style:env.VITE_AMAP_DAY_STYLE});
assert.equal((await get("v4/map/styles?styleid="+env.VITE_AMAP_DAY_STYLE)).status,200);
assert.equal((await get("route/test-fake/driving")).status,400);
assert.equal((await get("route/west-zhangjiang/driving?origin=0")).status,400);
for(const mode of ["driving","transit"]){
 const r=await(await get("route/west-zhangjiang/"+mode)).json();
 assert.equal(r.alternatives[0].segments[0].kind,mode==="transit"?"transit":"road");
 assert.equal(r.alternatives[0].segments[0].path.length,2);
}
assert.equal((await get("route/west-zhangjiang/driving",{...env,AMAP_QUOTA:{prepare:()=>({bind:()=>({first:async()=>null})})}})).status,429);
assert.deepEqual(await(await get("config",{...env,VITE_AMAP_DAY_STYLE:"amap://styles/"+env.VITE_AMAP_DAY_STYLE})).json(),{key:env.AMAP_JS_KEY,style:env.VITE_AMAP_DAY_STYLE});
assert.equal((await get("config",{...env,AMAP_PUBLIC_HOSTNAME:"other.example"})).status,403);
const jsOnly={...env,AMAP_WEB_SERVICE_KEY:undefined};
assert.equal((await(await get("route/west-zhangjiang/driving",jsOnly)).json()).source,"sdk");
const sdk="v3/direction/driving?origin=121.463315,31.162193&destination=121.617523,31.186512&key="+env.AMAP_JS_KEY;
assert.equal((await get(sdk,jsOnly)).status,200);
assert.equal((await get(sdk+"&waypoints=1,2",jsOnly)).status,400);
assert.equal((await get(sdk.replace("121.463315","110"),jsOnly)).status,400);
assert.equal((await get(sdk+"&callback=bad()",jsOnly)).status,400);
assert.equal((await get(sdk,{...jsOnly,AMAP_QUOTA:null})).status,429);
const rounded=sdk.replace("121.463315","121.4633")+"&jscode=&version=2&version=2";
assert.equal((await get(rounded,jsOnly)).status,200);
assert.equal((await get(sdk.replace(env.AMAP_JS_KEY,"e".repeat(32)),jsOnly)).status,400);
console.log("Public map checks passed");
for (const name of ["WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE","WAYLINE_PUBLIC_STYLE_ID"]) {
  const legacy = {...env,VITE_AMAP_DAY_STYLE:undefined,[name]:"amap://styles/"+env.VITE_AMAP_DAY_STYLE};
  assert.equal((await (await get("config",legacy)).json()).style,env.VITE_AMAP_DAY_STYLE);
  assert.equal((await get("config",{...legacy,[name]:env.AMAP_JS_SECURITY_CODE})).status,503);
}
