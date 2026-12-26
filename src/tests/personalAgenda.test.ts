import { it, expect } from "vitest";
import { amap, upcoming, conflicts, clock, dayOf } from "../r3/personalAgenda";
import type { CalendarEntry } from "../lib/calendarEvents";
const event = (id: string, h: number) =>
  ({
    id,
    title: id,
    start: "2027-01-01T0" + h + ":00:00Z",
    end: "2027-01-01T0" + (h + 2) + ":00:00Z",
    location: "上海",
    allDay: false,
  }) as CalendarEntry;
it("never falls back to example trips when disconnected", () =>
  expect(upcoming([], undefined, "2027-01-01")).toEqual([]));
it("keeps alternatives, excludes deleted and stale events, and uses strict overlap", () => {
  const a = upcoming(
    [
      event("B", 4),
      event("A", 3),
      event("C", 5),
      { ...event("D", 3), google: { stale: true } as CalendarEntry["google"] },
      {
        ...event("E", 3),
        google: { deletedAt: "y" } as CalendarEntry["google"],
      },
    ],
    undefined,
    "2027-01-01",
  );
  expect(a.map((x) => x.title)).toEqual(["A", "B", "C"]);
  expect(conflicts(a, a[0]).map((x) => x.title)).toEqual(["B"]);
  expect(a[0].to).toBeUndefined();
});
it("keeps Shanghai time and never treats a station as the current location", () => {
  expect(dayOf("2026-12-31T17:00:00Z")).toBe("2027-01-01");
  expect(clock("2026-12-31T17:00:00Z")).toBe("01:00");
  const [x] = upcoming([event("A", 1)], undefined, "2027-01-01");
  const url = new URL(amap({ name: x.title, lat: 31, lng: 121 })!);
  expect(url.searchParams.has("from")).toBe(false);
});
it("drops orders after disconnect", () => {
  const mail = {
    lastSync: null,
    connected: true,
    orders: [
      {
        id: "a",
        train: "G1",
        origin: "甲",
        destination: "乙",
        departAt: "2027-01-01T06:00:00Z",
      },
    ],
  };
  expect(upcoming([], mail, "2027-01-01")).toHaveLength(1);
  expect(
    upcoming([], { ...mail, connected: false }, "2027-01-01"),
  ).toHaveLength(0);
});

import { liveEntry } from "../lib/liveEntry";
import { queryLive } from "../r3/personalAgenda";
import { vi, afterEach } from "vitest";
afterEach(() => vi.unstubAllGlobals());
it("keeps R3 for the same-tab OAuth roundtrip, not the portfolio or other routes", () => {
  const keys = new Map<string, string>();
  const tab = {
    setItem: (k: string, v: string) => {
      keys.set(k, v);
    },
    getItem: (k: string) => keys.get(k) ?? null,
    removeItem: (k: string) => {
      keys.delete(k);
    },
  };
  const live = (suffix: string) =>
    liveEntry(new URL("http://127.0.0.1:8787/" + suffix), tab);
  expect(live("")).toBe(false);
  expect(live("?route=r3")).toBe(true);
  expect(live("")).toBe(true);
  expect(live("?gmail=connected")).toBe(true);
  expect(live("showcase")).toBe(false);
  expect(live("?route=plus")).toBe(false);
  expect(live("")).toBe(false);
});
it("never mixes single-order samples, expired Gmail sessions or cancelled orders into R3", () => {
  const row = {
    id: "x",
    train: "G123",
    origin: "甲站",
    destination: "乙站",
    departAt: "2027-01-01T06:00:00Z",
  };
  const m = { lastSync: null, connected: true, orders: [row] };
  expect(upcoming([], { ...m, singleSample: true }, "2027-01-01")).toEqual([]);
  expect(upcoming([], { ...m, needsReconnect: true }, "2027-01-01")).toEqual(
    [],
  );
  expect(
    upcoming(
      [],
      {
        ...m,
        changes: [
          {
            id: "y",
            number: row.train,
            start: row.departAt,
            from: row.origin,
            to: row.destination,
            observedAt: Date.now(),
            kind: "rail",
            state: "cancelled",
          },
        ],
      },
      "2027-01-01",
    ),
  ).toEqual([]);
});
it("accepts only fresh matching AMap shapes and sends coordinates without meeting text", async () => {
  const origin = { name: "private", lng: 121, lat: 31 },
    dest = { name: "private", lng: 121.1, lat: 31.1 };
  const sample = {
    source: "amap",
    mode: "driving",
    observedAt: Date.now(),
    legs: [
      {
        alternatives: [
          {
            index: 0,
            duration: 120,
            distance: 100,
            traffic: [],
            segments: [
              {
                kind: "road",
                path: [
                  [121, 31],
                  [121.1, 31.1],
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  const request = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => sample });
  vi.stubGlobal("fetch", request);
  const go = () =>
    queryLive(
      origin,
      dest,
      "driving",
      Date.now(),
      new AbortController().signal,
    );
  expect((await go()).routes).toHaveLength(1);
  expect(request.mock.calls[0][1].body).not.toContain("private");
  for (const change of [
    { observedAt: 1 },
    { mode: "transit" },
    { source: "estimate" },
    { legs: [] },
  ]) {
    request.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ...sample, ...change }),
    });
    await expect(go()).rejects.toThrow();
  }
});
