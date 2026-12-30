import { assignTripBookings, collectTripBookings, inferBookingHome, type BookingChange, type GmailBooking, type RailOrder, type StayNight, type TravelGap } from "./businessOrders";
import { groupBusinessTrips, type BusinessTrip, type BusinessTripSettings } from "./businessTrips";
import type { CalendarEvent, Trip, TripSegment } from "./tripDomain";
import { type TodayLegPair, legPairs, localDateKey as dayKey, pickDay, stopsOfDay } from "./todayMap";
import { eventDay } from "./tripDay";

export type TripPlan = { legs: TravelGap[]; nights: StayNight[] };
/** Events and assigned bookings in one chronological timeline, shared by Trips and History. */
export function tripTimeline(trip: BusinessTrip, plan: TripPlan): Trip["timeline"] {
  const events = trip.days.flatMap(day => day.events);
  const allOrders = [...new Map([...plan.legs, ...plan.nights].flatMap(segment =>
    segment.orders.map(order => [order.id, order] as const))).values()];
  const timeline: Trip["timeline"] = [
    ...events.map(event => ({kind:"event" as const, event})),
    ...allOrders.map(booking => ({kind:"booking" as const, booking})),
  ];
  const at = (row: Trip["timeline"][number]) => Date.parse(row.kind === "event" ? row.event.start :
    row.booking.start.length === 10 ? row.booking.start + "T00:00:00+08:00" : row.booking.start);
  return timeline.sort((left, right) => at(left) - at(right));
}


// A booked journey connects two timed station events. Never quote a taxi for
// the ride itself, even if a later cancellation makes the itinerary uncertain.
export function scheduledRide(pair: TodayLegPair, bookings: ReturnType<typeof collectTripBookings>) {
  const {from,to} = pair;
  const normalize = (name:string) => name.replace(/\s|站$/g, "").toUpperCase();
  const matches = bookings.filter(b => b.kind !== "stay" && b.from && b.number &&
    Date.parse(b.start) === Date.parse(from.event.start) &&
    normalize(b.from.name) === normalize(from.place.name) && normalize(b.to.name) === normalize(to.place.name) &&
    (b.end ? Date.parse(b.end) === Date.parse(to.event.start) :
      [from,to].every(stop => stop.event.title.toUpperCase().split(/[^A-Z0-9]+/).includes(b.number!.toUpperCase()))));
  if (!matches.length) return;
  const active = matches.filter(b => !b.refunded && (!b.state || b.state==="confirmed"));
  const ticket = active.length === 1 ? active[0] : undefined;
  const first = matches[0];
  const state = ticket ? "" : matches.length > 1 ? "待核对" : first.refunded ? "已退款" :
    first.state === "cancelled" ? "已取消" : first.state === "changed" ? "已改签" : "待核对";
  const label = ticket ? [ticket.kind==="rail"?"铁路":"航班",ticket.number,Math.round((Date.parse(to.event.start)-Date.parse(from.event.start))/60000)+" 分钟"].join(" · ") :
    "城际交通 · " + state;
  return { pair, label, confirmed:!!ticket };
}

export function buildTravelWorkspace({events, settings, day, mailbox, cities, todayKey, selectedDayKey, dayOf}: {
  events:CalendarEvent[]; settings:BusinessTripSettings; day:Date; cities:string[];
  todayKey?:string; selectedDayKey?:string; dayOf?:(event:CalendarEvent)=>string;
  mailbox?:{ orders:RailOrder[]; bookings?:GmailBooking[]; changes?:BookingChange[]; lastSync:number|null };
}) {
  const bookings = collectTripBookings(events, mailbox?.orders ?? [], mailbox?.bookings ?? [], cities, mailbox?.changes, mailbox?.lastSync);
  const home = settings.home || (settings.inferHome !== false ? inferBookingHome(bookings) : "") || "";
  const today = todayKey ?? dayKey(day);
  const keyOf = dayOf ?? ((event: CalendarEvent) => dayKey(event.start));
  const trips = groupBusinessTrips(events, {...settings,home}, today);
  const ambiguous = new Map<string,string[]>();
  const plans = assignTripBookings(trips, home, bookings, settings.bookingTrips, ambiguous);
  const tripModels = new Map(trips.map(trip => {
    const plan = plans.get(trip.id)!;
    const timeline = tripTimeline(trip, plan);
    const segments:TripSegment[] = [
      ...trip.days.flatMap(day => legPairs(day.events,day.date,eventDay).filter(pair => !pair.crossCity && !scheduledRide(pair,bookings))
        .map(pair => ({kind:"commute" as const,id:pair.id,pair}))),
      ...plan.legs.map(leg => {
        const constraints:Extract<TripSegment,{kind:"intercity"}>["constraints"] = [];
        if (leg.after && leg.afterEventId) constraints.push({eventId:leg.afterEventId,kind:"depart-after",at:leg.after});
        if (leg.before && leg.beforeEventId) constraints.push({eventId:leg.beforeEventId,kind:"arrive-before",at:leg.before});
        return {kind:"intercity" as const,id:leg.id,leg,constraints};
      }),
      ...plan.nights.map(night => ({kind:"stay" as const,id:`stay:${night.date}:${night.city}`,night})),
    ];
    const model:Trip = {...trip,timeline,segments};
    return [trip.id,model] as const;
  }));
  const todayDay = selectedDayKey ? {dateKey:selectedDayKey,isToday:selectedDayKey===today,nextLabel:undefined} : pickDay(events,day,{todayKey:today,dayOf:keyOf});
  const legs = todayDay ? legPairs(events,todayDay.dateKey,keyOf) : [];
  const rides = new Map(legs.flatMap(pair => {
    const ride = scheduledRide(pair,bookings);
    return ride ? [[pair.from.event.id,ride] as const] : [];
  }));
  return {home,trips,plans,ambiguous,tripModels,today:todayDay,rides,
    stops:todayDay ? stopsOfDay(events,todayDay.dateKey,keyOf) : [],
    pairs:legs.filter(p=>!rides.has(p.from.event.id))};
}
