import type { TripBooking } from "../lib/businessOrders";
import type { BusinessTrip } from "../lib/businessTrips";
import type { Trip } from "../lib/tripDomain";

const timeLabel = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", timeZone:"Asia/Shanghai",hour12: false });

/** A booking row shared by the Trips and History timelines. */
export function TripBookingRow({ order, now = Date.now() }: { order: Extract<Trip["timeline"][number], { kind: "booking" }>["booking"]; now?: number }) {
  const state = order.refunded && order.state === "cancelled" ? "已退款" : order.state === "cancelled" ? "收到取消通知" : order.state === "changed" ? "收到改签通知" :
    order.state === "review" ? "待核对" : !!order.end && Date.parse(order.end) < now ? "时段已过" : order.source === "日历" ? "日历安排" : "已订";
  const source = order.provenance?.some(item => item.source === "gmail") && order.provenance.some(item => item.source !== "gmail")
    ? "日历 / Gmail" : order.source;
  return (
    <li className="timeline-item is-booking trip-order-row" data-state={order.state ?? "confirmed"}>
      <span className="tl-time">{order.start.length === 10 ? "住宿" : timeLabel.format(new Date(order.start))}</span>
      <span className="tl-rail" aria-hidden="true" />
      <span className="tl-body">
        <strong>{[order.number, order.from?.name, order.to.name].filter(Boolean).join(" · ")}</strong>
        <small className="trip-order-state" data-state={order.state ?? "confirmed"}>{state} · {source}</small>
      </span>
    </li>
  );
}

/** Only an explicit notice can link two different tickets. */
export function bookingHistory(timeline: Trip["timeline"]) {
  const current = timeline.flatMap(row => row.kind === "booking" && (!row.booking.state || row.booking.state === "confirmed") ? [row.booking] : []);
  const history = new Map<string, TripBooking[]>();
  const hidden = new Set<string>();
  for (const row of timeline) {
    if (row.kind !== "booking" || !row.booking.replacementId || !["changed","cancelled"].includes(row.booking.state ?? "")) continue;
    const matches = current.filter(order => order.id === row.booking.replacementId || order.provenance?.some(source => source.source === "gmail" && source.recordId === row.booking.replacementId));
    if (matches.length !== 1) continue;
    const id = matches[0].id;
    history.set(id,[...(history.get(id) ?? []), row.booking]);
    hidden.add(row.booking.id);
  }
  return {history, hidden};
}

export function TicketHistory({orders, now}: {orders?:TripBooking[]; now:number}) {
  if (!orders?.length) return null;
  return <li className="ticket-history"><details><summary>改签前的订单（{orders.length}）</summary>
    <ol>{orders.map(order => <TripBookingRow key={order.id} order={order} now={now}/>)}</ol></details></li>;
}

export function BookingTripChoice({ orderId, trips, candidates, onAssign }: {
  orderId: string;
  trips: BusinessTrip[];
  candidates?: Map<string, string[]>;
  onAssign?: (orderId: string, tripId: string) => void;
}) {
  const eligible = trips.filter(trip => candidates?.get(orderId)?.includes(trip.id));
  if (!onAssign || !eligible.length) return null;
  return <label>归入行程 <select value="" onChange={event => onAssign(orderId, event.target.value)}>
    <option value="" disabled>选择行程</option>
    {eligible.map(trip => <option key={trip.id} value={trip.id}>
      {trip.days[0].date} · {trip.cities.join(" → ")} · {trip.days[0].events[0]?.title}
    </option>)}
  </select></label>;
}
