import { expect, it } from "vitest";
import { projectStops, labelStops } from "../components/StopDiagram";
import { initialUserPlaces } from "./fixtures/userPlaces";

const a = {...initialUserPlaces[0],lat:31,lng:121};
const b = {...a,lat:31.4,lng:121.3};
it("keeps north up and east right across desktop, phone and narrow layouts", () => {
  for (const [width,height] of [[720,500],[322,160],[158,88]]) {
    const [first,last] = projectStops([a,b],width,height);
    expect(first.x).toBeLessThan(last.x);
    expect(first.y).toBeGreaterThan(last.y);
    expect(last.x).toBeLessThan(width);
    expect(last.y).toBeGreaterThan(0);
    expect(first.x+last.x).toBeCloseTo(width);
    expect(first.y+last.y).toBeCloseTo(height);
  }
});
it("centres a shared venue without inventing offsets or producing NaN", () => {
  expect(projectStops([a,a],320,140)).toEqual(Array(2).fill({place:a,x:160,y:70}));
  expect(projectStops([],0,0)).toEqual([]);
});
it("keeps the selected point fixed and separates crowded diagram targets", () => {
  const anchors = [1,6,1,4,1].map((priority,i) => ({priority,x:255+i,y:120+i,labelWidth:80}));
  const placed = labelStops(anchors,320,240);
  expect(placed[1]).toBe(anchors[1]);
  expect(anchors[0].x).toBe(255);
  for (const [i,pin] of placed.entries()) {
    expect(pin.x).toBeGreaterThanOrEqual(22);
    expect(pin.x).toBeLessThanOrEqual(298);
    for (const other of placed.slice(i+1)) expect(Math.hypot(other.x-pin.x,other.y-pin.y)).toBeGreaterThanOrEqual(45);
  }
});
