import { afterEach, beforeEach, expect, it } from "vitest";
import { buildTravelWorkspace } from "../lib/tripIntelligence";
import { assessTrip, calendarRisks } from "../lib/tripFeasibility";
import { DEMO_NOW, createDemoMailbox, demoBusinessSettings, demoCalendarEntries } from "../lib/demoWorkspace";
import { localDateKey } from "../lib/todayMap";
import { groupBusinessTrips } from "../lib/businessTrips";

const NOW = DEMO_NOW;
const freshness = { calendarCurrent: true, mailboxCurrent: true, now: NOW };

beforeEach(() => {
  (globalThis as any).localStorage = {
    getItem: () => null, setItem: () => {}, removeItem: () => {},
  };
});
afterEach(() => { delete (globalThis as any).localStorage; });

function demoWorkspace() {
  const events = demoCalendarEntries();
  const mailbox = createDemoMailbox();
  return {
    events,
    mailbox,
    model: buildTravelWorkspace({
      events,
      settings: demoBusinessSettings,
      day: new Date(NOW),
      mailbox,
      cities: ["上海", "苏州"],
      todayKey: "2026-12-05",
      selectedDayKey: "2026-12-05",
    }),
  };
}

it("groups the case into one two-day Shanghai trip out of Suzhou", () => {
  const { model } = demoWorkspace();
  expect(model.home).toBe("苏州");
  expect(model.tripModels.size).toBe(1);
  const trip = [...model.tripModels.values()][0];
  expect(trip.cities).toEqual(["上海"]);
  expect(trip.days.map(day => day.date)).toEqual(["2026-12-05", "2026-12-06"]);
  expect(trip.segments.some(segment => segment.kind === "intercity")).toBe(true);
});

it("carries both rail orders with calendar/Gmail provenance and the rebooking notice", () => {
  const { model } = demoWorkspace();
  const trip = [...model.tripModels.values()][0];
  const legs = trip.segments.flatMap(segment => segment.kind === "intercity" ? [segment.leg] : []);
  const orders = legs.flatMap(leg => leg.orders);
  const outbound = orders.find(order => order.number === "G7209");
  expect(outbound?.provenance?.map(item => item.source).sort()).toEqual(["calendar-file", "gmail"]);
  expect(orders.find(order => order.number === "G7376")).toBeDefined();
  const bookings = trip.timeline.flatMap(row => row.kind === "booking" ? [row.booking] : []);
  expect(bookings.find(order => order.number === "G7370")).toMatchObject({ state: "changed", replacementId: "demo-return" });
});

it("books the one hotel night the case needs", () => {
  const { model } = demoWorkspace();
  const trip = [...model.tripModels.values()][0];
  const nights = trip.segments.flatMap(segment => segment.kind === "stay" ? [segment.night] : []);
  expect(nights).toHaveLength(1);
  expect(nights[0].orders.some(order => order.provenance?.some(source => source.recordId === "demo-stay"))).toBe(true);
});

it("surfaces the rebooking risk with evidence and an action", () => {
  const { model } = demoWorkspace();
  const trip = [...model.tripModels.values()][0];
  const risks = assessTrip(trip, freshness);
  expect(new Set(risks.map(risk => risk.type)).has("booking-change")).toBe(true);
  expect(risks.some(risk => risk.type === "missing-transport")).toBe(false);
  expect(risks.some(risk => risk.type === "missing-stay")).toBe(false);
  for (const risk of risks) {
    expect(risk.evidence.length).toBeGreaterThan(0);
    expect(risk.action.label.length).toBeGreaterThan(0);
  }
});

it("keeps the replayed day free of invented conflicts", () => {
  const { events } = demoWorkspace();
  const risks = calendarRisks(events, freshness, "2026-12-05");
  expect(risks.every(risk => risk.status === "confirmed" || risk.status === "uncertain")).toBe(true);
});

it("keeps the case on its four fixed days", () => {
  const { events } = demoWorkspace();
  const days = [...new Set(events.map(event => localDateKey(event.start)))].sort();
  expect(days).toEqual(["2026-12-01", "2026-12-02", "2026-12-05", "2026-12-06"]);
});

it("keeps the two earlier Shanghai days as a finished trip for History", () => {
  const { events } = demoWorkspace();
  const past = groupBusinessTrips(events, demoBusinessSettings, "2026-12-05", { includePast: true })
    .filter(trip => trip.days.at(-1)!.date < "2026-12-05");
  expect(past).toHaveLength(1);
  expect(past[0].days.map(day => day.date)).toEqual(["2026-12-01", "2026-12-02"]);
  expect(groupBusinessTrips(events, demoBusinessSettings, "2026-12-05")).toHaveLength(1);
});
