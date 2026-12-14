import {it,expect,vi} from "vitest";
// @ts-expect-error Node provider module
import {routeShapes} from "../../server/route-shapes.mjs";
// @ts-expect-error Loopback example service
import {exampleDirections} from "../../server/example-directions.mjs";
import {validShapes} from "../lib/routeShapes";
import {routeStrokes} from "../lib/spatialMap";

it("retains V5 walk transfers, transit stops and candidate boundaries",()=>{
  const polyline="121,31;121.2,31";
  const a={distance:"800",cost:{duration:"210"},segments:[{walking:{steps:[{polyline}]}},
    {bus:{buslines:[{name:"示例线",polyline,departure_stop:{name:"甲"},arrival_stop:{name:"乙"}}]}}]};
  const result=routeShapes([a,a,a,a],"transit");
  expect(validShapes(result)).toBe(true);
  expect(result).toHaveLength(3);
  expect(result[0].segments).toMatchObject([{kind:"walk"},{kind:"transit",stops:["甲","乙"]}]);
});
it("does not bridge broken steps or confuse traffic with the base line",()=>{
  const [a]=routeShapes([{distance:100,duration:30,steps:[
    {polyline:"121,31;121.1,31",tmcs:[{tmc_status:"缓行",tmc_polyline:"121,31;121.1,31"}]},
    {polyline:"121.1,31;121.2,31"},{polyline:"a,1;0,0"},{polyline:"121.3,31;121.4,31"}]}],"driving");
  expect(a.missing).toBe(1);
  const lines=routeStrokes([{id:"x",late:false,points:[],segments:a.segments,traffic:a.traffic}],"x");
  expect(lines.map(l=>l.path.length)).toEqual([3,2,2]);
  expect(lines[2].traffic).toBe("缓行");
});
it("rejects arbitrary example origins and modes before any provider call",async()=>{
  const fetcher=vi.fn(),get=exampleDirections("unused",fetcher);
  await expect(get("other-west","driving")).rejects.toThrow();
  await expect(get("west-zhangjiang","other")).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
});
