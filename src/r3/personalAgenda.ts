import type { CalendarEntry } from "../lib/calendarEvents";
import type { Mailbox } from "../lib/useTripMailbox";
import { collectTripBookings, type OrderPoint } from "../lib/businessOrders";
import { validShapes, type RouteShape } from "../lib/routeShapes";
export type Coord = { name: string; lng: number; lat: number };
export type Visit = {
  id: string;
  title: string;
  start: string;
  end: string;
  where: string;
  source: string;
  to?: Coord;
  arrival?: Coord;
  terminal?: OrderPoint;
  exit?: OrderPoint;
  note?: string;
  allDay?: boolean;
  review?: boolean;
  stay?:boolean;
};
export const dayOf = (t: string) =>
  t.length === 10
    ? t
    : new Date(Date.parse(t) + 28800000).toISOString().slice(0, 10);
export const clock = (t: string) =>
  t.length === 10
    ? "全天"
    : new Date(Date.parse(t) + 28800000).toISOString().slice(11, 16);
export function conflicts(items: Visit[], v: Visit) {
  return items.filter(
    (x) =>
      x.id !== v.id &&
      !x.allDay &&
      !v.allDay &&
      Date.parse(v.start) < Date.parse(x.end) &&
      Date.parse(x.start) < Date.parse(v.end),
  );
}
export const coord = (p?: Coord) =>
  p && Number.isFinite(p.lng) && Number.isFinite(p.lat)
    ? { name: p.name, lng: p.lng, lat: p.lat }
    : undefined;
export function upcoming(
  entries: CalendarEntry[],
  mail: Mailbox | undefined,
  today: string,
  cities: string[] = [],
) {
  const valid = entries.filter(
    (e) =>
      !e.google?.deletedAt &&
      !e.google?.stale &&
      Number.isFinite(Date.parse(e.start)) &&
      Number.isFinite(Date.parse(e.end)),
  );
  const m =
    mail?.connected && !mail.needsReconnect && !mail.singleSample
      ? mail
      : undefined;
  const bookings = collectTripBookings(
    valid,
    m?.orders ?? [],
    m?.bookings ?? [],
    cities,
    m?.changes,
    m?.lastSync,
  );
  const rows: Visit[] = valid.map((e) => ({
    id: "event:" + e.id,
    title: e.title,
    start: e.start,
    end: e.end,
    where: e.location || e.place?.name || "地点待定",
    source: e.id.startsWith("owner-import:")?"Google 日历 · 一次导入":e.google ? "Google 日历" : "Wayline",
    allDay: e.allDay,
    to: coord(e.place),
  }));
  for (const b of bookings) {
    const linked = rows.find((x) => x.id === "event:" + b.id);
    const needsCheck = !!b.state && b.state !== "confirmed";
    if (linked) {
      if (needsCheck) {
        linked.review = true;
        linked.note = "订单有变动，出发前请核对。";
      }
      if (b.provenance?.some((p) => p.source === "gmail"))
        linked.source += " · Gmail";
      linked.stay=b.kind==="stay";
      if (b.from) {
        linked.terminal = b.from;
        linked.exit = b.to;
      }
      continue;
    }
    if (
      b.source !== "Gmail" ||
      b.state === "cancelled" ||
      b.state === "changed" ||
      b.refunded
    )
      continue;
    rows.push({
      id: "mail:" + b.id,
      title: b.kind === "stay" ? "住宿" : b.number || "出行订单",
      start: b.start,
      end: b.end ?? b.start,
      where: [b.from?.name, b.to.name].filter(Boolean).join(" → "),
      terminal: b.from ?? b.to,
      exit: b.from ? b.to : undefined,
      allDay: b.kind === "stay",
      stay: b.kind === "stay",
      source: "Gmail 订单",
      review: needsCheck,
      note: needsCheck ? "这笔订单需要核对。" : undefined,
    });
  }
  return rows
    .filter(
      (x) =>
        Number.isFinite(Date.parse(x.start)) &&
        Number.isFinite(Date.parse(x.end)) &&
        (dayOf(x.start) >= today || dayOf(x.end) > today),
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
export type Travel = "driving" | "transit";
export function amap(to: Coord, from?: Coord, mode: Travel = "driving") {
  const url = new URL(
    from ? "https://uri.amap.com/navigation" : "https://uri.amap.com/marker",
  );
  const xy = (p: Coord) => [p.lng, p.lat, p.name].join(",");
  if (from) {
    url.searchParams.set("from", xy(from));
    url.searchParams.set("to", xy(to));
    url.searchParams.set("mode", mode === "transit" ? "bus" : "car");
  } else {
    url.searchParams.set("position", [to.lng, to.lat].join(","));
    url.searchParams.set("name", to.name);
  }
  url.searchParams.set("coordinate", "gaode");
  return url.href;
}
export async function queryLive(
  from: Coord,
  to: Coord,
  mode: Travel,
  start: number,
  signal: AbortSignal,
): Promise<{ routes: RouteShape[]; observed: number }> {
  const places = [from, to].map(({ lng, lat }) => ({ lng, lat }));
  const res = await fetch("/api/route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(22000)]),
    body: JSON.stringify({
      places,
      mode,
      departure: mode === "transit" ? new Date(start).toISOString() : undefined,
    }),
  });
  if (!res.ok) throw Error();
  const payload = await res.json(),
    routes = payload.legs?.[0]?.alternatives;
  if (
    payload.source !== "amap" ||
    payload.mode !== mode ||
    !Number.isFinite(payload.observedAt) ||
    Math.abs(Date.now() - payload.observedAt) > 1800000 ||
    !validShapes(routes) ||
    !routes.length
  )
    throw Error();
  return { routes, observed: payload.observedAt };
}
