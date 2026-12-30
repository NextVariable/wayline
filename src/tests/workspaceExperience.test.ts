import { expect, it } from "vitest";
import { workspaceSurface } from "../experience/navigation";
import { sheetTakesScroll, snapSheet } from "../experience/sheetGesture";

it("keeps task overlays associated with the originating primary area", () => {
  expect(workspaceSurface({overlay:"schedule", trip:false, historyMap:false, search:false, today:false, origin:"trips"}))
    .toEqual({kind:"task", panel:"schedule", area:"trips"});
});

it("uses a spatial surface only for trip details, not the trip list", () => {
  const state = {overlay:"business-trips" as const, historyMap:false, search:false, today:false, origin:"today" as const};
  expect(workspaceSurface({...state, trip:false})).toEqual({kind:"library", area:"trips"});
  expect(workspaceSurface({...state, trip:true})).toEqual({kind:"map", timeline:"trip", area:"trips"});
});

it("resizes a partial sheet upward, allows scrolling at full height and resizes downward only at the top", () => {
  expect(sheetTakesScroll(10, 0, 300, 600)).toBe(true);
  expect(sheetTakesScroll(10, 0, 600, 600)).toBe(false);
  expect(sheetTakesScroll(-10, 100, 600, 600)).toBe(false);
  expect(sheetTakesScroll(-10, 0, 600, 600)).toBe(true);
});

it("projects the latest drag direction without locking the previous target", () => {
  const detents = {peek:68, half:320, full:600};
  expect(snapSheet(detents, 415, .8)).toBe("full");
  expect(snapSheet(detents, 415, -.8)).toBe("half");
  expect(snapSheet(detents, 165, -.8)).toBe("peek");
});
