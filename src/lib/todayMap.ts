import type { CalendarEntry } from "./calendarEvents";
import type { Place } from "../types/place";
import { cityKey } from "./citySelection";
import { classifyLocation } from "./calendarPlaces";
import { samePlace } from "./placeIdentity";

export type TravelMode = "walking" | "transit" | "driving" | "selfDrive";
export const routeProviderMode = (mode: TravelMode) => mode === "selfDrive" ? "driving" : mode;
export interface TodayStop { event: CalendarEntry; place: Place }
export interface TodayLegPair {
  id: string;
  from: TodayStop;
  to: TodayStop;
  sameSpot: boolean;
  crossCity: boolean;
  directKm: number;
  gapMinutes: number;
  departure?: string;
  /** The previous arrangement has no confirmed end time, so feasibility stays unknown. */
  endPending?: boolean;
  defaultMode: TravelMode;
}

/** Great-circle distance in kilometres. */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 用户未选择时的初始展示方式：市内统一公交地铁，跨城只做道路参考。 */
export const defaultMode = (_directKm: number, crossCity: boolean): TravelMode =>
  crossCity ? "driving" : "transit";

const businessDate = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"});
export function localDateKey(value: string | number | Date) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) ? businessDate.format(instant) : "";
}

/** Require an explicit region or district, so mainland roads named 香港路 stay eligible. */
export function outsideMainlandStop(event: CalendarEntry) {
  if (event.place?.city) return /^(?:香港|澳门|澳門|台北|臺北|台湾|臺灣)/.test(event.place.city);
  return /(?:^|[，,、·\s])(?:香港(?:特別行政區|特别行政区|灣仔|湾仔|中環|中环|九龍|九龙|港島|港岛|新界)|(?:香港|澳门|澳門)(?=$|[，,、·\s])|Hong Kong\b)/i.test(event.location);
}

/** Calendar end boundaries are exclusive. A continuing event is context, not a new departure. */
export function continuesOnDay(event: CalendarEntry, day: string) {
  if (event.google?.deletedAt || localDateKey(event.start) >= day) return false;
  if (event.allDay) return event.end.slice(0, 10) > day;
  return Date.parse(event.end) > Date.parse(day + "T00:00:00+08:00");
}

/** Not all-day, not an online meeting, not ignored: the events that can sit on a timeline. */
const onTimeline = (e: CalendarEntry) => !e.allDay && Number.isFinite(Date.parse(e.start)) && e.placeResolution?.status !== "ignored" && e.placeResolution?.status !== "online" && classifyLocation(e.location) !== "online";
const hasPlace = (e: CalendarEntry): e is CalendarEntry & { place: Place } => !!e.place && !e.google?.stale;

export function pickDay(events: CalendarEntry[], now: Date, options: { todayKey?: string; dayOf?: (event: CalendarEntry) => string } = {}): { dateKey: string; isToday: boolean; nextLabel?: string } | null {
  const dayOf = options.dayOf ?? ((event: CalendarEntry) => localDateKey(event.start));
  const today = options.todayKey ?? localDateKey(now);
  const days = [...new Set(events.filter(e => onTimeline(e) && hasPlace(e)).map(dayOf))].filter(k => k >= today).sort();
  if (!days.length) return null;
  const dateKey = days[0];
  if (dateKey === today) return { dateKey, isToday: true };
  const [, month, day] = dateKey.split("-");
  return { dateKey, isToday: false, nextLabel: `${Number(month)} 月 ${Number(day)} 日` };
}

/** Placed events of one local day, in start order. */
export function stopsOfDay(events: CalendarEntry[], dateKey: string, dayOf: (event: CalendarEntry) => string = e => localDateKey(e.start)): TodayStop[] {
  return events
    .filter(e => onTimeline(e) && dayOf(e) === dateKey && hasPlace(e))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map(e => ({ event: e, place: e.place! }));
}

/**
 * Neighbouring placed events. An event on that day that is on the timeline but has no place yet sits between
 * its neighbours in time, so they are not joined across it: where the person goes in between is unknown.
 */
export function legPairs(events: CalendarEntry[], dateKey: string, dayOf: (event: CalendarEntry) => string = e => localDateKey(e.start)): TodayLegPair[] {
  const sameDay = events
    .filter(e => onTimeline(e) && dayOf(e) === dateKey)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const online = events.filter(event => !event.allDay && dayOf(event) === dateKey &&
    (event.placeResolution?.status === "online" || classifyLocation(event.location) === "online") && !event.google?.stale)
    .sort((a,b) => Date.parse(a.start)-Date.parse(b.start));
  let onlineIndex = 0;
  let onlineEnd = Number.NEGATIVE_INFINITY;
  const pairs: TodayLegPair[] = [];
  for (let i = 1; i < sameDay.length; i += 1) {
    const prev = sameDay[i - 1], next = sameDay[i];
    if (!hasPlace(prev) || !hasPlace(next) || outsideMainlandStop(prev) || outsideMainlandStop(next)) continue;
    const from: TodayStop = { event: prev, place: prev.place }, to: TodayStop = { event: next, place: next.place };
    const nextStart=Date.parse(next.start);
    while (onlineIndex<online.length && Date.parse(online[onlineIndex].start)<nextStart) {
      onlineEnd=Math.max(onlineEnd,Date.parse(online[onlineIndex].end));
      onlineIndex++;
    }
    const prevEnd=Date.parse(prev.end);
    const departure=Math.max(prevEnd,onlineEnd);
    const directKm = haversineKm(from.place, to.place);
    const crossCity = cityKey(from.place.city) !== cityKey(to.place.city);
    pairs.push({
      id: `${prev.id}>${next.id}`, from, to,
      sameSpot: samePlace(from.place, to.place),
      crossCity, directKm,
      gapMinutes: Math.floor((nextStart-departure) / 60000),
      ...(departure > prevEnd && {departure:new Date(departure).toISOString()}),
      ...(prev.local?.endPending && {endPending:true}),
      defaultMode: defaultMode(directKm, crossCity),
    });
  }
  return pairs;
}

export interface LegOption { mode: TravelMode; minutes: number; source: "amap" | "estimate" | "synthetic" }

export const modeName = (mode: TravelMode) => ({ walking: "步行", transit: "地铁公交", driving: "打车", selfDrive: "自驾" })[mode];
/** 稳定的地点对键：模式偏好、缓冲覆盖都按它存储，改期不影响选择。 */
export const placePairKey = (pair: Pick<TodayLegPair, "from" | "to">) => JSON.stringify([pair.from.place.id, pair.to.place.id]);
