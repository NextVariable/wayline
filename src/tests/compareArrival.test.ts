import { expect, it } from "vitest";
import { arrivalAt, compareArrival } from "../experience/connection";

it("compares the arrival with the appointment, not the safety buffer", () => {
  const reading = {departure:"2026-12-05T19:40:00+08:00", slack:-24};
  expect(compareArrival(reading,79,10,68)).toEqual({
    arrival:"2026-12-05T12:48:00.000Z", saved:11, late:true, note:"仍晚 3 分钟",
  });
  expect(compareArrival(reading,79,10,65)?.note).toBe("刚好赶上");
  expect(compareArrival(reading,79,10,63)?.note).toBe("提前 2 分钟");
  expect(compareArrival(reading,79,10,79)).toBeNull();
});

it("keeps the day boundary when comparing after a delay", () => {
  const choice = compareArrival({departure:"2026-12-05T23:55:00Z",slack:-14},30,5,21);
  expect(choice?.arrival).toBe("2026-12-06T00:16:00.000Z");
});

it("compares slower options across midnight in Shanghai and preserves the chosen duration", () => {
  const reading = {departure:"2026-12-05T15:15:00Z",slack:5};
  expect(arrivalAt(reading,30,10,30)).toEqual({arrival:"2026-12-05T15:45:00.000Z",margin:15,nextDay:false});
  expect(arrivalAt(reading,30,10,45)).toEqual({arrival:"2026-12-05T16:00:00.000Z",margin:0,nextDay:true});
  expect(arrivalAt(reading,30,10,61)?.margin).toBe(-16);
  expect(arrivalAt(reading,30,10,NaN)).toBeNull();
  expect(arrivalAt({...reading,departure:""},30,10,10)).toBeNull();
});
