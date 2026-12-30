import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  DEMO_OWNER, DEMO_USER, createDemoMailbox, demoCalendarEntries, demoLegResults,
  enterDemo, exitDemo, readDemoMode, resetDemo, seedDemoWorkspace,
} from "../lib/demoWorkspace";
import { geocodeCity, searchPlaceCandidates } from "../lib/geoSearch";
import { calendarKey } from "../lib/calendarEvents";
import { localDateKey, type TodayLegPair } from "../lib/todayMap";
import type { Place } from "../types/place";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) {
    this.values.set(key, value);
    Object.defineProperty(this, key, { value, enumerable: true, configurable: true, writable: true });
  }
  removeItem(key: string) {
    this.values.delete(key);
    delete (this as unknown as Record<string, unknown>)[key];
  }
  clear() { for (const key of [...this.values.keys()]) this.removeItem(key); }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  get length() { return this.values.size; }
}

beforeEach(() => {
  (globalThis as any).localStorage = new MemoryStorage();
  (globalThis as any).sessionStorage = new MemoryStorage();
});
afterEach(() => {
  delete (globalThis as any).localStorage;
  delete (globalThis as any).sessionStorage;
});

const NOW = Date.parse("2026-12-05T00:10:00Z");

it("keeps demo data in a dedicated owner and never touches another space", () => {
  localStorage.setItem("whatto.userPlaces.guest", JSON.stringify([{ id: "real-place" }]));
  localStorage.setItem(calendarKey("guest"), JSON.stringify([{ id: "real-event" }]));
  enterDemo();
  expect(readDemoMode()).toBe(true);
  expect(localStorage.getItem("whatto.userPlaces.guest")).toContain("real-place");
  expect(localStorage.getItem(calendarKey("guest"))).toContain("real-event");
  expect(JSON.parse(localStorage.getItem(`whatto.userPlaces.${DEMO_OWNER}`) ?? "[]").map((place: {name:string}) => place.name))
    .toEqual(["港大经管学院上海中心","西岸国际会展中心","城际上海虹桥中心酒店"]);
  expect(JSON.parse(localStorage.getItem(calendarKey(DEMO_OWNER)) ?? "[]")).toHaveLength(16);
  expect(localStorage.getItem(`wayline.businessTrips.${DEMO_OWNER}`)).toContain("苏州");
  localStorage.setItem(`whereto:city-view:${DEMO_OWNER}`, JSON.stringify({city: "苏州"}));
  exitDemo();
  expect(readDemoMode()).toBe(false);
  expect(localStorage.getItem(calendarKey(DEMO_OWNER))).toBeNull();
  expect(localStorage.getItem(`whereto:city-view:${DEMO_OWNER}`)).toBeNull();
  expect(localStorage.getItem("whatto.userPlaces.guest")).toContain("real-place");
});

it("reseeds the same synthetic scenario on reset", () => {
  seedDemoWorkspace();
  const before = localStorage.getItem(calendarKey(DEMO_OWNER));
  localStorage.setItem(calendarKey(DEMO_OWNER), "[]");
  resetDemo();
  expect(localStorage.getItem(calendarKey(DEMO_OWNER))).toBe(before);
});

it("replays the fixed 12/5–12/6 Suzhou → Shanghai case with orders, a stay and a rebooking", () => {
  const events = demoCalendarEntries();
  expect([...new Set(events.map(event => localDateKey(event.start)))]).toEqual(["2026-12-01", "2026-12-02", "2026-12-05", "2026-12-06"]);
  const trip = events.filter(event => localDateKey(event.start) === "2026-12-05");
  expect(trip).toHaveLength(9);
  expect(trip[0].place?.city).toBe("苏州");
  expect(trip.at(-1)?.place?.name).toBe("城际上海虹桥中心酒店");

  const mailbox = createDemoMailbox();
  expect(mailbox.orders.map(order => order.train)).toEqual(["G7209", "G7376"]);
  expect(mailbox.changes?.map(change => [change.number, change.state, change.replacementId]))
    .toEqual([["G7370", "changed", "demo-return"]]);
  expect(mailbox.bookings?.map(booking => booking.to)).toEqual(["城际上海虹桥中心酒店"]);
  expect(mailbox.lastSync).toBe(NOW - 60_000);
});

it("labels demo legs as estimates, never as provider routes", () => {
  const place = (lat: number, lng: number, id: string): Place => ({
    id, name: id, city: "上海", category: "business", type: "system", source: "system",
    lat, lng, address: "", openingHours: "", description: "", tags: [], reason: "",
    status: "saved", isSaved: false, distanceText: "", externalLinks: {},
  });
  const pair: TodayLegPair = {
    id: "a-b", sameSpot: false, crossCity: false, directKm: 5, gapMinutes: 60, defaultMode: "driving",
    from: { event: { id: "a" } as any, place: place(31.23, 121.47, "a") },
    to: { event: { id: "b" } as any, place: place(31.25, 121.5, "b") },
  };
  const legs = demoLegResults([pair], NOW)["a-b"];
  for (const mode of ["walking", "transit", "driving"] as const) {
    expect(legs?.[mode]?.source).toBe("estimate");
    expect(legs?.[mode]?.observedAt).toBe(NOW);
    expect(legs?.[mode]?.minutes).toBeGreaterThan(0);
    expect(legs?.[mode]?.points).toHaveLength(2);
  }
});

it("marks the replayed 西岸 → 张江 leg as simulated and shows the peak growth", () => {
  const place = (id: string): Place => ({
    id, name: id, city: "上海", category: "business", type: "system", source: "system",
    lat: 31.17, lng: 121.5, address: "", openingHours: "", description: "", tags: [], reason: "",
    status: "saved", isSaved: false, distanceText: "", externalLinks: {},
  });
  const pair: TodayLegPair = {
    id: "expo-visit", sameSpot: false, crossCity: false, directKm: 14, gapMinutes: 65, defaultMode: "driving",
    from: { event: { id: "demo-expo" } as any, place: place("west") },
    to: { event: { id: "demo-visit" } as any, place: place("zhangjiang") },
  };
  expect(demoLegResults([pair], NOW)["expo-visit"]?.driving).toMatchObject({ source: "synthetic", minutes: 28 });
  expect(demoLegResults([pair], NOW, true)["expo-visit"]?.driving).toMatchObject({ source: "synthetic", minutes: 40, previousMinutes: 28 });
});

it("uses a local-only demo user", () => {
  expect(DEMO_USER.method).toBe("local");
  expect(DEMO_OWNER.startsWith("demo:")).toBe(true);
});

it("never reaches place providers while the demo is active", async () => {
  const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchSpy);
  const city = { name: "上海", lat: 31.2, lng: 121.5, zoom: 11 };
  try {
    enterDemo();
    expect(await searchPlaceCandidates("任意地点", city)).toEqual([]);
    expect((await geocodeCity("苏州", city)).name).toBe("上海");
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
