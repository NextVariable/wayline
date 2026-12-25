import styles from "./TripStory.module.css";
import { TimelineRow } from "../experience/TimelineRow";
import { Control, SurfaceHeading, ViewMessage } from "../experience/Controls";
import { DestinationArt } from "./DestinationArt";
import { ChevronRight, Search } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { usePanelFocus } from "../lib/usePanelFocus";
import type { Trip } from "../lib/tripDomain";
import type { BusinessTrip } from "../lib/businessTrips";
import { localDateKey } from "../lib/todayMap";
import { bookingHistory, BookingTripChoice, TicketHistory, TripBookingRow } from "./TripBookingRow";

import type { TripBooking } from "../lib/businessOrders";

interface Props {
  candidates?: Map<string,string[]>;
  onAssign?: (orderId:string,tripId:string)=>void;
  looseOrders?: TripBooking[];
  unified?: boolean;
  trips: BusinessTrip[];
  filters?:{city:string; month:string};
  onFilter?:(filter:{city:string;month:string})=>void;
  mapOpen?:boolean;
  selected?: BusinessTrip;
  selectedEventIds?: string[];
  mapIndices: Record<string, number>;
  timeline?: Trip["timeline"];
  now?: number;
  onTrip: (id: string | null) => void;
  onBack: () => void;
  onEvent: (id: string) => void;
  onOverview: () => void;
  onSchedule: () => void;
}

const dates = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" });
const months = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long" });
const timeLabel = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", timeZone:"Asia/Shanghai",hour12: false });
const dateLabel = (date: string) => dates.format(new Date(date + "T12:00:00"));
const rangeLabel = (trip: BusinessTrip) => {
  const first = trip.days[0].date;
  const last = trip.days.at(-1)!.date;
  return first === last ? dateLabel(first) : `${dateLabel(first)}–${dateLabel(last)}`;
};
const dayOf = (start: string) => start.length === 10 ? start : localDateKey(start);

/** 有限深度的历史工作台：只回看已经过去的计划安排，不表示实际到访。 */
export function HistoryPanel({ unified = false, trips, looseOrders = [], candidates, onAssign, selected, mapOpen, filters, onFilter, selectedEventIds, mapIndices, timeline, now = Date.now(), onTrip, onBack, onEvent, onOverview, onSchedule }: Props) {
  const panel = usePanelFocus(true);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const [localCity, setCityFilter] = useState("all");
  const [localMonth, setMonthFilter] = useState("all");
  const cityFilter = filters?.city ?? localCity, monthFilter = filters?.month ?? localMonth;
  const cities = useMemo(() => [...new Set([...trips.flatMap(trip => trip.cities), ...looseOrders.flatMap(order => [order.from?.city, order.to.city].filter((city): city is string => !!city))])].sort(), [trips, looseOrders]);
  const monthsList = useMemo(() => [...new Set([...trips.flatMap(trip => trip.days.map(day => day.date.slice(0, 7))), ...looseOrders.map(order => dayOf(order.start).slice(0, 7))])].sort((a, b) => b.localeCompare(a)), [trips, looseOrders]);
  const visible = useMemo(() => trips.filter(trip => (cityFilter === "all" || trip.cities.includes(cityFilter)) &&
    (monthFilter === "all" || trip.days.some(day => day.date.startsWith(monthFilter))) &&
    (!term || trip.cities.some(city => city.toLowerCase().includes(term)) ||
      trip.days.some(day => day.events.some(event =>
        [event.title, event.place?.name].some(text => text?.toLowerCase().includes(term)))))),
    [trips, cityFilter, monthFilter, term]);
  const visibleOrders = looseOrders.filter(order =>
    (monthFilter === "all" || dayOf(order.start).startsWith(monthFilter)) &&
    (cityFilter === "all" || order.from?.city === cityFilter || order.to.city === cityFilter) &&
    (!term || [order.number, order.from?.name, order.to.name, order.from?.city, order.to.city]
      .some(text => text?.toLowerCase().includes(term))));
  const tickets = bookingHistory(timeline ?? []);
  const rowsByDay = new Map<string, Trip["timeline"]>();
  if (selected) for (const row of timeline ?? selected.days.flatMap(day => day.events.map(event => ({ kind: "event" as const, event })))) {
    const date = dayOf(row.kind === "event" ? row.event.start : row.booking.start);
    const rows = rowsByDay.get(date) ?? [];
    rows.push(row);
    rowsByDay.set(date, rows);
  }
  const visibleDays = [...rowsByDay].filter(([,rows]) => rows.some(row => row.kind !== "booking" || !tickets.hidden.has(row.booking.id)));
  const historyRows = visibleDays.flatMap(([, rows]) => rows.filter(row => row.kind !== "booking" || !tickets.hidden.has(row.booking.id)));
  return (
    <section className={`workspace-panel business-trips-panel history-panel ${styles.story}`} ref={panel} aria-label="历史">
      <SurfaceHeading title={selected ? selected.cities.join(" → ") : "历史"}
        back={selected || !unified ? {label:selected ? "返回历史" : "返回今天", action:selected ? () => onTrip(null) : onBack} : undefined}>
        {selected ? <Control onClick={onOverview}>{mapOpen ? "收起地图" : "全程地图"}</Control>
          : !unified && <Control onClick={onSchedule}>日程</Control>}
      </SurfaceHeading>
      {!selected && trips.length > 0 && <div className={styles.totals} aria-live="polite">
        <span><b>{visible.length}</b> 趟计划</span>
        <span><b>{new Set(visible.flatMap(trip => trip.cities)).size}</b> 座城市</span>
        <span><b>{visible.reduce((sum, trip) => sum + trip.days.reduce((n, day) => n + day.events.length, 0), 0)}</b> 项安排</span>
      </div>}
      <p className="history-note">
        {selected ? `${rangeLabel(selected)} · 计划行程，未记录实际到访`  : "历史仅保存计划与订单，不代表实际到访。"}
      </p>
      {selected && <p className="collection-summary">{visibleDays.length} 天 <span>·</span> {historyRows.filter(row => row.kind === "event").length} 项安排 <span>·</span> {historyRows.filter(row => row.kind === "booking").length} 条订单</p>}
      {selected ? (
        <>
          {visibleDays.sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => (
            <section className="business-trip-day" aria-label={dateLabel(date)} key={date}>
              <header><h2>{dateLabel(date)}</h2></header>
              <ol className="wayline-timeline trip-timeline">
                {rows.map(row => {
                  if (row.kind === "booking") return tickets.hidden.has(row.booking.id) ? null : <Fragment key={`booking:${row.booking.id}`}><TripBookingRow order={row.booking} now={now}/><TicketHistory orders={tickets.history.get(row.booking.id)} now={now}/></Fragment>;
                  const event = row.event;
                  return (
                    <TimelineRow key={`event:${event.id}`} className="is-stop" title={event.title}
                      time={<time dateTime={event.start}>{timeLabel.format(new Date(event.start))}</time>}
                      detail={<>{!event.place ? <small>地点待确认</small> : event.place.name !== event.title && <small>{event.place.name}</small>}
                        {!event.allDay && Date.parse(event.end) > Date.parse(event.start) && <small>
                          至 {dayOf(event.start) !== dayOf(event.end) ? dateLabel(dayOf(event.end)) + " " : ""}{timeLabel.format(new Date(event.end))}
                        </small>}
                        {event.google?.deletedAt && <small className="trip-order-state" data-state="cancelled">来源已删除 · 仅保留历史</small>}</>}
                      marker={mapIndices[event.id] != null && <span className="business-trip-index" aria-label={`地图点位 ${mapIndices[event.id]}`}>{mapIndices[event.id]}</span>}
                      selection={event.place ? { id:event.id, scope:"trip", selected:selectedEventIds?.includes(event.id) ?? false, action:() => onEvent(event.id) } : undefined} />

                  );
                })}
              </ol>
            </section>
          ))}
        </>
      ) : (
        <>
          {(!!trips.length || !!looseOrders.length) && <div className="history-filters" role="group" aria-label="历史筛选">
            <label className={styles.lookup}>
              <Search size={16} aria-hidden="true"/>
              <input type="search" value={query} onChange={event => setQuery(event.target.value)}
                aria-label="查找历史计划" placeholder="搜索城市、地点或安排" />
            </label>
            <label>城市<select value={cityFilter} onChange={event => onFilter ? onFilter({city:event.target.value,month:monthFilter}) : setCityFilter(event.target.value)}>
              <option value="all">全部城市</option>
              {cities.map(city => <option key={city} value={city}>{city}</option>)}
            </select></label>
            <label>月份<select value={monthFilter} onChange={event => onFilter ? onFilter({city:cityFilter,month:event.target.value}) : setMonthFilter(event.target.value)}>
              <option value="all">全部月份</option>
              {monthsList.map(month => <option key={month} value={month}>{month.replace("-", " 年 ")} 月</option>)}
            </select></label>
            {(cityFilter !== "all" || monthFilter !== "all" || term) && (
              <Control onClick={() => {
                setQuery("");
                if (onFilter) onFilter({city:"all",month:"all"});
                else {setCityFilter("all"); setMonthFilter("all");}
              }}>清除筛选</Control>
            )}
          </div>}
          {!trips.length && !looseOrders.length && <ViewMessage>出行结束后，可以在这里回看安排和订单。</ViewMessage>}
          {(!!trips.length || !!looseOrders.length) && !visible.length && !visibleOrders.length && <ViewMessage>当前筛选范围内没有行程或订单。</ViewMessage>}
          <ul className="business-trip-list">{groupByMonth(visible,monthFilter).map(([month, group]) => (
            <li key={month} className="history-month">
              <h2 className="archive-month">{months.format(new Date(month + "-01T12:00:00"))}<small>{group.length} 趟计划</small></h2>
              <ul>{group.map(trip => (
                <li key={trip.id}>
                  <button type="button" className={`business-trip-row ${styles.row} ${styles.archived}`} onClick={() => onTrip(trip.id)}>
                    <span className={styles.archiveCity}>
                      <span className={styles.art}><DestinationArt cities={trip.cities}/></span>
                      <strong>{trip.cities.join(" → ")}</strong>
                      <small>{rangeLabel(trip)} · {trip.days.reduce((total, day) => total + day.events.length, 0)} 项安排</small>
                    </span>
                    <span className={styles.highlights}>{trip.days.filter(day=>day.events.length).map(day=>
                      <span key={day.date}><time dateTime={day.date}>{dateLabel(day.date)}</time><span>{day.events.map(event=><span key={event.id} className="archive-event">{!event.allDay && <time>{timeLabel.format(new Date(event.start))}</time>}{event.title}{event.place?.name && event.place.name!==event.title && <small>{event.place.name}</small>}</span>)}</span></span>)}</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}</ul>
            </li>
          ))}</ul>
          {!!visibleOrders.length && <section aria-label="未关联行程的订单">
            <h2>未关联行程的订单</h2>
            {visibleOrders.map(order => <div key={order.id}>
              <time dateTime={order.start}>{dayOf(order.start)}</time>
              <ol className="wayline-timeline trip-timeline"><TripBookingRow order={order} now={now} /></ol>
              <BookingTripChoice orderId={order.id} trips={trips} candidates={candidates} onAssign={onAssign} />
            </div>)}
          </section>}
        </>
      )}
    </section>
  );
}

function groupByMonth(trips: BusinessTrip[], selectedMonth:string): [string, BusinessTrip[]][] {
  const groups = new Map<string, BusinessTrip[]>();
  for (const trip of trips) {
    const month = selectedMonth === "all" ? trip.days[0].date.slice(0, 7) : selectedMonth;
    groups.set(month, [...(groups.get(month) ?? []), trip]);
  }
  return [...groups].sort(([a], [b]) => b.localeCompare(a));
}
