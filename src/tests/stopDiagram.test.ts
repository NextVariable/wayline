import { expect, it } from "vitest";
import { projectStops } from "../components/StopDiagram";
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
