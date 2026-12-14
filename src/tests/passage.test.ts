import { describe, expect, it } from "vitest";
import { itineraryAnswer } from "../lib/itineraryAnswer";
import { arrangePins, routeStrokes, strokePaint, type PinAnchor } from "../lib/spatialMap";
import { labelSamples } from "../experience/RouteCallouts";
import { demoCalendarEntries, DEMO_NOW, demoLegResults, isDemoCongestionLeg } from "../lib/demoWorkspace";
import { legPairs } from "../lib/todayMap";
import { assessCommute } from "../lib/tripFeasibility";
import { legClock } from "../lib/smartRoutes";

const date = "2026-12-05";
const events = demoCalendarEntries().map(({ id, title, start, end, place }) => ({
  id,
  title,
  start,
  end,
  placeName: place?.name,
}));
const facts = { events, actions: [], bookings: [], commutes: [] };

describe("private local answers", () => {
  it("finds the next timed stop by the scenario clock, including after changing days", () => {
    expect(itineraryAnswer("下一站去哪？", facts, DEMO_NOW, date)).toMatch(/08:50.*港大经管学院上海中心/);
    expect(itineraryAnswer("下一站去哪儿", facts, DEMO_NOW, "2026-12-06")).toContain("酒店退房");
    expect(itineraryAnswer("下一站去哪", facts, Date.parse(date + "T16:45:00+08:00"), date)).toContain(
      "张江科学之门",
    );
  });
  it("keeps a missing location and ignores stale stops", () => {
    const list = events.map((e) => ({ ...e, placeName: "", stale: e.id === "demo-competition" }));
    expect(itineraryAnswer("下一站", { ...facts, events: list }, DEMO_NOW, date)).toMatch(/午餐.*地点待确认/);
  });
  it("does not present check-in as proof of booking or invent a duration", () => {
    expect(itineraryAnswer("酒店到会议地点要多久？", facts, DEMO_NOW, date)).toMatch(
      /日程中的酒店.*虹桥中心酒店.*暂无/,
    );
    expect(
      itineraryAnswer(
        "今晚住哪",
        {
          ...facts,
          events: [],
          bookings: [{ id: "old", state: "cancelled", kind: "stay", title: "撤销", to: "已退", start: date }],
        },
        DEMO_NOW,
        date,
      ),
    ).not.toContain("已退");
  });
  it("uses the matching checkout leg, adding only access to the journey", () => {
    const leg = {
      fromEventId: "demo-checkout",
      toEventId: "demo-course",
      routeMinutes: 25,
      accessMinutes: 8,
      bufferMinutes: 10,
      mode: "driving",
      status: "reference",
      reference: true,
      availableMinutes: 75,
    };
    const ask = (pending: boolean) =>
      itineraryAnswer("酒店到会议地点要多久？", { ...facts, commutes: [{ ...leg, pending }] }, DEMO_NOW, date);
    expect(ask(false)).toMatch(/长江商学院.*约 33 分钟/);
    expect(ask(true)).not.toContain("33 分钟");
  });
});
describe("west to Zhangjiang", () => {
  it("reserves pickup and safety independently when the simulated road time changes", () => {
    const pair = legPairs(demoCalendarEntries(), date).find(isDemoCongestionLeg)!;
    const compare = (peak: boolean) => {
      const road = demoLegResults([pair], DEMO_NOW, peak)[pair.id].driving!;
      const { verdict: p } = assessCommute(pair, [road], "driving", {
        calendarCurrent: true,
        mailboxCurrent: true,
        now: DEMO_NOW,
      });
      return [p.doorToDoorMinutes, p.bufferMinutes, legClock(p.latestDeparture), p.remainingMinutes, p.reference];
    };
    expect(compare(false)).toEqual([36, 10, "16:34", 19, true]);
    expect(compare(true)).toEqual([48, 10, "16:22", 7, true]);
  });
  it("uses distance instead of dense turns and never samples a transfer gap", () => {
    const points = labelSamples([
      {
        path: [
          [1, 2],
          [1.001, 2],
          [1.002, 2],
          [2, 2],
        ],
      },
      {
        path: [
          [3, 2],
          [4, 2],
        ],
      },
    ]);
    expect(points[25][0]).toBeCloseTo(1.5);
    expect(points.some(([x]) => x > 2 && x < 3)).toBe(false);
    expect(labelSamples([])).toEqual([]);
  });
  it("insets captions near the edge without moving the route", () => {
    const p: PinAnchor = { x: 25, y: 130, priority: 4, labelWidth: 150 };
    const pos = arrangePins([p], { left: 8, top: 10, right: 360, bottom: 270 }, false, true);
    expect(pos.get(p)).toBe("below");
    expect(p.shift! + p.x - 75).toBeGreaterThanOrEqual(8);
    expect(p.x).toBe(25);
  });
  it("does not turn missing geometry into a road in either view", () => {
    const [s] = routeStrokes(
      [
        {
          id: "leg",
          late: false,
          source: "synthetic",
          points: [
            { latitude: 31, longitude: 121 },
            { latitude: 31.2, longitude: 121.6 },
          ],
        },
      ],
      "leg",
    );
    for (const v of ["A", "B"] as const)
      expect(strokePaint(s, true, 14, v)).toMatchObject({ strokeStyle: "dashed", showDir: false });
  });
});
