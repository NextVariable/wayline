import { TIME_AWARE_CLOCK, TIME_AWARE_DAYS, TIME_AWARE_EVENTS, TIME_AWARE_PAST_EVENTS, TIME_AWARE_PLACES } from "./timeAwareCase";
import { localExample, isPublicPreview } from "./publicPreview";
import { isShowcase } from "./spatialMedia";
import { demoRoute } from "./demoRoute";
import type { CalendarEntry } from "./calendarEvents";
import { calendarKey, readCalendarEntries } from "./calendarEvents";
import type { BusinessTripSettings } from "./businessTrips";
import { writeBusinessTripSettings } from "./businessTrips";
import type { Mailbox } from "./useTripMailbox";
import type { AppUser } from "./userStorage";
import type { Place } from "../types/place";
import type { LegResult } from "./useTodayLegs";
import { ALL_MODES } from "./useTodayLegs";
import type { TodayLegPair, TravelMode } from "./todayMap";
import type { BookingChange, RailOrder } from "./businessOrders";

/** A local-only owner. Nothing here is ever written to a signed-in account. */
export const DEMO_OWNER = localExample ? "demo:candidate" : isPublicPreview ? "demo:public" : isShowcase ? "demo:showcase" : "demo:wayline";
export const DEMO_USER: AppUser = { id: DEMO_OWNER, label: "演示工作区", method: "local" };
/** The demo always replays the 2026-12-05 → 12-06 Suzhou → Shanghai trip. */
export const DEMO_HOME = "苏州";
/** The demo clock, so Today is always 12/5 no matter when the workspace is opened. */
export const DEMO_NOW = TIME_AWARE_CLOCK;
import { setDemoFlag } from "./demoScope";
export { readDemoMode } from "./demoScope";

const pad = (value: number) => String(value).padStart(2, "0");
const DEMO_UTC_OFFSET_MS = 8 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** Demo dates always follow Asia/Shanghai, so hosts in other zones see the same scenario days. */
export function demoDay(offset: number, now = DEMO_NOW) {
  const date = new Date(now + DEMO_UTC_OFFSET_MS + offset * DAY_MS);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}
const at = (day: string, time: string) => `${day}T${time}:00+08:00`;

function place(id: string, name: string, city: string, lat: number, lng: number, address: string, category: Place["category"] = "business"): Place {
  return {
    id, name, city, category, type: "system", source: "system", lat, lng, address,
    openingHours: "", description: "演示工作区合成地点", tags: [], reason: "演示数据",
    status: "saved", isSaved: false, distanceText: "", externalLinks: {},
  };
}

interface DemoEventInput {
  id: string; title: string; day: string; start: string; end: string;
  location: string; place?: Place; description?: string;
}
function event(input: DemoEventInput): CalendarEntry {
  return {
    id: input.id, uid: input.id, title: input.title, location: input.location,
    description: input.description ?? "演示工作区合成日程",
    start: at(input.day, input.start), end: at(input.day, input.end),
    allDay: false, timezone: "Asia/Shanghai", calendar: "演示日历",
    ...(input.place && { place: input.place }),
  };
}

/** The single synthetic calendar: the 12/5–12/6 trip plus the two days that came before it. */
export function demoCalendarEntries(): CalendarEntry[] {
  const rows = [
    ...TIME_AWARE_PAST_EVENTS.map(([id, day, start, end, key, title]) => [id, day, start, end, key, title] as const),
    ...TIME_AWARE_EVENTS.map(([id, day, start, end, key, title]) => [id, TIME_AWARE_DAYS[day], start, end, key, title] as const),
  ].map(([id, day, start, end, key, title]) => {
    const [name, city, lat, lng, address, category] = TIME_AWARE_PLACES[key];
    return event({ id: `demo-${id}`, day, start, end, title, location: name,
      place: place(`demo-${key}`, name, city, lat, lng, address, category),
      description: id === "lunch" || id === "dinner" ? "餐厅待定，以附近活动地点为通勤锚点。" : undefined });
  });
  return rows.sort((a, b) => a.start.localeCompare(b.start));
}

export function demoSavedPlaces(): Place[] {
  return (["hku", "west", "hotel"] as const).map(key => {
    const [name, city, lat, lng, address, category] = TIME_AWARE_PLACES[key];
    return {...place(`demo-saved-${key}`, name, city, lat, lng, address, category),type:"user",source:"saved",isSaved:true};
  });
}

function seedDemoPlaces() {
  const key = `whatto.userPlaces.${DEMO_OWNER}`;
  if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(demoSavedPlaces()));
}

export const demoBusinessSettings: BusinessTripSettings = { home: DEMO_HOME, boundaries: {} };

export function createDemoMailbox(now = DEMO_NOW): Mailbox {
  const [first, second] = TIME_AWARE_DAYS;
  const orders: RailOrder[] = [
    { id: "demo-outbound", train: "G7209", origin: "苏州园区站", destination: "上海站", departAt: at(first, "07:36"), arriveAt: at(first, "08:06") },
    { id: "demo-return", train: "G7376", origin: "上海虹桥站", destination: "苏州园区站", departAt: at(second, "16:36"), arriveAt: at(second, "17:00") },
  ];
  // The return ticket was rebooked from the 16:12 service to the 16:36 one.
  const changes: BookingChange[] = [{
    id: "demo-rebooked", kind: "rail", state: "changed", replacementId: "demo-return", number: "G7370",
    from: "上海虹桥站", to: "苏州园区站", start: at(second, "16:12"), observedAt: now - 120_000,
  }];
  return { connected: true, lastSync: now - 60_000, orders, changes, singleSample: false,
    bookings: [{ id: "demo-stay", kind: "stay", city: "上海", to: TIME_AWARE_PLACES.hotel[0], start: at(first, "20:45"), end: at(second, "08:45") }],
  };
}

export const isDemoCongestionLeg = (pair: TodayLegPair) => pair.from.event.id === "demo-expo" && pair.to.event.id === "demo-visit";

/** Demo routes are estimates and cannot confirm that someone will be late. */
export function demoLegResults(pairs: TodayLegPair[], now = DEMO_NOW, congestion = false): Record<string, Partial<Record<TravelMode, LegResult>>> {
  return Object.fromEntries(pairs.map(pair => [pair.id, Object.fromEntries(
    [...ALL_MODES, "selfDrive" as const].map(mode => {
      const route = demoRoute(pair.from.place, pair.to.place, mode, now, pair.sameSpot);
      // The one leg the case replays: 西岸 → 张江 grows from 28 to 40 minutes in the simulated peak.
      if (isDemoCongestionLeg(pair) && mode === "driving")
        return [mode, { ...route, source: "synthetic", minutes: congestion ? 40 : 28, previousMinutes: congestion ? 28 : undefined }];
      return [mode, route];
    }),
  )]));
}

function removeDemoKeys() {
  try {
    // 覆盖所有以演示 owner 结尾的键（含 whereto:city-view:demo:wayline 这类非点号分隔的键）。
    const keys = Object.keys(localStorage).filter(key => key.endsWith(DEMO_OWNER));
    for (const key of keys) localStorage.removeItem(key);
  } catch { /* storage may be blocked; demo still runs in memory */ }
}

/** Writes only demo-owned keys. Safe to call repeatedly. */
export function seedDemoWorkspace() {
  const events = demoCalendarEntries();
  localStorage.setItem(calendarKey(DEMO_OWNER), JSON.stringify(events));
  writeBusinessTripSettings(DEMO_OWNER, demoBusinessSettings);
  seedDemoPlaces();
  return events;
}

export function ensureDemoWorkspace() {
  seedDemoPlaces();
  const current = readCalendarEntries(DEMO_OWNER);
  if (current.some(event => event.id === "demo-competition")) return;
  const retained = current.filter(event => !event.id.startsWith("demo-"));
  localStorage.setItem(calendarKey(DEMO_OWNER), JSON.stringify([...demoCalendarEntries(), ...retained]));
  if (!current.length) writeBusinessTripSettings(DEMO_OWNER, demoBusinessSettings);
}

export function enterDemo() {
  ensureDemoWorkspace();
  setDemoFlag(true);
}

export function resetDemo() {
  removeDemoKeys();
  const events = seedDemoWorkspace();
  setDemoFlag(true);
  return events;
}

export function exitDemo() {
  removeDemoKeys();
  setDemoFlag(false);
}
