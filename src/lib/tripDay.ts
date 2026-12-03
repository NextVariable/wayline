import type { CalendarEvent } from "./tripDomain";
import { localDateKey } from "./todayMap";

/** Group mainland itineraries by Beijing date, retaining the source zone on the event. */
export function eventDay(event: Pick<CalendarEvent, "start" | "timezone">): string {
  return localDateKey(event.start);
}
