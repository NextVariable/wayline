import {expect,test} from "vitest";
import {mapMode} from "../r3/mapMode";
test("public map keeps the native 2D SDK without WebGL or style",()=>{
 const id="a".repeat(32);
 expect(mapMode("amap://styles/"+id,true).id).toBe(id);
 expect(mapMode(id,false).id).toBe("normal");
 expect(mapMode(undefined,true).id).toBe("normal");
 expect(mapMode("malformed",true).id).toBe("normal");
});
