import {expect,test} from "vitest";
import {mapMode,sunnyDayMode} from "../r3/mapMode";
test("public map keeps the native 2D SDK without WebGL or style",()=>{
 const id="a".repeat(32);
 expect(mapMode("amap://styles/"+id,true).id).toBe(id);
 expect(mapMode(id,false).id).toBe("normal");
 expect(mapMode(undefined,true).id).toBe("normal");
 expect(mapMode("malformed",true).id).toBe("normal");
});
import {fromPlan} from "../r3/sdkRoutes";
test("keep SDK route units and separate missing spans",()=>{
 const plan=fromPlan({distance:3000,time:600,steps:[{path:[{lng:121,lat:31},[121.1,31]]},{},{path:[[121.2,31],[121.3,31]]}]},0);
 expect(plan.duration).toBe(600);
 expect(plan.segments).toHaveLength(2);
 expect(plan.missing).toBe(1);
});
test("resolve transit geometry from walk details and the selected line",()=>{
 const plan=fromPlan({distance:1250,time:540,segments:[
  {transit_mode:"WALK",transit:{path:[{lng:121,lat:31},[121.001,31]]}},
  {transit_mode:"SUBWAY",transit:{lines:[{name:"示例线",path:[[121.001,31],[121.01,31]]}]}}
 ]},0);
 expect(plan.segments.map(p=>p.kind)).toEqual(["walk","transit"]);
 expect(plan.segments[1].line).toBe("示例线");
 expect(plan.missing).toBe(0);
});

test("GeoHUB Shanghai daylight stays pinned across missing and stale public settings",()=>{
 const id="bec42a7e2c167351132dfa21313c7235";
 for(const setting of [undefined,"normal","a".repeat(32),id]){
   expect(sunnyDayMode(setting,true)).toEqual({id,label:"上海晴昼"});
 }
 expect(sunnyDayMode(id,false).id).toBe("normal");
});
