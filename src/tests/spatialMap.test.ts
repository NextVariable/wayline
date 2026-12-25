import { describe,expect,it,vi } from "vitest";
import type { AMapInstance,AMapSdk } from "../lib/amapTypes";
import { activeBounds, arrangePins, createRouteScene, routeStrokes, strokePaint, type MapRoute } from "../lib/spatialMap";

const road: MapRoute = {
  id: "station>meeting",late:false,
  points: [{latitude:30,longitude:120},{latitude:30.0004,longitude:120}],
  segments:[
    {path:[[120,30],[120,30.0001]],kind:"road"},
    {path:[[120,30.0003],[120,30.0004]],kind:"road"},
  ],
};

describe("spatial route scene",()=>{
  it("doesn't join supplier gaps, even across nearby points",()=>{
    const lines = routeStrokes([road],road.id);
    expect(lines.map(l=>l.path)).toEqual(road.segments?.map(l=>l.path));
    expect(activeBounds(lines)).toBe("120,30,120,30.0004");
    expect(routeStrokes([{...road,segments:[{path:[[120,30],[NaN,30]]}]}])).toEqual([]);
  });
  it("separates transfer risk from traffic and planning relationships from actual roads",()=>{
    const [normal] = routeStrokes([road],road.id);
    const [late] = routeStrokes([{...road,late:true}],road.id);
    expect(strokePaint(normal,false,12)).toEqual(strokePaint(late,false,12));
    expect(strokePaint(late,false,12).strokeColor).not.toEqual(strokePaint({...late,traffic:"拥堵"},false,12).strokeColor);
    const [demo] = routeStrokes([{...road,segments:undefined,source:"estimate"}],road.id);
    expect(strokePaint(demo,false,13)).toMatchObject({showDir:false,strokeStyle:"dashed"});
    expect(strokePaint(normal,false,13).showDir).toBe(false);
    expect(strokePaint(normal,false,16)).toMatchObject({showDir:true,strokeStyle:"solid"});
    expect(strokePaint({...normal,kind:"walk"},true,14)).toMatchObject({showDir:false,strokeStyle:"dashed"});
  });
  it("reuses attached lines and tears down zoom listeners",()=>{
    const map = {on:vi.fn(),off:vi.fn(),getZoom:()=>12,add:vi.fn(),remove:vi.fn()};
    class Line { setOptions=vi.fn() }
    const scene = createRouteScene(map as unknown as AMapInstance,{Polyline:Line} as unknown as AMapSdk);
    const [first] = scene.update(routeStrokes([road]),false);
    const [changed] = scene.update(routeStrokes([structuredClone(road)],road.id),true);
    expect(changed).toBe(first);
    expect(map.add).toHaveBeenCalledTimes(1);
    expect(first.setOptions).toHaveBeenCalledTimes(1);
    scene.destroy();
    expect(map.off).toHaveBeenCalledWith("zoomend",map.on.mock.calls[0][1]);
    expect(map.remove).toHaveBeenCalledTimes(1);
  });
  it("reuses detached candidate lines only for matching geometry and releases click handlers",()=>{
    class Line {
      on=vi.fn(); off=vi.fn(); destroy=vi.fn(); setOptions=vi.fn(); setPath=vi.fn();
    }
    const map = {on:vi.fn(),off:vi.fn(),getZoom:()=>12,add:vi.fn(),remove:vi.fn()};
    const scene = createRouteScene(map as unknown as AMapInstance,{Polyline:Line} as unknown as AMapSdk,"A");
    const [stroke] = routeStrokes([road],road.id);
    const select=vi.fn();
    const [original] = scene.update([{...stroke,option:1}],false,select) as unknown as Line[];
    const listener = original.on.mock.calls[0][1];
    const [other] = scene.update([{...stroke,path:[[121,31],[121,32]]}],false);
    expect(other).not.toBe(original);
    expect(original.off).toHaveBeenCalledWith("click",listener);
    const [restored] = scene.update([{...structuredClone(stroke),option:2}],true,select);
    expect(restored).toBe(original);
    listener();
    expect(select).not.toHaveBeenCalled();
    original.on.mock.calls[1][1]();
    expect(select).toHaveBeenCalledWith(2);
    expect(original.setPath).not.toHaveBeenCalled();
    scene.destroy();
    expect(original.destroy).toHaveBeenCalledOnce();
    expect(other.destroy).toHaveBeenCalledOnce();
  });
  it("protects the selected stop and flips its caption away from the edge",()=>{
    const a={x:260,y:110,priority:6,labelWidth:80},b={...a,x:270,priority:1};
    const layout=arrangePins([b,a],{left:0,right:290,top:20,bottom:220},true);
    expect(layout.get(a)).toBe("left");
    expect(layout.get(b)).toBe("stack");
  });
});

describe("route hierarchy",()=>{
  it("keeps alternatives and completed transfers out of the focused camera bounds",()=>{
    const shape={index:0,distance:100,duration:120,missing:0,traffic:[],segments:[{kind:"road" as const,path:road.segments![0].path}]};
    const alt={...shape,index:1,segments:[{kind:"road" as const,path:[[118,30],[119,30]] as [number,number][]}]};
    const lines=routeStrokes([{...road,alternatives:[shape,alt]}, {...road,id:"past",completed:true}],road.id);
    expect(activeBounds(lines)).toBe("120,30,120,30.0004");
    expect(lines[0]).toMatchObject({option:1,focus:"alternative",path:alt.segments[0].path});
    expect(lines.at(-1)?.focus).toBe("past");
    for(const dark of [true,false]){
      expect([9,11,14].map(z=>strokePaint(lines[1],dark,z).strokeWeight)).toEqual([4.5,5.5,7.5]);
      expect(strokePaint(lines[0],dark,12).zIndex).toBeLessThan(strokePaint(lines[1],dark,12).zIndex);
    }
  });
});

it("keeps the current connection clear of unrelated place labels", () => {
  const pin = {x:150,y:110,priority:1,labelWidth:110};
  const area = {left:0,top:0,right:300,bottom:220};
  const start = {...pin,x:25,y:70}, end = {...pin,x:275,y:70};
  expect(arrangePins([pin],area,false,true).get(pin)).toBe("above");
  expect(arrangePins([pin],area,false,true,[start,end]).get(pin)).toBe("below");
});
