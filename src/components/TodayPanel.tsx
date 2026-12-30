import { connectionOutcome } from "../experience/connection";
import { ChevronDown, ChevronRight, ClockAlert, Navigation } from "lucide-react";
import { TimelineRow } from "../experience/TimelineRow";
import { outsideMainlandStop } from "../lib/todayMap";
import { Fragment, type ReactNode } from "react";
import type { TravelRisk } from "../lib/tripDomain";
import type { TripAction } from "../lib/actionItems";
import { destinationNavigation, routeMapLink } from "../lib/navigationLinks";
import { modeName, type TodayLegPair, type TodayStop, type TravelMode } from "../lib/todayMap";
import { readDemoMode } from "../lib/demoScope";
import { isDemoCongestionLeg } from "../lib/demoWorkspace";
import { pairDeparture, type LegResult } from "../lib/useTodayLegs";
import { comparisonOption, departureReminder, legClock, sourceLabel, type LegAssessment } from "../lib/smartRoutes";
import type { RoadAccessMode } from "../lib/smartRoutes";
import { RouteLeg } from "./RouteLeg";

export const todayModes: TravelMode[] = ["walking", "transit", "driving", "selfDrive"];

export interface TodaySegment {
  pair: TodayLegPair;
  mode: TravelMode;
  result?: LegResult;
  plan: LegAssessment;
  risk?:TravelRisk;
  /** 用户展开比较时，同一路段其他交通方式的结果。 */
  options?: Partial<Record<TravelMode, LegResult>>;
  /** 用户为这一段单独设置的缓冲分钟数。 */
  bufferOverride?: number;
  accessOverride?: number;
  accessOverrides?: Partial<Record<RoadAccessMode,number>>;
}

interface Props {
  returnAction?: React.ReactNode;
  otherEvents?: {id:string;start:string;row:ReactNode}[];
  featuredId?: string;
  heading: string;
  stops: TodayStop[];
  rides?: ReadonlyMap<string,{label:string;confirmed:boolean}>;
  segments: TodaySegment[];
  loading: boolean;
  focused: string | null;
  onSelectStop: (stop: TodayStop) => void;
  onAlternative?:(pair:TodayLegPair,mode:TravelMode,index:number)=>void;
  onChooseMode: (pair: TodayLegPair, mode: TravelMode) => void;
  onFocus: (id: string) => void;
  onRetry: (pair: TodayLegPair) => void;
  onOpenSchedule?: () => void;
  onNavigate?: (legId: string | null, eventId: string, leavesTab: boolean) => void;
  onCompare?: (id: string | null) => void;
  onAccessChange?: (mode:RoadAccessMode, minutes:number | undefined) => void;
  onBufferChange?: (pair: TodayLegPair, minutes: number | undefined) => void;
  now?: number;
  syncWarning?: boolean;
  conflicts?: TravelRisk[];
  actions?: TripAction[];
  onAction?: (action: TripAction) => void;
  /** Opens Copilot with this reminder as context; only passed when the model is configured. */
  onExplainAction?: (action: TripAction) => void;
  nextStopId?: string;
  selectedStopId?: string;
}

const clock = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", timeZone:"Asia/Shanghai",hour12: false });

// Wait for the expanded row before measuring. Its position changes when earlier stops open.
export function revealConnection(root: Element | null, id: string) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const row = Array.from(root?.querySelectorAll<HTMLElement>("[data-connection]") ?? [])
      .find(item => item.dataset.connection === id);
    if (!row?.isConnected) return;
    const button = row.querySelector<HTMLButtonElement>(".leg-summary") ??
      row.closest(".today-timeline")?.querySelector<HTMLButtonElement>(".featured-commute");
    button?.focus({preventScroll:true});
    const list = row.closest<HTMLElement>(".sidebar-scroll");
    const target = row.id === "today-next-commute" ? button : row;
    if (list && target) list.scrollBy({
      top:target.getBoundingClientRect().top-list.getBoundingClientRect().top-8,
      behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }));
}

export function TodayPanel({ returnAction, rides, otherEvents = [], featuredId, heading, stops, segments, loading, focused, onSelectStop, onChooseMode, onAlternative, onFocus, onRetry, onOpenSchedule, onNavigate, onCompare, onBufferChange, onAccessChange, now = Date.now(), syncWarning, conflicts = [], actions = [], onAction, onExplainAction, nextStopId, selectedStopId }: Props) {
  if (!stops.length && !conflicts.length && !otherEvents.length) return null;
  const fromEvent = new Map(segments.map(segment => [segment.pair.from.event.id, segment]));
  const ordered = [...stops.map(stop => ({id:stop.event.id,start:stop.event.start,stop})), ...otherEvents]
    .sort((a,b) => Date.parse(a.start)-Date.parse(b.start));
  const featuredInbound = featuredId && featuredId === nextStopId
    ? segments.find(item => item.pair.to.event.id === featuredId)
    : undefined;
  const featuredRouteOpen = Boolean(featuredInbound && focused === featuredInbound.pair.id);
  const featuredIndex = ordered.findIndex(entry => entry.id === featuredId);
  const previous = featuredIndex > 0 ? ordered.slice(0, featuredIndex) : [];
  const upcoming = previous.length ? ordered.slice(featuredIndex) : ordered;
  const attention = !syncWarning && !loading && featuredId && !focused
    ? upcoming.map(entry => fromEvent.get(entry.id)).find(leg =>
      leg?.result && !leg.pair.sameSpot && Date.parse(leg.pair.to.event.start) > now &&
      (leg.plan.status === "reference" || leg.plan.status === "insufficient") &&
      leg.plan.remainingMinutes != null && leg.plan.remainingMinutes < 0)
    : undefined;
  const rows = (entries: typeof ordered) => entries.map((entry,index) => {
    if (!("stop" in entry)) return entry.row;
    const stop = entry.stop;
    const { event, place } = stop;
    const prior=entries[index-1];
    const continuation=prior && "stop" in prior && fromEvent.get(prior.id)?.pair.sameSpot && fromEvent.get(prior.id)?.pair.to.event.id===event.id;
    const featured = event.id === featuredId;
    const next = event.id === nextStopId;
    const inbound = next
      ? featured ? featuredInbound : segments.find(item => item.pair.to.event.id === event.id)
      : undefined;
    const plan = featured ? inbound?.plan : undefined;
    const ride = rides?.get(event.id);
    const outgoing = fromEvent.get(event.id);
    const segment = outgoing && outgoing !== featuredInbound ? outgoing : undefined;
    const nav = next && !readDemoMode() ? destinationNavigation(place) : null;
    return (
      <Fragment key={event.id}>
        <TimelineRow className={`is-stop${next ? " is-next" : ""}${featured ? " is-featured-stop" : ""}`}
          title={event.title} featured={next} state={featured ? "lead" : continuation ? "continued" : Date.parse(event.end)<=now ? "past" : "later"}
          badge={next ? Date.parse(event.start) <= now ? "进行中" : "下一站" : undefined}
          time={<><time dateTime={event.start}>{clock.format(new Date(event.start))}</time>
            {!featured && (event.local?.endPending
              ? <span className="today-end-pending">结束待确认</span>
              : <time dateTime={event.end}>{clock.format(new Date(event.end))}</time>)}</>}
          detail={<>{continuation && <small>同一地点</small>}{!continuation && place.name !== event.title && <small>{place.name}</small>}
            {outsideMainlandStop(event) && <small>通勤仅支持中国大陆</small>}</>}
          selection={{ id:event.id, scope:"today", selected:selectedStopId === event.id, action:() => onSelectStop(stop) }}>
          {nav && <a className="next-stop-navigation" aria-label={`导航至${place.name}`} href={nav.href}
            target={nav.target} rel="noopener noreferrer" onClick={() => onNavigate?.(inbound?.pair.id ?? null, event.id, nav.target !== "_blank")}><Navigation size={15} aria-hidden="true" />导航</a>}
          {plan && inbound && <button type="button" className="featured-commute text-action"
            aria-expanded={featuredRouteOpen}
            aria-controls={featuredRouteOpen ? "today-next-commute" : undefined}
            onClick={() => {
              onFocus(inbound.pair.id);
              onCompare?.(featuredRouteOpen ? null : inbound.pair.id);
            }}>

            <span className="commute-head">
              {!plan.latestDeparture && <span className="commute-origin">从{inbound.pair.from.place.name}出发</span>}
              {plan.latestDeparture && plan.doorToDoorMinutes !== null
                ? <span key={plan.latestDeparture} className="commute-depart"><time dateTime={plan.latestDeparture}>{legClock(plan.latestDeparture)}</time> 前出发</span>
                : null}
              <span className="commute-toggle">比较交通<ChevronDown aria-hidden="true" size={14} /></span>
            </span>
            {plan.latestDeparture && <small className="commute-origin">{inbound.pair.from.place.name} 出发</small>}
            {plan.bufferPending && plan.estimatedArrival && plan.doorToDoorMinutes!=null && <span className="arrival-estimate">
              <span>预计抵达 <time>{legClock(plan.estimatedArrival)}</time></span>
              <span>安排开始 <time>{legClock(event.start)}</time></span>
              <span className="arrival-margin">未计{plan.bufferParts[0]?.label??"接驳预留"}</span>
            </span>}
            <small key={plan.mode + plan.doorToDoorMinutes} className="commute-facts">
            {plan.latestDeparture && plan.doorToDoorMinutes !== null ? `${modeName(plan.mode)}约 ${plan.doorToDoorMinutes} 分钟${plan.reference ? "（参考）" : ""}`
              : plan.status === "overlap" ? "与上一项安排时间重叠"
              : plan.status === "stale" ? "路线已过期 · 查看路线"
              : plan.bufferPending ? `${modeName(plan.mode)}约 ${plan.doorToDoorMinutes ?? "—"} 分钟 · 预留时间待确认`
              : "暂无可用路线 · 查看详情"}
            {plan.estimatedArrival && !plan.bufferPending && <span> · 预计 {legClock(plan.estimatedArrival)} 抵达</span>}
            {plan.latestDeparture && plan.remainingMinutes !== null &&
              <span data-tight={plan.remainingMinutes < 0 || plan.status === "tight"}> · {connectionOutcome(plan.remainingMinutes,plan.bufferMinutes)}</span>}
            </small>
          </button>}
        </TimelineRow>
        {featured && attention && <li className="connection-alert">
          <button type="button" onClick={e => {
            const panel = e.currentTarget.closest(".today-panel");
            onFocus(attention.pair.id);
            onCompare?.(attention.pair.id);
            revealConnection(panel, attention.pair.id);
          }}>
            <ClockAlert size={17} aria-hidden="true" />
            <span>
              <strong>{legClock(attention.pair.to.event.start)}　{attention.pair.to.event.title}</strong>
              <small>{attention.plan.reference ? "按参考用时，" : ""}{connectionOutcome(attention.plan.remainingMinutes!, attention.plan.bufferMinutes)} · 比较交通</small>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </li>}
        {inbound && featuredRouteOpen && (
          <li data-connection={inbound.pair.id} id="today-next-commute" className="timeline-item is-leg">
            <span className="tl-time" aria-hidden="true" />
            <span className="tl-rail" aria-hidden="true" />
            <div className="tl-body">
              <TodayLeg segment={inbound} loading={loading} now={now} focused inline
                onAlternative={onAlternative} onChooseMode={onChooseMode} onFocus={onFocus} onRetry={onRetry} onNavigate={onNavigate}
                onCompare={onCompare} onBufferChange={onBufferChange} onAccessChange={onAccessChange} />
            </div>
          </li>
        )}
        {ride && <li className="timeline-item is-leg"><span/><span className="tl-rail" />
          <div className="tl-body"><strong className={ride.confirmed ? "scheduled-ride" : "scheduled-ride pending"}>{ride.label}</strong></div>
        </li>}
        {segment && (!segment.pair.sameSpot || segment.plan.status==="overlap" || segment.risk) && (
          <li className="timeline-item is-leg" data-connection={segment.pair.id}>
            <span className="tl-time" aria-hidden="true" />
            <span className="tl-rail" aria-hidden="true" />
            <div className="tl-body">
              {focused === segment.pair.id && returnAction}
              <TodayLeg segment={segment} loading={loading} now={now} focused={focused === segment.pair.id}
                onAlternative={onAlternative} onChooseMode={onChooseMode} onFocus={onFocus} onRetry={onRetry} onNavigate={onNavigate}
                onCompare={onCompare} onBufferChange={onBufferChange} onAccessChange={onAccessChange} />
            </div>
          </li>
        )}
      </Fragment>
    );
  });
  return (
    <section className="today-panel" aria-labelledby="today-map-heading">
      <div className="today-panel-heading">
        <div>
          <h2 id="today-map-heading">{heading}</h2>
        </div>
        {onOpenSchedule && <button type="button" className="text-action" onClick={onOpenSchedule}>查看日程</button>}
      </div>
      {syncWarning && <p className="field-help" role="status">日历待同步，暂不判断能否准时</p>}
      {previous.length > 0 && <details className="today-earlier" open={previous.some(entry => entry.id === selectedStopId || (fromEvent.get(entry.id) !== featuredInbound && fromEvent.get(entry.id)?.pair.id === focused)) || undefined}>
        <summary>较早安排 · {previous.length} 项</summary>
        <ol className="wayline-timeline today-timeline">{rows(previous)}</ol>
      </details>}
      <ol className="wayline-timeline today-timeline">{rows(upcoming)}</ol>
      {/* 有统一行动项时不再重复展示同一条冲突摘要，避免同一风险出现两次。 */}
      {conflicts.length > 0 && !actions.length && <p className="field-help" role="status">
        {conflicts.some(conflict => conflict.status === "uncertain") && "待确认 · "}
        {conflicts[0].title} · {conflicts[0].basis}{conflicts.length>1 && ` 等 ${conflicts.length} 项`}
      </p>}
      {onAction && actions.length > 0 && <div className="today-attention" data-severity={actions[0].severity}>
        <button type="button" onClick={() => onAction(actions[0])}>
          <span>{actions[0].title}</span>
          <small>{actions[0].nextStep.label}</small>
        </button>
        {actions.length > 1 && <span className="today-attention-count">{actions.length - 1} 项见行程</span>}
        {onExplainAction && <button type="button" className="text-action today-attention-explain" onClick={() => onExplainAction(actions[0])}>查看原因</button>}
      </div>}
    </section>
  );
}

function TodayLeg({ segment, loading, focused, inline, now, onChooseMode, onAlternative, onFocus, onRetry, onNavigate, onCompare, onBufferChange, onAccessChange }: {
  segment: TodaySegment;
  loading: boolean;
  focused: boolean;
  inline?: boolean;
  now: number;
  onAlternative: Props["onAlternative"];
  onChooseMode: Props["onChooseMode"];
  onFocus: Props["onFocus"];
  onRetry: Props["onRetry"];
  onNavigate: Props["onNavigate"];
  onCompare: Props["onCompare"];
  onBufferChange: Props["onBufferChange"];
  onAccessChange: Props["onAccessChange"];
}) {
  const { pair, mode, result, plan, risk, options = {}, bufferOverride } = segment;
  const navigation = !pair.sameSpot ? routeMapLink(pair.from.place, pair.to.place, mode) : null;
  const failed = !pair.sameSpot && !result && !loading;
  return (
    <RouteLeg previousEnd={pair.from.event.end} endpoints={pair.from.place.name+" → "+pair.to.place.name}
      onAlternative={onAlternative?index=>onAlternative(pair,mode,index):undefined}
      mode={mode}
      minutes={result?.minutes}
      plan={plan}
      sameSpot={pair.sameSpot}
      loading={loading && !result}
      failed={failed}
      focused={focused}
      inline={inline}
      risk={risk}
      bufferOverride={bufferOverride}
      accessOverride={segment.accessOverride}
      onAccessChange={onAccessChange}
      reminder={departureReminder(plan, pair, now)}
      source={result ? sourceLabel(result, mode) : undefined}
      observedAt={result?.observedAt}
      plannedAt={pairDeparture(pair)}
      route={result} destination={pair.to.event.title}
      options={todayModes.map(value => ({
        ...comparisonOption(pair, options[value] ?? (value === "selfDrive" ? options.driving : undefined), value, now),
        accessMinutes: value === "driving" || value === "selfDrive" ? segment.accessOverrides?.[value] : 0,
      }))}
      onChooseMode={nextMode => onChooseMode(pair, nextMode)}
      onRetry={() => onRetry(pair)}
      simulateTraffic={!result?.choice && readDemoMode() && mode === "driving" && isDemoCongestionLeg(pair)}
      onNavigate={() => onNavigate?.(pair.id, pair.to.event.id, navigation?.target !== "_blank")}
      onBufferChange={minutes => onBufferChange?.(pair, minutes)}
      navigation={navigation}
      onToggle={open => {
        if (open && !focused) onFocus(pair.id);
        if (!open && focused) onFocus(pair.id);
        onCompare?.(open ? pair.id : null);
      }}
      note={result?.source === "synthetic"
        ? <p className="leg-note">演示路线 · 仅供体验。</p>
        : null}
    />
  );
}
