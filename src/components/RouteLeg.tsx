import { arrivalAt, compareArrival, connectionOutcome, departureReading, pathDescription } from "../experience/connection";
import {loadReference} from "../lib/exampleRoutes";
import "./RouteDecision.css";
import { ChevronRight, ChevronDown, CarFront, Footprints, TrainFront, CarTaxiFront, Navigation } from "lucide-react";
import { Control } from "../experience/Controls";
import { readDemoMode } from "../lib/demoScope";
import { useEffect, useLayoutEffect, useMemo, useState, useRef, type ReactNode } from "react";
import type { RouteEvidence, TravelRisk } from "../lib/tripDomain";
import { localDateKey, modeName, type TravelMode } from "../lib/todayMap";
import { legClock, trafficChange, ROAD_ACCESS_DEFAULTS, roadAccessLabel, roadAccessMode, type RoadAccessMode, type LegAssessment } from "../lib/smartRoutes";

export interface RouteLegOption { indicative?:boolean; mode: TravelMode; minutes?: number | null; accessMinutes?: number }

export interface RouteLegProps {
  previousEnd?: string;
  endpoints?: string;
  mode: TravelMode;
  minutes?: number | null;
  plan?: LegAssessment;
  sameSpot?: boolean;
  loading?: boolean;
  failed?: boolean;
  focused?: boolean;
  inline?: boolean;
  risk?: TravelRisk;
  options?: RouteLegOption[];
  bufferOverride?: number;
  accessOverride?: number;
  onAccessChange?: (mode:RoadAccessMode, minutes:number | undefined) => void;
  onAlternative?:(index:number)=>void;
  reminder?: string;
  source?: string;
  observedAt?: number;
  plannedAt?: string;
  route?: RouteEvidence;
  destination?: string;
  onChooseMode?: (mode: TravelMode) => void;
  onRetry?: () => void;
  simulateTraffic?: boolean;
  onToggle?: (open: boolean) => void;
  onBufferChange?: (minutes: number | undefined) => void;
  navigation?: { href: string; label: string; target?: string } | null;
  onNavigate?: () => void;
  /** 例如合成路线、订单来源等这一段特有的补充说明。 */
  note?: ReactNode;
}

type Status = LegAssessment["status"];

const clock = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Shanghai", month: "numeric", day: "numeric" });

function riskLabel(status: Status, plan: LegAssessment): { text: string; tone?: "danger" | "warn" | "reference" } {
  switch (status) {
    case "insufficient": return plan.shortBy > plan.bufferMinutes
      ? {text: "预计迟到 " + (plan.shortBy-plan.bufferMinutes) + " 分钟",tone:"danger"}
      : {text:"缓冲不足 " + plan.shortBy + " 分钟",tone:"warn"};
    case "overlap": return { text: `日程重叠 ${plan.shortBy} 分钟`, tone: "danger" };
    case "tight": return { text: "时间紧张", tone: "warn" };
    case "stale": return { text: "路线已过期", tone: "warn" };
    case "pending": return { text: "待确认", tone: "warn" };
    case "reference": return { text: plan.shortBy > 0 ? "参考 · "+connectionOutcome(-plan.shortBy,plan.bufferMinutes) : "参考", tone: "reference" };
    default: return { text: "" };
  }
}

/**
 * Today 与 Trips 共用的路段展示：默认只给交通方式、耗时与必要风险，
 * 缓冲、余量、来源与时效都在展开后出现。
 */
export function RouteLeg({
  previousEnd, onAlternative, endpoints, mode, minutes, plan, sameSpot, loading, failed, focused, inline = false, risk, options,
  bufferOverride, accessOverride, onAccessChange, reminder, source, observedAt, plannedAt, route, destination, onChooseMode, onRetry, simulateTraffic, onToggle, onBufferChange, navigation, onNavigate, note,
}: RouteLegProps) {
  const [open, setOpen] = useState(Boolean(focused));
  useLayoutEffect(() => { setOpen(Boolean(focused)); }, [focused]);
  const status = plan?.status;
  const label = plan ? riskLabel(status!, plan) : { text: failed ? "待确认" : "", tone: undefined as undefined | "warn" };
  const primary = sameSpot ? "同一地点"
    : loading ? "正在查路线…"
    : failed ? "路线暂不可用"
    : minutes != null && Number.isFinite(minutes) ? `${modeName(mode)}约 ${plan?.doorToDoorMinutes ?? (Math.ceil(minutes) + (plan?.accessMinutes ?? 0))} 分钟${plan?.accessMinutes ? "（含" + roadAccessLabel(mode as RoadAccessMode) + "）" : ""}`
    : onChooseMode ? "比较交通方式" : "未查询";
  const container=useRef<HTMLDivElement>(null);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    onToggle?.(next);
    if(next)requestAnimationFrame(()=>{
      const row=container.current;
      const list=row?.closest(".trip-panel-scroll,.sidebar-scroll");
      if(!row || !list || !row.querySelector(".leg-detail"))return;
      const shift=row.getBoundingClientRect().top-list.getBoundingClientRect().top-5;
      if(shift>24)list.scrollBy({top:shift,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    });
  };
  const roadMode = roadAccessMode(mode) && !sameSpot ? mode : null;
  const synthetic = route?.source === "synthetic" || Boolean(source?.includes("演示"));
  const change = trafficChange(route, plan, destination);
  const [delayed, setDelayed] = useState(false);
  useEffect(()=>{if(!open && !inline)setDelayed(false);},[open,inline]);
  const reading=plan && departureReading(plan, previousEnd, delayed ? 15 : 0);
  const names = useMemo(()=>route?.alternatives?.map(pathDescription) ?? [],[route?.alternatives]);
  const comparable = !loading && !failed && !sameSpot && reading && plan?.doorToDoorMinutes != null
    ? {reading,current:plan.doorToDoorMinutes,buffer:plan.bufferMinutes} : null;
  const choices = options?.map(option => {
    const extra = sameSpot ? 0 : option.accessMinutes ?? (roadAccessMode(option.mode) ? ROAD_ACCESS_DEFAULTS[option.mode] : 0);
    const total = comparable && mode === option.mode ? comparable.current
      : option.minutes != null && Number.isFinite(option.minutes) && option.minutes >= 0 ? Math.ceil(option.minutes) + extra : null;
    const eta = comparable && total != null ? arrivalAt(comparable.reading, comparable.current, comparable.buffer, total) : null;
    return {...option,total,eta};
  });
  const best = choices?.flatMap(o => o.mode === mode || o.total == null ? [] : [{...o,total:o.total}])
    .sort((a,b) => a.total - b.total)[0];
  const comparison = best && comparable
    ? compareArrival(comparable.reading, comparable.current, comparable.buffer, best.total) : null;
  const showArrivals = comparable && choices?.some(o => o.mode !== mode && o.eta);
  const timeLabel = (iso:string) => (reading && localDateKey(iso) !== localDateKey(reading.departure) ? "次日 " : "") + legClock(iso);
  return (
    <div ref={container} className={`route-leg${status === "insufficient" || status === "overlap" ? " is-late" : ""}`} data-status={sameSpot ? "same-spot" : status ?? (loading ? "loading" : failed ? "pending" : "idle")} aria-busy={loading}>
      {!inline && <div className="leg-head">
        <button type="button" className="leg-summary" aria-expanded={open} onClick={toggle}>
          <span key={primary} className="leg-primary">{primary}</span>
          {synthetic && <span className="leg-synthetic">示例</span>}
          {(!open || !reading) && !failed && !loading && label.text && <span className="leg-state" data-tone={label.tone} data-short={!!plan?.shortBy}>{label.text}</span>}
          <ChevronDown className="decision-chevron" size={14} aria-hidden="true" />
        </button>
        {failed && <button type="button" className="leg-retry" onClick={onRetry}>重试路线</button>}
      </div>}
      {inline && failed && <button type="button" className="leg-retry" onClick={onRetry}>重试路线</button>}
      {!inline && (!open || !endpoints) && !reminder && !failed && !loading && plan?.latestDeparture && !sameSpot && <small className="leg-departure">建议 {legClock(plan.latestDeparture)} 前出发{plan.reference ? "（参考）" : ""}</small>}
      {change && <p className="leg-reminder" role="status">{change}</p>}
      {route?.refreshFailed && <p className="leg-note">刷新失败，保留上次查询供参考。</p>}
      {reminder && !change && <p className="leg-reminder" role="status">{reminder}</p>}
      {(inline || open) && (
        <div className="leg-detail">
          {!sameSpot && <div className="route-reading">
            {endpoints && <span>{endpoints}</span>}
            {plan && reading && !failed && !loading && <>
              <div className="connection-pair" aria-live="polite">
                <span><span>建议最迟出发</span><time>{legClock(plan.latestDeparture!)}</time></span>
                <span>{legClock(reading.departure)} 走，预计抵达<time key={reading.arrival}>{timeLabel(reading.arrival)}</time></span>
              </div>
              <div className="connection-verdict" data-risk={reading.slack<0}>
                {delayed?"推演 · ":synthetic?"模拟 · ":plan.reference?"参考 · ":""}{reading.outcome}
                {reading.slack < -plan.bufferMinutes && plan.bufferMinutes>0 && <small>含 {plan.bufferMinutes} 分钟缓冲，共差 {-reading.slack} 分钟</small>}
              </div>
            </>}
          </div>}
          {onChooseMode && showArrivals && <div className="arrival-heading">
            <span>{delayed ? "推演 · " : ""}{legClock(comparable.reading.departure)} 出发</span><span>预计抵达时间</span>
          </div>}
          {onChooseMode && (
            <div className="leg-modes" data-arrivals={!!showArrivals} role="group" aria-label="切换交通方式">
              {choices?.map(option => {
                const Icon = option.mode === "walking" ? Footprints
                  : option.mode === "transit" ? TrainFront
                  : option.mode === "driving" ? CarTaxiFront : CarFront;
                const estimate = option.total != null ? `${option.indicative?"估算 ":""}${option.total} 分` : loading ? null : "未查询";
                const eta = showArrivals ? option.eta : null;
                const arrival = eta ? timeLabel(eta.arrival) : null;
                return <Control key={option.mode} aria-description={arrival ? "预计抵达 "+arrival : undefined} aria-label={[modeName(option.mode), estimate].filter(Boolean).join(" ")} aria-pressed={mode === option.mode} onClick={() => onChooseMode(option.mode)}>
                  <span><Icon size={15} strokeWidth={1.65} aria-hidden="true" />{modeName(option.mode)}</span>
                  {showArrivals && <time dateTime={eta ? eta.arrival : undefined}>{eta?.nextDay && <sup>次日</sup>}{eta ? legClock(eta.arrival) : "—"}</time>}
                  {estimate && <small>{estimate}</small>}
                </Control>;
              })}
            </div>
          )}
          {best && comparison && onChooseMode && (
            <button type="button" className="faster-option" onClick={()=>onChooseMode(best.mode)}>
              <span>切换{modeName(best.mode)} · {best.indicative?"估算可省":"约省"} {comparison.saved} 分钟</span>
              <small data-late={comparison.late}>预计 {timeLabel(comparison.arrival)} 抵达 · {comparison.note}</small>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          )}
          {route?.shapeState==="missing" && !sameSpot && <p className="leg-note">暂无详细路线，时间仅供参考。</p>}
          {route?.shapeState==="loading" && <p role="status">正在规划{modeName(mode)}路线…</p>}
          {route?.shapeState==="failed" && <button type="button" className="text-action" onClick={()=>route.referenceKey && loadReference(route.referenceKey,true)}>路线暂不可用，重新规划</button>}
          {route?.alternatives && route.alternatives.length>1 && onAlternative && <div className="route-variants" role="group" aria-label="备选路线">
            {route.alternatives.map((opt,i)=><button key={i} type="button" aria-pressed={(route.choice??0)===i} onClick={()=>onAlternative(i)}>
              <span>路线 {i+1}{names[i] && <small>{names[i]}</small>}</span><b>{(opt.distance/1000).toFixed(1)} 公里</b>
              <small>{route.exampleMinutes!=null && i===0 ? "示例 "+route.exampleMinutes : "约 "+Math.ceil(opt.duration/60)} 分</small>
            </button>)}
            {new Set(names.map((n,i)=>[n,Math.ceil(route.alternatives![i].duration/60),Math.round(route.alternatives![i].distance/100)].join("|"))).size < names.length && <small>部分方案时间和里程相近，请在地图上比较走向。</small>}
          </div>}
          {plan && (
            <>
              {reading && previousEnd && !loading && !failed && !sameSpot &&
                <button type="button" className="delay-reading" aria-pressed={delayed} onClick={()=>setDelayed(!delayed)}>
                  {delayed?"恢复原计划":"如果上一场晚结束 15 分钟？"}
                </button>}
              {delayed && reading && <small>按原车程推演，未改动安排或重新查询班次。</small>}
              <details className="leg-evidence">
              <summary>路线详情</summary>
              {plan.latestDeparture && <p>建议 {legClock(plan.latestDeparture)} 前出发{plan.reference?"（参考）":""}</p>}
              {roadMode && minutes!=null && plan.accessMinutes>0 && <p>车程 {Math.ceil(minutes)} + {roadAccessLabel(roadMode)} {plan.accessMinutes} 分</p>}
              {mode==="transit" && route?.shapeAt && <p>步行长度按已有步行路线估算，不含缺失路段。票价未核实。</p>}
              {route?.shapeAt && <p>高德 · {new Date(route.shapeAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})} 查询{route.shapeDeparture?" · 参考班次 "+route.shapeDeparture.slice(5,16).replace("T"," "):""}。{route.source==="synthetic"?"本段出发建议按模拟车程计算。":"仅作路线参考。"}</p>}
              {route?.alternatives?.[route.choice??0]?.segments.filter(s=>s.line).map((s,i)=><p key={i}>{s.line} · {s.stops?.join(" → ")}</p>)}
              <dl className="leg-metrics">
                {plan.remainingMinutes!=null && <div><dt>含缓冲预计余量</dt><dd>{plan.remainingMinutes} 分钟</dd></div>}
                <div><dt>路线预计</dt><dd>{plan.routeMinutes === null ? "未查询" : `${plan.routeMinutes} 分钟`}</dd></div>
                {plan.accessMinutes > 0 && <div><dt>门到门估算</dt><dd>{plan.doorToDoorMinutes === null ? "待确认" : `${plan.doorToDoorMinutes} 分钟`}</dd></div>}
                <div><dt>安全缓冲</dt><dd>{plan.bufferMinutes} 分钟</dd></div>
                {plan.doorToDoorMinutes !== null && <div><dt>建议预留时间</dt><dd>{plan.doorToDoorMinutes + plan.bufferMinutes} 分钟</dd></div>}
                {(!plan.latestDeparture || sameSpot) && plan.estimatedArrival && <div><dt>预计抵达</dt><dd>{legClock(plan.estimatedArrival)}</dd></div>}

              </dl>
              {roadMode && <p className="leg-note">{roadAccessLabel(roadMode)} {plan.accessMinutes} 分钟{plan.accessEstimated ? " · 默认估算" : " · 你设置的预留"}</p>}
              {mode === "transit" && plan.routeMinutes !== null && <p className="leg-note">公交总耗时包含方案内步行、等车和换乘。</p>}
              {plannedAt && Number.isFinite(Date.parse(plannedAt)) && <p className="leg-note">计划离开 {clock.format(new Date(plannedAt))} · 北京时间</p>}
              {route?.prediction && Number.isFinite(Date.parse(route.prediction.departure)) && <p className="leg-note">预计上路时间 {clock.format(new Date(route.prediction.departure))}</p>}
              {route?.prediction?.sampleRange && <p className="leg-note">相近出发时段 {route.prediction.sampleRange.min}–{route.prediction.sampleRange.max} 分钟（{route.prediction.sampleRange.count} 个出发时点）</p>}
              {(source || Number.isFinite(observedAt)) && <p className="leg-note">{[source, observedAt != null && Number.isFinite(observedAt) ? `${clock.format(new Date(observedAt))} 查询` : null].filter(Boolean).join(" · ")}</p>}
              </details>
            </>
          )}
          {(onBufferChange || (roadMode && onAccessChange)) && <details className="leg-buffer">
            <summary>调整预留</summary>
            {roadMode && onAccessChange && <label>
              {roadAccessLabel(roadMode)}（分钟）
              <input key={`${roadMode}:${accessOverride}`} type="number" min={0} max={120} step={1}
                defaultValue={accessOverride} placeholder={String(ROAD_ACCESS_DEFAULTS[roadMode])}
                onBlur={event => {
                  const {value,valueAsNumber,validity}=event.currentTarget;
                  if (!value && !validity.badInput) onAccessChange(roadMode, undefined);
                  else if (validity.valid) onAccessChange(roadMode, valueAsNumber);
                }}
                onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
            </label>}
            {onBufferChange && <div className="leg-buffer-change" role="group" aria-label="调整安全缓冲">
              {[0, 5, 10, 15, 20].map(minutesValue => <button type="button" key={minutesValue}
                aria-pressed={bufferOverride === minutesValue} onClick={() => onBufferChange(minutesValue)}>{minutesValue} 分</button>)}
              {bufferOverride !== undefined && <button type="button" onClick={() => onBufferChange(undefined)}>恢复默认</button>}
            </div>}
            {plan?.bufferPending && <small>车站或机场的预留为建议值，需要确认。</small>}
          </details>}
          {!failed && risk && !plan?.advice && <p className="leg-risk">{risk.basis}</p>}
          {!failed && plan?.advice && !reading && !["sufficient","tight"].includes(plan.status) &&
            <p className="leg-advice" data-bad={plan.status === "insufficient"}>{plan.advice}</p>}
          {note}
          <div className="leg-actions">
            {!failed && simulateTraffic && <button type="button" className="text-action" aria-pressed={route?.previousMinutes != null} onClick={onRetry}>模拟拥堵</button>}
            {!failed && !readDemoMode() && <button type="button" className="text-action" onClick={onRetry}>刷新路线</button>}
            {navigation && !readDemoMode() && <a className="leg-nav" href={navigation.href} target={navigation.target} rel="noopener noreferrer"
              onClick={onNavigate}><Navigation size={13} aria-hidden="true" />查看计划路线</a>}
          </div>
        </div>
      )}
    </div>
  );
}

export { clock as routeClock };
