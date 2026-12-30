import { cityCatalog } from "../data/cities";
import type { CalendarEntry } from "./calendarEvents";
import { orderKind } from "../../shared/travel-order.mjs";
import { calendarAddressCity, cityKey } from "./citySelection";
import { classifyLocation } from "./calendarPlaces";
import { eventDay } from "./tripDay";
import { samePlace } from "./placeIdentity";
import type { Place } from "../types/place";

export function tripEventCity(event: CalendarEntry): string | undefined {
  if (event.place?.city) return cityKey(event.place.city);
  const location = event.location.trim();
  const leading = calendarAddressCity(location)?.name;
  // A named branch identifies a city but says nothing about the exact venue.
  const branchLabel = location.replace(/(?:授课点|校区|分会场|会场)(?:[（(]待定[）)]|待定)?$/, "");
  const branch = branchLabel !== location
    ? cityCatalog.find(({ name }) => branchLabel.endsWith(name) || branchLabel.endsWith(name + "市"))?.name
    : undefined;
  if (leading && branch && leading !== branch) return undefined;
  const city = leading ?? branch;
  return city ? cityKey(city) : undefined;
}
export interface BusinessTrip {
  id: string;
  days: { date: string; events: CalendarEntry[] }[];
  cities: string[];
}
export interface BusinessTripSettings {
  home: string;
  boundaries: Record<string, "split" | "join">;
  inferHome?: boolean;
  bookingTrips?: Record<string,string>;
}
export const emptyTripSettings: BusinessTripSettings = { home: "", boundaries: {} };

export function groupBusinessTrips(events: CalendarEntry[], settings: BusinessTripSettings, today: string,
  options: { includePast?: boolean } = {}): BusinessTrip[] {
  const home = cityKey(settings.home);
  if (!home) return [];
  const trips: BusinessTrip[] = [];
  let current: BusinessTrip | undefined;
  let homeBetween = false;
  let lastLocatedDay: string | undefined;
  const timed = events.filter(e =>
    !orderKind(e.title) && !e.allDay && !e.google?.stale && e.placeResolution?.status !== "ignored" &&
    e.placeResolution?.status !== "online" && Number.isFinite(Date.parse(e.start)))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  for (const event of timed) {
    const city = tripEventCity(event);
    if (!city || /^(未知|未识别|其他|全部)/.test(city)) continue;
    if (city === home) {
      if (event.place) homeBetween = true;
      continue;
    }
    const date = eventDay(event);
    const previous = lastLocatedDay ?? current?.days.at(-1)?.date;
    const gap = previous ? (Date.parse(date) - Date.parse(previous)) / 86_400_000 : 0;
    const boundary = settings.boundaries[event.id];
    // City evidence can extend a nearby itinerary, but cannot create a point or a new automatic trip.
    if (!event.place) {
      if (classifyLocation(event.location) !== "text" || event.google?.deletedAt ||
          !current || !lastLocatedDay || current.cities.at(-1) !== city || homeBetween ||
          Date.parse(date) - Date.parse(lastLocatedDay) > 86_400_000) continue;
    }
    if (!current || boundary === "split" || (boundary !== "join" && (gap > 2 || homeBetween))) {
      current = { id: event.id, days: [], cities: [] };
      trips.push(current);
      lastLocatedDay = undefined;
    }
    if (event.place) lastLocatedDay = date;
    const last = current.days.at(-1);
    if (last?.date === date) last.events.push(event);
    else current.days.push({ date, events: [event] });
    if (!current.cities.length || cityKey(current.cities.at(-1)!) !== city) current.cities.push(event.place?.city || city);
    homeBetween = false;
  }
  return options.includePast ? trips : trips.filter(trip => trip.days.at(-1)!.date >= today);
}

export function tripPlaces(trip: BusinessTrip | undefined): Place[] {
  const places: Place[] = [];
  for (const event of trip?.days.flatMap(day => day.events) ?? []) {
    const point = event.place;
    if (!point) continue;
    const known = places.find(place => samePlace(place, point));
    if (known) known.calendarEventIds!.push(event.id);
    else places.push({ ...point, calendarEventIds: [event.id] });
  }
  return places;
}

export function readBusinessTripSettings(owner: string): BusinessTripSettings {
  try {
    const value = JSON.parse(localStorage.getItem(`wayline.businessTrips.${owner}`) ?? "null");
    if (typeof value?.home !== "string") return emptyTripSettings;
    return {
      home: value.home,
      ...(value.inferHome === false && { inferHome: false }),
      ...(value.bookingTrips && { bookingTrips:Object.fromEntries(Object.entries(value.bookingTrips).filter(([, id]) => typeof id === "string")) as Record<string,string> }),
      boundaries: Object.fromEntries(Object.entries(value.boundaries ?? {}).filter(
        (entry): entry is [string, "split" | "join"] => entry[1] === "split" || entry[1] === "join")),
    };
  } catch { return emptyTripSettings; }
}

export function writeBusinessTripSettings(owner: string, settings: BusinessTripSettings) {
  localStorage.setItem(`wayline.businessTrips.${owner}`, JSON.stringify(settings));
}
