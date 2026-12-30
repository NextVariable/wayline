import { describe, expect, it } from "vitest";
import { demoCalendarEntries, demoLegResults, DEMO_NOW, isDemoCongestionLeg } from "../lib/demoWorkspace";
import { legPairs, placePairKey, type TravelMode } from "../lib/todayMap";
import { legClock } from "../lib/smartRoutes";
import { referenceKey, referenceLife } from "../lib/exampleRoutes";
import { commuteFor, decide, delayedLeg, type Settings } from "../experience/decisionPlan";
import { routeCursor } from "../experience/routeMotion";
import type { RouteEvidence } from "../lib/tripDomain";

const day = legPairs(demoCalendarEntries(), "2026-12-05");
const leg = day.find(isDemoCongestionLeg)!;
const settings: Settings = { preferences: {}, buffers: {}, access: {} };
const selected = { mode: "driving" as const, choice: 0 };
const read = (mode: TravelMode, minutes: number): RouteEvidence => ({
  mode,
  minutes,
  points: [],
  source: "estimate",
  observedAt: DEMO_NOW,
  shapeState: "reference",
});

describe("journey decisions", () => {
  it("resolves actual incoming legs, meal anchors and the next departure from a station", () => {
    const queries = day
      .filter((l) => !l.sameSpot && !l.crossCity)
      .map((l) => referenceKey(l.from.place, l.to.place, "driving"));
    expect(queries).toEqual(
      ["campus-sip", "station-hku", "hku-west", "west-zhangjiang", "zhangjiang-hotel"].map((s) => s + "/driving"),
    );
    expect(commuteFor(day, "demo-sh-arrive")?.to.event.id).toBe("demo-competition");
    expect(commuteFor(day, "demo-expo")?.from.event.id).toBe("demo-lunch");
    expect(commuteFor(day, "demo-visit")).toBe(leg);
    expect(commuteFor(day, "demo-dinner")?.to.event.id).toBe("demo-checkin");
    expect(commuteFor(day, "missing")).toBeUndefined();
  });
  it.each([
    [false, 19, 4, "16:34"],
    [true, 7, -8, "16:22"],
  ] as const)("isolates a 15 minute what-if under congestion=%s", (jam, normal, shifted, time) => {
    const options = demoLegResults([leg], DEMO_NOW, jam)[leg.id];
    const copy = structuredClone(leg);
    const baseline = decide(leg, options, selected, settings, DEMO_NOW).plan;
    const test = decide(delayedLeg(leg, 15), options, selected, settings, DEMO_NOW).plan;
    expect(baseline.remainingMinutes).toBe(normal);
    expect(test.remainingMinutes).toBe(shifted);
    expect(legClock(test.latestDeparture)).toBe(time);
    expect(legClock(test.estimatedArrival)).toBe(jam ? "17:18" : "17:06");
    expect(leg).toEqual(copy);
  });
  it("honors another commitment and preserves an unknown end", () => {
    expect(delayedLeg({ ...leg, departure: "2026-12-05T16:40:00+08:00" }, 15).gapMinutes).toBe(40);
    expect(delayedLeg({ ...leg, endPending: true }, 15).gapMinutes).toBe(65);
  });
  it("does not assume car access, treat failed data as fast, or combine simulation and reference into one ranking", () => {
    const routes = {
      driving: read("driving", 21),
      selfDrive: read("selfDrive", 5),
      transit: { ...read("transit", 10), shapeState: "failed" as const },
    };
    expect(decide(leg, routes, selected, settings, DEMO_NOW).best?.mode).toBe("driving");
    const simulated = {
      ...routes,
      driving: { ...read("driving", 57), source: "synthetic" as const },
      transit: read("transit", 10),
    };
    expect(decide(leg, simulated, selected, settings, DEMO_NOW).best).toBeUndefined();
  });
  it("uses door-to-door, access, leg buffer and preference without choosing a tight option over a safe one", () => {
    const key = placePairKey(leg);
    const custom: Settings = {
      preferences: { [key]: "driving" },
      buffers: { [key]: 12 },
      access: { driving: 14 },
    };
    const routes = { driving: read("driving", 30), transit: read("transit", 33) };
    const choice = decide(leg, routes, selected, custom, DEMO_NOW);
    expect(choice.plan.remainingMinutes).toBe(9);
    expect(choice.best?.mode).toBe("transit");
    expect(decide(leg, routes, selected, { ...custom, access: { driving: 8 } }, DEMO_NOW).best?.mode).toBe(
      "driving",
    );
    expect(decide(day[0], routes, selected, settings, DEMO_NOW).best).toBeUndefined();
  });
  it("respects the supplier observation time even for a newly received cache hit", () => {
    expect(referenceLife(1, 1800000)).toBe(1);
    expect(referenceLife(1, 1800001)).toBe(0);
    expect(referenceLife(NaN, 10)).toBe(0);
  });
  it("never animates through a missing section or an intercity relation", () => {
    const sample = routeCursor([
      {
        id: "a",
        kind: "walk",
        path: [
          [120, 30],
          [121, 30],
        ],
        focus: "active",
      },
      {
        id: "link",
        kind: "relation",
        path: [
          [121, 30],
          [124, 30],
        ],
        focus: "active",
      },
      {
        id: "b",
        kind: "transit",
        path: [
          [124, 30],
          [125, 30],
        ],
        focus: "active",
      },
    ])!;
    for (let i = 0; i <= 100; i++) {
      const [x] = sample(i / 100);
      expect(x <= 121 || x >= 124).toBe(true);
    }
    expect(sample(1)).toEqual([125, 30]);
  });
});
