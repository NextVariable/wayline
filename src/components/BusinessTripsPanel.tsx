import { DestinationArt } from "./DestinationArt";
import { JourneyIcon } from "../experience/JourneyIcon";
import styles from "./TripStory.module.css";
import { TimelineRow } from "../experience/TimelineRow";
import { Control, SurfaceHeading } from "../experience/Controls";
import { BusinessTripCommute } from "./BusinessTripCommute";
import type { TripPlan } from "../lib/tripIntelligence";
import { ChevronRight, CircleCheck, CircleDashed } from "lucide-react";
import { usePanelFocus } from "../lib/usePanelFocus";
import type { Trip } from "../lib/tripDomain";
import type { TripAction } from "../lib/actionItems";
import { localDateKey } from "../lib/todayMap";
import type { BusinessTrip } from "../lib/businessTrips";
import { revealBooking } from "./TripBookingRow";
import { useRef, Fragment, type ComponentProps, type ReactNode } from "react";
import type { City } from "../types/place";
import { CityPicker } from "./CityPicker";
import { TripActions } from "./TripActions";
import { bookingHistory, BookingTripChoice, TicketHistory, TripBookingRow } from "./TripBookingRow";

import type {TripBooking} from "../lib/businessOrders";

interface Props {
  grip?: ReactNode;
  looseOrders?:TripBooking[];
  candidates?:Map<string,string[]>;
  onAssign?:(orderId:string,tripId:string)=>void;
  unified?: boolean;
  home: string;
  connections?: ReactNode;
  commuteKey?: string;
  commute?: Omit<ComponentProps<typeof BusinessTripCommute>, "renderRows">;
  timeline?: Trip["timeline"];
  actions?: TripAction[];
  onAction?: (action: TripAction) => void;
  openConnections?: boolean;
  now?: number;
  onSchedule: () => void;
  cities: City[];
  trips: BusinessTrip[];
  selected?: BusinessTrip;
  selectedEventIds?: string[];
  mapIndices: Record<string, number>;
  plans?: ReadonlyMap<string, TripPlan>;
  onPreferences?: () => void;
  onHome: (city: string) => void;
  onTrip: (id: string | null) => void;
  onBack: () => void;
  onEvent: (id: string) => void;
  onDay?:(date:string)=>void;
  onOverview: () => void;
  onBoundary: (id: string, value: "join" | "split") => void;
}

const dates = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric", day: "numeric",
});
const dateLabel = (date: string) => dates.format(new Date(date + "T12:00:00"));
const rangeLabel = (trip: { days: { date: string }[] }) => {
  const first = trip.days[0].date;
  const last = trip.days.at(-1)!.date;
  return first === last ? dateLabel(first) : `${dateLabel(first)}–${dateLabel(last)}`;
};
const timeLabel = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", timeZone:"Asia/Shanghai",hour12: false });

const weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "short", timeZone: "Asia/Shanghai" });
const hasOrder = (part: {orders: TripBooking[]}) => part.orders.some(order => !order.refunded && (!order.state || order.state === "confirmed"));

const startAt = (start: string) => Date.parse(start.length === 10 ? start + "T00:00:00+08:00" : start);
function TripPreview({trip, orders}: {trip: BusinessTrip; orders: TripBooking[]}) {
  const points = [
    ...orders.map(order => ({
      id: "ticket-" + order.id, start: order.start,
      label: order.kind === "stay" ? order.to.name :
        [order.number, [order.from?.name, order.to.name].filter(Boolean).join(" → ")].filter(Boolean).join(" · "),
      icon: order.kind, note: order.kind !== "stay" && order.end && Number.isFinite(Date.parse(order.end)) ? timeLabel.format(new Date(order.end)) + " 抵达" : undefined,
    })),
    ...trip.days.flatMap(day => day.events.map(event => ({
      id: "event-" + event.id, start: event.start, label: event.title, icon: /餐|饭/.test(event.title) ? "meal" as const : "event" as const, note:event.place?.name !== event.title ? event.place?.name : undefined,
    }))),
  ].sort((a,b) => startAt(a.start) - startAt(b.start));
  const preview=points.length>10 && trip.days.length>2?[...points.slice(0,6),...points.slice(-3)]:points;
  const dates=[...new Set(preview.map(p=>localDateKey(p.start)))];
  return <span className={styles.itinerary}>
    {dates.map(day=><span key={day} className={styles.sequence}>
      <time dateTime={day} className={styles.day}>{dateLabel(day)} <span>{weekday.format(new Date(day+"T12:00:00+08:00"))}</span></time>
      {preview.filter(p=>localDateKey(p.start)===day).map(({id,start,label,icon,note})=>
        <span className={styles.point} key={id} data-kind={icon}>
          <JourneyIcon name={icon} size={17} />
          <time dateTime={start}>{start.length===10?"住宿":timeLabel.format(new Date(start))}</time>
          <span>{label}{note && <small>{note}</small>}</span>
        </span>)}
    </span>)}
    {points.length>preview.length && <span className={styles.more}>另有 {points.length-preview.length} 条，查看完整行程</span>}
  </span>;
}

function readiness(plan: TripPlan) {
  return [
    {label:"去程",ready:!!plan.legs[0] && hasOrder(plan.legs[0])},
    ...(plan.nights.length ? [{label:"住宿",ready:plan.nights.every(hasOrder)}] : []),
    {label:"返程",ready:plan.legs.length>1 && hasOrder(plan.legs[plan.legs.length-1])},
  ];
}

export function BusinessTripsPanel({ grip, looseOrders=[], candidates, onAssign, unified = false, home, cities, trips, selected, selectedEventIds, mapIndices, onHome, plans, onPreferences, onTrip, onBack, onEvent, onDay, onOverview, onBoundary, connections, commute, commuteKey, onSchedule, timeline, actions = [], onAction, openConnections, now = Date.now() }: Props) {
  const panel = usePanelFocus(true);
  const details = useRef<HTMLDetailsElement>(null);
  const showConnections = (segmentId?: string) => {
    const section=Array.from(panel.current?.querySelectorAll<HTMLElement>("[data-trip-segment]") ?? [])
      .find(item=>item.dataset.tripSegment === segmentId);
    if (details.current && (!section || details.current.contains(section))) details.current.open = true;
    const target = section?.querySelector<HTMLElement>("button, summary") ?? details.current?.querySelector("summary");
    target?.focus();
  };
  const tickets = bookingHistory(timeline ?? []);
  const rowsByDay = new Map<string, Trip["timeline"]>();
  if (selected) for (const row of timeline ?? selected.days.flatMap(day => day.events.map(event => ({kind:"event" as const,event})))) {
    const start = row.kind === "event" ? row.event.start : row.booking.start;
    const date = start.length === 10 ? start : localDateKey(start);
    const rows=rowsByDay.get(date) ?? [];
    rows.push(row);
    rowsByDay.set(date,rows);
  }
  const urgent = actions.find(action => action.severity === "high");
  const eventActions = new Map<string, TripAction[]>();
  const generalActions: TripAction[] = [];
  const timelineIds = new Set([...rowsByDay.values()].flat().flatMap(row => row.kind === "event" ? [row.event.id] : []));
  for (const action of actions) {
    if (action === urgent) continue;
    const id = action.eventIds.find(value => timelineIds.has(value));
    if (id) eventActions.set(id,[...(eventActions.get(id) ?? []),action]);
    else generalActions.push(action);
  }
  const handleRisk = (action:TripAction) => {
    if(action.bookingId && revealBooking(panel.current,action.bookingId))return;
    if (onAction) { onAction(action); return; }
    const id = action.eventIds.find(value => timelineIds.has(value));
    if (id && action.nextStep.kind === "review-calendar") {
      onEvent(id);
      const row = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>("[data-trip-event]") ?? []).find(button=>button.dataset.tripEvent === id);
      row?.focus();
    } else if (action.nextStep.kind === "confirm-place") onSchedule();
    else showConnections(action.segmentId);
  };
  const renderTimeline = (commuteRows?: ReadonlyMap<string, ReactNode>) => {
    if (!selected) return null;
    return [...rowsByDay].sort(([a],[b])=>a.localeCompare(b)).map(([date,rows]) => {
      if (!rows.some(row => row.kind === "event" || !tickets.hidden.has(row.booking.id))) return null;
      const index=selected.days.findIndex(day=>day.date === date);
      return <section className="business-trip-day" aria-label={dateLabel(date)} key={date}>
        <header>
          <h2>{dateLabel(date)} <span>{weekday.format(new Date(date + "T12:00:00+08:00"))}</span></h2>
          {onDay && <button type="button" className="text-action" onClick={()=>onDay(date)}>当天地图</button>}
          {index > 0 && <button type="button" className="text-action" onClick={() => onBoundary(selected.days[index].events[0].id, "split")}>从这天拆开</button>}
        </header>
        <ol className="wayline-timeline trip-timeline">{rows.map(row => {
          if (row.kind === "booking") {
            return tickets.hidden.has(row.booking.id) ? null : <Fragment key={`booking:${row.booking.id}`}><TripBookingRow order={row.booking} now={now}/><TicketHistory orders={tickets.history.get(row.booking.id)} now={now}/></Fragment>;
          }
          const event=row.event;
          const leg = commuteRows?.get(event.id);
          return <Fragment key={`event:${event.id}`}><TimelineRow className="is-stop" title={event.title}
            time={<time dateTime={event.start}>{timeLabel.format(new Date(event.start))}</time>}
            detail={!event.place ? <small>地点待确认</small> : event.place.name !== event.title ? <small>{event.place.name}</small> : undefined}
            marker={mapIndices[event.id] != null && <span className="business-trip-index" aria-label={`地图点位 ${mapIndices[event.id]}`}>{mapIndices[event.id]}</span>}
            selection={event.place ? { id:event.id, scope:"trip", selected:selectedEventIds?.includes(event.id) ?? false, action:() => onEvent(event.id) } : undefined}>
            {eventActions.get(event.id)?.map(action =>
              <button key={action.id} className="trip-inline-risk text-action" type="button" onClick={() => handleRisk(action)}>
                {action.title} · {action.nextStep.label}
              </button>)}
          </TimelineRow>{leg && <li className="timeline-item is-leg">
            <span className="tl-time" aria-hidden="true" />
            <span className="tl-rail" aria-hidden="true" />
            <div className="tl-body">{leg}</div>
          </li>}</Fragment>;
        })}</ol>
      </section>;
    });
  };
  const plan = selected && plans?.get(selected.id);
  const preparation = plan ? readiness(plan) : [];
  return (
    <section className={`workspace-panel business-trips-panel ${styles.story}`} ref={panel} aria-label="行程">
      {grip}
      <div className="trip-panel-scroll">
      <SurfaceHeading title={selected ? selected.cities.join(" → ") : "行程"}
        back={selected || !unified ? { label:selected ? "返回行程" : "返回今天", action:selected ? () => onTrip(null) : onBack } : undefined}>
        {selected ? <Control onClick={onOverview}>全程地图</Control>
          : !unified && <Control onClick={onSchedule}>日程</Control>}
      </SurfaceHeading>
      {selected && <p className="trip-range">
        <strong>{rangeLabel(selected)}</strong> · {selected.days.reduce((total, day) => total + day.events.length, 0)} 项安排
      </p>}
      {selected && plan && <div className="trip-readiness" aria-label="出行准备">
        {preparation.map(({label,ready}) => <span key={label} data-ready={Boolean(ready)}>{ready ? <CircleCheck size={14} aria-hidden="true" /> : <CircleDashed size={14} aria-hidden="true" />}{label}{ready ? <span className="sr-only">已记录</span> : "待核对"}</span>)}
      </div>}
      {selected ? <>
        {(urgent || generalActions.length > 0) && <details className="trip-first-risk">
          <summary>{(urgent ?? generalActions[0]).title}</summary>
          <p>{(urgent ?? generalActions[0]).problem}</p>
          <button type="button" className="text-action" onClick={() => handleRisk(urgent ?? generalActions[0])}>{(urgent ?? generalActions[0]).nextStep.label}</button>
        </details>}
        {commute ? <BusinessTripCommute key={commuteKey} {...commute} renderRows={renderTimeline} /> : renderTimeline()}
        {generalActions.length > (urgent ? 0 : 1) && <details className="trip-connections"><summary>其他待核对事项（{generalActions.length-(urgent ? 0 : 1)}）</summary><TripActions actions={generalActions.slice(urgent ? 0 : 1)} onAction={handleRisk}/></details>}
        {connections && <details className="trip-connections" ref={details} open={openConnections || undefined}><summary>查看接驳与订单详情</summary>{connections}</details>}
        {trips.indexOf(selected) > 0 && <button type="button" className="text-action" onClick={() => onBoundary(selected.id, "join")}>与上一趟合并</button>}
      </> : <>
        {!home && onPreferences && <div className="v2-collection-intro"><p>设置常驻城市后，外地日程会自动整理为行程。</p><button type="button" className="text-action" onClick={onPreferences}>设置常驻城市</button></div>}
        {!onPreferences && <CityPicker
          activeCity={home}
          cities={cities}
          onChange={city => onHome(city.name)}
          onClearHome={() => onHome("")}
        />}
        {home && !trips.length && <p className="field-help">暂无有明确地点的外地日程。</p>}
        {unified && trips.length > 0 && <p className="collection-summary">{trips.length} 趟出行{home && <> <span>·</span> 常驻 {home}</>}</p>}
        <ul className="business-trip-list">{trips.map(trip => {
          const plan = plans?.get(trip.id);
          const orders = [...new Map([...(plan?.legs ?? []), ...(plan?.nights ?? [])]
            .flatMap(part => part.orders)
            .filter(order => !order.refunded && order.state !== "cancelled" && order.state !== "changed" && order.state !== "review")
            .map(order => [order.id, order])).values()];
          const transport = orders.filter(order => order.kind !== "stay").length;
          const stays = orders.length - transport;
          const pending = (plan?.legs ?? []).some(leg => !hasOrder(leg)) ||
            (plan?.nights ?? []).some(night => !hasOrder(night));
          return <li key={trip.id}>
            <button type="button" className={`business-trip-row ${styles.row}`} onClick={() => onTrip(trip.id)}>
              <span className={styles.cover}>
                <span className={styles.art}><DestinationArt cities={trip.cities}/></span>
                <span className="v2-trip-destination"><strong>{trip.cities.join(" → ")}</strong><small>{rangeLabel(trip)} · {trip.days.reduce((total,day) => total + day.events.length,0)} 项安排</small></span>
                <span className={styles.open}>查看行程 <ChevronRight size={15} aria-hidden="true" /></span>
              </span>
              {unified && plan ? <span className="trip-readiness" aria-label="出行准备">
                {readiness(plan).map(({label,ready})=><span key={label} data-ready={ready}>
                  {ready?<CircleCheck size={15} aria-hidden="true"/>:<CircleDashed size={15} aria-hidden="true"/>}
                  {label}{ready?<span className="sr-only">已记录</span>:"待核对"}</span>)}
              </span> : plans && <span className="v2-trip-coverage">
                <small>{transport ? `交通 ${transport} 条` : "暂无交通记录"}</small>
                {((plan?.nights.length ?? 0) > 0 || stays > 0) && <small>{stays ? `住宿 ${stays} 条` : "暂无住宿记录"}</small>}
              </span>}
              {pending && (!unified || plan?.legs.slice(1,-1).some(leg=>!hasOrder(leg))) && <span className="v2-trip-status">{plan?.legs[0] && !hasOrder(plan.legs[0]) ? "去程待核对" : plan?.nights.some(night=>!hasOrder(night)) ? "住宿待核对" : "交通衔接待核对"}</span>}
              {unified && <TripPreview trip={trip} orders={orders} />}
            </button>
          </li>;
        })}</ul>
        {!!looseOrders.length && <section aria-label="未关联行程的订单"><h2>未关联行程的订单</h2>
          {looseOrders.map(order => <div key={order.id}>
            <time dateTime={order.start}>{localDateKey(order.start)}</time>
            <ol className="wayline-timeline"><TripBookingRow order={order} now={now} /></ol>
            <BookingTripChoice orderId={order.id} trips={trips} candidates={candidates} onAssign={onAssign} />
          </div>)}</section>}
      </>}
      </div>
    </section>
  );
}
