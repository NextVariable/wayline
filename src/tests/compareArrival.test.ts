import { expect, it } from "vitest";
import { compareArrival } from "../experience/connection";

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
