import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CarFront,
  CarTaxiFront,
  Footprints,
  TrainFront,
  Crosshair,
  Moon,
  Sun,
  Plus,
  Minus,
  Clock3,
  MapPin,
  CalendarDays,
  ChevronRight,
  Check,
  Repeat2,
  Flag,
  LocateFixed,
} from "lucide-react";
import { MapView, type CameraMemory } from "../components/MapView";
import { TodaySheetHandle } from "../components/TodaySheetHandle";
import { Wordmark } from "./WorkspaceHeader";
import { chosenReading, loadReference, referenceModes, useReferences, referenceKey } from "../lib/exampleRoutes";
import { demoLegResults, DEMO_NOW } from "../lib/demoWorkspace";
import { assessCommute } from "../lib/tripFeasibility";
import { legClock, TIGHT_REMAINING_MINUTES } from "../lib/smartRoutes";
import { presentRoute } from "../lib/routePresentation";
import { modeName, type TodayLegPair, type TodayStop } from "../lib/todayMap";
import type { City } from "../types/place";
import { useRouteSelection } from "./useRouteSelection";
import "./Passage.css";
import "./DecisionWorkspace.css";

const modes = { driving: CarTaxiFront, transit: TrainFront, selfDrive: CarFront, walking: Footprints };
const palettes = ["normal", "fresh", "macaron", "whitesmoke", "sky"] as const;
const dateLabel = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "long",
  day: "numeric",
  weekday: "short",
});
const stamp = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const freshness = { calendarCurrent: true, mailboxCurrent: true, now: DEMO_NOW };
const isNarrow = () => matchMedia("(max-width:700px)").matches;

export default function DecisionWorkspace({
  pair,
  day,
  city,
  onExit,
}: {
  pair: TodayLegPair;
  day: TodayLegPair[];
  city: City;
  onExit: () => void;
}) {
  const params = new URLSearchParams(location.search);
  const palette = palettes.find((p) => p === params.get("basemap")) ?? "sky";
  const [mobile, resize] = useState(isNarrow);
  const [night, theme] = useState(() => params.get("theme") === "dark");
  const [zoom, magnify] = useState(0);
  const [fit, refit] = useState(0);
  const [view, show] = useState<"day" | "leg">("leg");
  const [stop, focus] = useState<TodayStop | null>(null);
  const [congested, simulate] = useState(false);
  const cameras = useRef<CameraMemory>(new Map());
  const body = useRef<HTMLDivElement>(null);
  const scroll = useRef<{ day?: number; leg: number }>({ leg: 0 });
  const data = useReferences(false);
  const options = useMemo(
    () => referenceModes(pair, demoLegResults([pair], DEMO_NOW, congested)[pair.id], data),
    [pair, data, congested],
  );
  const { mode, choice, choose, select, notice, pending } = useRouteSelection(pair.id, options);
  const base = options[mode]!;
  const ready = base.shapeState === "reference";
  const reading = chosenReading(base, choice);
  const assess = (r: typeof base) => assessCommute(pair, [r], r.mode, freshness).verdict;
  const plan = assess(reading);
  const margin = plan.remainingMinutes;
  const leave = legClock(plan.latestDeparture);
  const simulated = reading.source === "synthetic";
  const sourceLabel = simulated ? "模拟用时" : "参考用时";
  const origin = legClock(pair.departure ?? pair.from.event.end);
  const due = legClock(pair.to.event.start);
  const overview = view === "day";
  const stops = useMemo(
    () => Array.from(new Map(day.flatMap((l) => [l.from, l.to]).map((s) => [s.event.id, s])).values()),
    [day],
  );
  const places = useMemo(
    () =>
      Array.from(new Map((overview ? stops : [pair.from, pair.to]).map((s) => [s.place.id, s.place])).values()),
    [pair, stops, overview],
  );
  const later = day
    .slice(day.findIndex((l) => l.id === pair.id) + 1)
    .find((l) => !l.sameSpot && !l.crossCity && referenceKey(l.from.place, l.to.place, "transit"));
  const laterKey = later && referenceKey(later.from.place, later.to.place, "transit");
  useEffect(() => {
    if (laterKey) loadReference(laterKey);
  }, [laterKey]);
  const routes = useMemo(() => {
    const items = ready
      ? [
          {
            ...presentRoute(pair, chosenReading(base, choice), mode, plan.status === "insufficient", true),
            selectOption: choose,
          },
        ]
      : [];
    if (later && overview) {
      const route = referenceModes(later, demoLegResults([later])[later.id], data).transit;
      if (route?.shapeState === "reference") return [...items, presentRoute(later, route, "transit", false, true)];
    }
    return items;
  }, [pair, base, choice, mode, plan.status, choose, ready, later, data, overview]);
  const cameraKey =
    pair.id + ":" + (overview ? "day" : ready ? mode + choice : "loading") + ":" + (stop?.event.id ?? "");
  const reveal = () => window.dispatchEvent(new Event("wayline:reveal-today"));
  function changeView(next: typeof view) {
    if (pending) select(mode);
    scroll.current[view] = body.current?.scrollTop ?? 0;
    focus(null);
    show(next);
    reveal();
  }
  function inspect(s: TodayStop) {
    focus(stop?.event.id === s.event.id ? null : s);
    reveal();
  }
  useEffect(() => {
    const update = () => resize(isNarrow());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  useLayoutEffect(() => {
    if (!body.current) return;
    const saved = scroll.current[view];
    if (saved != null) body.current.scrollTop = saved;
    else body.current.querySelector(".resume")?.scrollIntoView({ block: "center" });
  }, [view]);
  useEffect(() => {
    if (stop && overview)
      body.current?.querySelector('[aria-current="location"]')?.scrollIntoView({ block: "nearest" });
  }, [stop, overview]);
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (pending) select(mode);
      else if (stop) focus(null);
      else changeView(overview ? "leg" : "day");
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  });
  const parts = [
    { label: "余量", value: Math.max(0, margin ?? 0), tone: "free" },
    { label: mode === "selfDrive" ? "取停车" : "等车", value: plan.accessMinutes, tone: "access" },
    {
      label: mode === "transit" ? "公交地铁" : mode === "walking" ? "步行" : "车程",
      value: plan.routeMinutes ?? 0,
      tone: "ride",
    },
    { label: "缓冲", value: plan.bufferMinutes, tone: "buffer" },
  ].filter((p) => p.value > 0);
  const shapes = base.alternatives ?? [];
  const tight = margin !== null && margin < TIGHT_REMAINING_MINUTES;
  const endpoints = [pair.from, pair.to];
  const title = dateLabel.format(new Date(pair.from.event.start));
  const selected = stop?.place ?? null;
  const toggle = () => changeView(overview ? "leg" : "day");
  const header = (
    <header className="passage-head">
      <button
        onClick={stop ? () => focus(null) : toggle}
        aria-label={stop ? "返回上一级" : overview ? "返回通勤" : "返回行程"}
      >
        <ArrowLeft size={18} />
      </button>
      <Wordmark onHome={onExit} />
      <span>{title} · 示例</span>
    </header>
  );
  return (
    <main
      className="passage decision"
      data-direction="A"
      data-night={night}
      data-phase={overview ? "plan" : "route"}
    >
      <div className="passage-map">
        <MapView
          demo
          direction="A"
          reviewPalette={palette}
          city={city}
          places={places}
          mode={night ? "business" : "young"}
          mapMode="explore"
          showMiniMap={false}
          routePlaces={places}
          todayRoutes={routes}
          nextPlaceId={overview ? pair.to.place.id : undefined}
          todayFocus={!overview ? routes[0]?.id : undefined}
          selectedPlace={selected}
          onSelectPlace={(p) => {
            const match = (overview ? stops : endpoints).find((s) => s.place.id === p.id);
            // One touch can deliver two SDK selection events. A pin selects; only
            // the panel and explicit back action toggle out of the selection.
            if (match) {
              focus(match);
              reveal();
            }
          }}
          cameraMemory={cameras.current}
          cameraKey={cameraKey}
          focusNonce={fit}
          zoomCommand={zoom}
        />
      </div>
      {header}
      <nav className="passage-tools" aria-label="地图">
        <button aria-label="切换明暗" onClick={() => theme((v) => !v)}>
          {night ? <Sun /> : <Moon />}
        </button>
        <button
          aria-label="查看全程"
          onClick={() => {
            cameras.current.clear();
            focus(null);
            refit((v) => v + 1);
          }}
        >
          <Crosshair />
        </button>
        {!mobile && (
          <>
            <button aria-label="放大" onClick={() => magnify((v) => v + 1)}>
              <Plus />
            </button>
            <button aria-label="缩小" onClick={() => magnify((v) => v - 1)}>
              <Minus />
            </button>
          </>
        )}
      </nav>
      <section className="passage-panel" aria-label={overview ? "全天行程" : "通勤决策"}>
        {mobile && (
          <TodaySheetHandle
            mobile
            summary={{
              title: overview ? title : pair.to.place.name,
              time: !overview && ready ? leave : "",
              status: overview ? "全天行程" : leave && ready ? "建议出发" : "下一站",
            }}
          />
        )}
        <div className="passage-body trip-panel-scroll" ref={body}>
          {overview ? (
            <div className="journey-day">
              <div>
                <CalendarDays size={19} />
                {title} · 全天行程
              </div>
              {stops.map((s) => (
                <div key={s.event.id}>
                  <button
                    aria-current={stop?.event.id === s.event.id ? "location" : undefined}
                    onClick={() => inspect(s)}
                  >
                    <time>{legClock(s.event.start)}</time>
                    <span>
                      {s.event.title}
                      <small>{s.place.name}</small>
                    </span>
                    <MapPin size={16} />
                  </button>
                  {s.event.id === pair.from.event.id && (
                    <button className="resume" onClick={toggle}>
                      <ArrowUpRight size={16} />
                      返回通勤 · {modeName(mode)}
                      {ready ? "约 " + plan.doorToDoorMinutes + " 分钟" : ""}
                      <ChevronRight size={16} />
                    </button>
                  )}
                </div>
              ))}
              <button onClick={onExit}>
                打开完整工作台 <ArrowUpRight size={16} />
              </button>
            </div>
          ) : (
            <>
              <div className="decision-points">
                {endpoints.map((s, i) => (
                  <button key={s.event.id} onClick={() => inspect(s)} aria-pressed={stop?.event.id === s.event.id}>
                    <i>{i ? <Flag size={13} fill="currentColor" /> : <LocateFixed size={18} />}</i>
                    <span>
                      {s.place.name}
                      <small>{s.event.title}</small>
                    </span>
                    <time>
                      {i ? due : origin}
                      <small>{i ? "开始" : "离开"}</small>
                    </time>
                  </button>
                ))}
              </div>
              {ready ? (
                <div className="time-window" data-tight={tight} aria-live="polite">
                  <div className="deadline">
                    <div>
                      <small>{margin !== null && margin < 0 ? "需提前离场" : "建议最晚出发"}</small>
                      <strong key={leave}>{leave || "待确认"}</strong>
                    </div>
                    <div>
                      <small>门到门 · {simulated ? "模拟" : "参考"}</small>
                      <b>{plan.doorToDoorMinutes}</b> 分
                    </div>
                    <div>
                      <small>{margin !== null && margin < 0 ? "时间不足" : "可用余量"}</small>
                      <b>{margin === null ? "—" : Math.abs(margin)}</b> 分
                    </div>
                  </div>
                  {margin !== null && margin >= 0 && (
                    <div className="minute-scale" aria-hidden>
                      {parts.map((p) => (
                        <i key={p.tone} data-tone={p.tone} style={{ flex: p.value }} />
                      ))}
                    </div>
                  )}
                  <div className="minute-key">
                    {parts.map((p) => (
                      <span key={p.tone}>
                        <i data-tone={p.tone} />
                        {p.label} {p.value}分
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="no-route" role="status">
                  {base.shapeState === "loading" ? "正在查询路线…" : "暂时没有可用路线"}
                  {base.shapeState === "failed" && base.referenceKey && (
                    <button onClick={() => loadReference(base.referenceKey!, true)}>重新查询</button>
                  )}
                </div>
              )}
              <div className="decision-modes" role="group" aria-label="交通方式">
                {Object.entries(modes).map(([name, Icon]) => {
                  const m = name as keyof typeof modes;
                  const r = options[m];
                  const mins =
                    r?.shapeState === "reference" ? assess(m === mode ? reading : r).doorToDoorMinutes : null;
                  return (
                    <button
                      key={m}
                      aria-label={modeName(m)}
                      aria-pressed={mode === m}
                      aria-busy={m === pending}
                      onClick={() => {
                        focus(null);
                        select(m);
                      }}
                    >
                      <Icon size={19} />
                      <span>{modeName(m)}</span>
                      <small>{mins != null ? mins + " 分" : "查询"}</small>
                    </button>
                  );
                })}
              </div>
              {notice}
              {ready && (
                <>
                  <div className="decision-footnote">
                    <span>
                      <Clock3 size={14} />
                      {origin} 离开 · 约 {legClock(plan.estimatedArrival)} 到
                    </span>
                    {stop ? (
                      <button onClick={() => focus(null)}>
                        <ArrowLeft size={15} />
                        回到路线
                      </button>
                    ) : simulated ? (
                      <button onClick={() => simulate((v) => !v)} aria-pressed={congested}>
                        <Repeat2 size={15} />
                        {congested ? "恢复模拟" : "模拟拥堵"}
                      </button>
                    ) : (
                      <span>
                        {shapes[choice] ? (shapes[choice].distance / 1000).toFixed(1) + " 公里" : "高德参考"}
                      </span>
                    )}
                  </div>
                  {tight && margin !== null && (
                    <p role="status" className="decision-alert">
                      {margin < 0
                        ? "留足缓冲还差 " + -margin + " 分钟，建议换一种方式。"
                        : "余量只剩 " + margin + " 分钟，建议结束后尽快出发。"}
                    </p>
                  )}
                  <div className="decision-choices" role="group" aria-label="比较路线">
                    {shapes.map((shape, i) => {
                      const r = assess(chosenReading(base, i));
                      const lines = Array.from(
                        new Set(shape.segments.flatMap((s) => (s.line ? [s.line.split(/[（(]/)[0]] : []))),
                      ).join(" → ");
                      return (
                        <button
                          key={i}
                          aria-label={"路线 " + (i + 1)}
                          aria-pressed={choice === i}
                          onClick={() => {
                            focus(null);
                            choose(i);
                          }}
                        >
                          <i>{choice === i ? <Check size={15} /> : i + 1}</i>
                          <span>
                            {lines || "路线 " + (i + 1)}
                            <small>
                              {(shape.distance / 1000).toFixed(1)} 公里
                              {mode === "driving" || mode === "selfDrive"
                                ? " · " + r.routeMinutes + " 分车程"
                                : ""}
                              {shape.missing ? " · 部分路段缺失" : ""}
                            </small>
                          </span>
                          <time>{legClock(r.latestDeparture)} 前出发</time>
                          <strong>{r.doorToDoorMinutes} 分</strong>
                        </button>
                      );
                    })}
                  </div>
                  <div className="route-credit">
                    高德路线{reading.shapeAt ? " · " + stamp.format(reading.shapeAt) + " 查询" : ""} ·{" "}
                    {sourceLabel}，非实时
                  </div>
                </>
              )}
              <button className="open-day" onClick={toggle}>
                <CalendarDays size={17} />
                查看全天行程
                <ChevronRight size={16} />
              </button>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
