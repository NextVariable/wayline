import {expect,test} from "vitest";
import {mapMode} from "../r3/mapMode";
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
