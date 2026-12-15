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
  MessageCircle,
  CalendarDays,
  ChevronRight,
  Check,
  Repeat2,
  Flag,
  LocateFixed,
} from "lucide-react";
import { MapView, type CameraMemory } from "../components/MapView";
import { TodaySheetHandle } from "../components/TodaySheetHandle";
import { useWorkspaceBack } from "../lib/useWorkspaceBack";
import { Wordmark } from "./WorkspaceHeader";
import { chosenReading, loadReference, referenceModes, useReferences } from "../lib/exampleRoutes";
import { demoLegResults, DEMO_NOW } from "../lib/demoWorkspace";
import { arrivalSummary, commuteFor, decide, delayedLeg, type Settings } from "./decisionPlan";
import { legClock, TIGHT_REMAINING_MINUTES } from "../lib/smartRoutes";
import { presentRoute } from "../lib/routePresentation";
import { modeName, placePairKey, type TravelMode, type TodayLegPair, type TodayStop } from "../lib/todayMap";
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

const isNarrow = () => matchMedia("(max-width:700px)").matches;

export default function DecisionWorkspace({
  pair: entry,
  settings,
  day,
  city,
  onExit,
}: {
  pair: TodayLegPair;
  settings: Settings;
  day: TodayLegPair[];
  city: City;
  onExit: (pair:TodayLegPair, mode:TravelMode, index:number) => void;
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
  const picked = useRef<string | null>(null);
  const cameras = useRef<CameraMemory>(new Map());
  const body = useRef<HTMLDivElement>(null);
  const [leg, open] = useState(entry.id);
  const pair = day.find((l) => l.id === leg) ?? entry;
  const [delayed, delay] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(15);
  const [custom, setCustom] = useState("");
  const [question, ask] = useState(false);
  const hypothetical = delayed === pair.id;
  const scenario = useMemo(()=>delayedLeg(pair, hypothetical ? minutes : 0),[pair,hypothetical,minutes]);
  const scroll = useRef(new Map<string, number>());
  const data = useReferences();
  const catalog = useMemo(() => {
    const results = demoLegResults(day, DEMO_NOW, congested);
    return new Map(day.map((l) => [l.id, referenceModes(l, results[l.id], data)]));
  }, [day, data, congested]);
  const options = catalog.get(pair.id)!;
  const initial = (p: TodayLegPair) => settings.preferences[placePairKey(p)] ?? "driving";
  const { mode, choice, choose, select, notice, pending, saved } = useRouteSelection(
    pair.id,
    options,
    initial(pair),
  );
  const base = options[mode]!;
  const ready = base.shapeState === "reference";
  const { reading, assess, plan, best } = useMemo(
    () => decide(scenario, options, { mode, choice }, settings, DEMO_NOW),
    [scenario, options, mode, choice, settings],
  );
  const original = hypothetical ? decide(pair, options, { mode, choice }, settings, DEMO_NOW).plan : null;
  const margin = plan.remainingMinutes;
  const short = margin !== null && margin < 0 && !plan.bufferPending;
  const arrival = arrivalSummary(margin,plan.bufferMinutes);
  const suggest = best && (best.mode !== mode || best.choice !== choice) &&
    (margin == null || best.margin > margin) ? best : undefined;
  const exit = () => onExit(pair,mode,choice);
  const preview = (n:number) => {
    setMinutes(n);
    delay(pair.id);
    ask(false);
    revealDecision();
  };
  const leave = legClock(plan.latestDeparture);
  const simulated = reading.source === "synthetic";
  const sourceLabel = simulated ? "模拟用时" : "参考用时";
  const start = Date.parse(scenario.departure ?? scenario.from.event.end);
  const origin = legClock(
    DEMO_NOW > start && DEMO_NOW < Date.parse(pair.to.event.start)
      ? new Date(DEMO_NOW).toISOString()
      : (scenario.departure ?? scenario.from.event.end),
  );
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
  const segments = useMemo(
    () =>
      !overview
        ? []
        : day
            .filter((l) => !l.sameSpot)
            .map((l) => {
              const pick = saved[l.id] ?? { mode: settings.preferences[placePairKey(l)] ?? "driving", choice: 0 };
              const r = catalog.get(l.id)![pick.mode]!;
              const valid = pick.choice && !r.alternatives?.[pick.choice] ? { ...pick, choice: 0 } : pick;
              return { leg: l, ...decide(l, catalog.get(l.id)!, valid, settings, DEMO_NOW) };
            }),
    [day, saved, catalog, settings, overview],
  );
  // The day view fills one missing leg at a time. Leaving it immediately stops scheduling.
  const next = overview
    ? segments.find((s) => !s.leg.crossCity && s.reading.shapeState === "loading")?.reading.referenceKey
    : null;
  useEffect(() => {
    if (next) loadReference(next);
  }, [next]);
  const routes = useMemo(() => {
    if (overview)
      return segments.flatMap(({ leg: l, reading: r }) =>
        l.crossCity || r.shapeState === "reference" ? [presentRoute(l, r, r.mode, false, true)] : [],
      );
    return ready
      ? [
          {
            ...presentRoute(pair, chosenReading(base, choice), mode, plan.status === "insufficient", true),
            selectOption: choose,
          },
        ]
      : [];
  }, [segments, overview, ready, pair, base, choice, mode, plan.status, choose]);
  const cameraKey = (overview ? "day" : pair.id + ":" + mode + choice) + ":" + (stop?.event.id ?? "");
  const scrollKey = overview ? "day" : pair.id;
  const reveal = () => window.dispatchEvent(new Event("wayline:reveal-today"));
  function changeView(next: typeof view) {
    if (pending) select(mode);
    scroll.current.set(scrollKey, body.current?.scrollTop ?? 0);
    ask(false);
    delay(null);
    focus(null);
    show(next);
    reveal();
  }
  function revealDecision() {
    body.current?.scrollTo(0, 0);
    if (mobile) window.dispatchEvent(new Event("wayline:decision-open"));
  }
  function visit(s: TodayStop) {
    const route = commuteFor(day, s.event.id);
    if (!route) {
      inspect(s);
      return;
    }
    open(route.id);
    changeView("leg");
    window.dispatchEvent(new Event("wayline:decision-open"));
  }
  useWorkspaceBack(
    "candidate:" + entry.id,
    JSON.stringify([view, leg, stop?.event.id, question, hypothetical, hypothetical && minutes]),
    { view, leg, stop, question, delayed, minutes },
    (snapshot) => {
      if (snapshot.view !== view || snapshot.leg !== leg) changeView(snapshot.view);
      if (pending) select(mode);
      open(snapshot.leg);
      focus(snapshot.stop);
      ask(snapshot.question);
      delay(snapshot.delayed);
      setMinutes(snapshot.minutes);
    },
  );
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
    const saved = scroll.current.get(scrollKey);
    if (saved != null) body.current.scrollTop = saved;
    else if (overview) body.current.querySelector(".resume")?.scrollIntoView({ block: "center" });
    else body.current.scrollTop = 0;
  }, [overview, scrollKey]);
  useEffect(() => {
    if (question) body.current?.querySelector(".scenario-actions")?.scrollIntoView({ block: "nearest" });
  }, [question]);
  useEffect(() => {
    if (stop && overview)
      body.current?.querySelector('[aria-current="location"]')?.scrollIntoView({ block: "nearest" });
  }, [stop, overview]);
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (pending) select(mode);
      else if (question) ask(false);
      else if (hypothetical) delay(null);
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
  const available = segments.filter((s) => !s.leg.crossCity && s.reading.shapeState === "reference");
  const urgent = available.filter(
    (s) =>
      s.plan.bufferPending ||
      s.plan.remainingMinutes === null ||
      s.plan.remainingMinutes < TIGHT_REMAINING_MINUTES,
  );
  const imminent = Date.parse(plan.latestDeparture ?? "") - DEMO_NOW;
  const stage = hypothetical
    ? "假设"
    : imminent >= 0 && imminent <= 15 * 60000
      ? "即将出发"
      : choice
        ? "备选路线"
        : "";
  const compare =
    Object.values(options).filter((r) => r.shapeState === "reference" && r.source === reading.source).length > 1;
  const toggle = () => changeView(overview ? "leg" : "day");
  const header = (
    <header className="passage-head">
      <button
        onClick={stop ? () => focus(null) : toggle}
        aria-label={stop ? "返回上一级" : overview ? "返回通勤" : "返回行程"}
      >
        <ArrowLeft size={18} />
      </button>
      <Wordmark onHome={exit} />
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
      <div
        className="passage-map"
        onPointerDownCapture={() => {
          picked.current = null;
        }}
        onKeyDownCapture={() => {
          picked.current = null;
        }}
      >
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
          todayFocus={!overview ? pair.id : undefined}
          selectedPlace={selected}
          onSelectPlace={(p) => {
            const match = (overview ? stops : endpoints).find((s) => s.place.id === p.id);
            // The SDK may replay the same touch after the overview has
            // switched to a leg. A fresh press may immediately select again.
            if (!match || picked.current === p.id) return;
            picked.current = p.id;
            if (overview) {
              visit(match);
              return;
            }
            focus(match);
            revealDecision();
            reveal();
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
              <div className="day-legend">
                已显示 {available.length} 段市内路线{urgent.length > 0 ? " · " + urgent.length + " 段需留意" : ""}
              </div>
              {stops.map((s) => {
                const step = segments.find((item) => item.leg.from.event.id === s.event.id);
                const target = commuteFor(day, s.event.id);
                const current = step?.leg.id === pair.id;
                const slack = step?.plan.remainingMinutes;
                const loaded = step?.reading.shapeState === "reference";
                const note = step?.plan.bufferPending
                  ? "车站预留待确认"
                  : slack == null
                    ? "时间待核对"
                    : slack < 0
                      ? "差 " + -slack + " 分"
                      : slack < TIGHT_REMAINING_MINUTES
                        ? "仅余 " + slack + " 分"
                        : "余 " + slack + " 分";
                return (
                  <div key={s.event.id}>
                    <button
                      aria-current={stop?.event.id === s.event.id ? "location" : undefined}
                      onClick={() => visit(s)}
                    >
                      <time>{legClock(s.event.start)}</time>
                      <span>
                        {s.event.title}
                        <small>{s.place.name}</small>
                      </span>
                      {target ? <ChevronRight size={16} /> : <MapPin size={16} />}
                    </button>
                    {step &&
                      (step.leg.crossCity ? (
                        <small className="rail-link">城际 · 虚线仅连接车站</small>
                      ) : (
                        <button
                          className={current ? "resume" : "connection"}
                          data-id={step.leg.id}
                          onClick={() => visit(step.leg.to)}
                        >
                          <ArrowUpRight size={15} />
                          {modeName(step.reading.mode)}
                          {loaded ? (
                            <>
                              {step.plan.doorToDoorMinutes} 分 ·{" "}
                              {step.reading.source === "synthetic" ? "模拟" : "参考"}
                              <small
                                data-risk={
                                  step.plan.bufferPending || (slack != null && slack < TIGHT_REMAINING_MINUTES)
                                }
                              >
                                {note}
                              </small>
                            </>
                          ) : step.reading.shapeState === "loading" ? (
                            "查询中…"
                          ) : (
                            "路线待核对"
                          )}
                          <ChevronRight size={14} />
                        </button>
                      ))}
                  </div>
                );
              })}
              <button onClick={exit}>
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
              {stop && (
                <p className="place-context">
                  {legClock(stop.event.start)} · {stop.event.title}　{stop.place.address}
                </p>
              )}
              {hypothetical && (
                <button className="scenario-note" onClick={() => delay(null)}>
                  假设晚结束 {minutes} 分钟 · {origin} 离开 <span>恢复原安排</span>
                </button>
              )}
              {ready ? (
                <div className="time-window" data-tight={tight} aria-live="polite">
                  <div className="deadline">
                    <div>
                      <small>
                        {plan.bufferPending
                          ? "车站预留"
                          : plan.status === "overlap"
                            ? "日程重叠"
                            : short
                              ? arrival
                              : tight
                                ? "最晚出发 · 时间紧"
                                : stage
                                  ? stage + " · 最晚"
                                  : "建议最晚出发"}
                      </small>
                      <strong key={leave}>
                        {short && plan.estimatedArrival ? legClock(plan.estimatedArrival) : leave || (plan.status === "overlap" ? plan.shortBy + " 分" : "待确认")}
                      </strong>
                    </div>
                    <div>
                      <small>门到门 · {simulated ? "模拟" : "参考"}</small>
                      <b key={plan.doorToDoorMinutes}>{plan.doorToDoorMinutes ?? "—"}</b> 分
                    </div>
                    <div>
                      <small>{plan.bufferPending ? "预留待定" : short ? "缓冲缺口" : "扣缓冲后余"}</small>
                      <b key={margin}>{margin === null ? "—" : Math.abs(margin)}</b> 分
                    </div>
                  </div>
                  {margin !== null && (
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
                        revealDecision();
                      }}
                    >
                      <Icon size={19} />
                      <span>{modeName(m)}</span>
                      <small>{m === pending ? "查询中" : mins != null ? mins + " 分" : "查询"}</small>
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
                      {plan.estimatedArrival
                        ? origin + " 离开 · " + legClock(plan.estimatedArrival) + " 到" + (!short && margin!=null && !plan.bufferPending ? " · " + arrival : "")
                        : "先核对两场时间"}
                    </span>
                    {stop ? (
                      <button onClick={() => focus(null)}>
                        <ArrowLeft size={15} />
                        回到路线
                      </button>
                    ) : simulated ? (
                      <button
                        onClick={() => {
                          simulate((v) => !v);
                          revealDecision();
                        }}
                        aria-pressed={congested}
                      >
                        <Repeat2 size={15} />
                        {congested ? "恢复模拟" : "模拟拥堵"}
                      </button>
                    ) : (
                      <span>
                        {shapes[choice] ? (shapes[choice].distance / 1000).toFixed(1) + " 公里" : "高德参考"}
                      </span>
                    )}
                  </div>
                  {suggest && <button className="route-suggestion" onClick={()=>{
                    if(suggest.mode!==mode) select(suggest.mode,suggest.choice);
                    else choose(suggest.choice);
                    revealDecision();
                  }}><span>{modeName(suggest.mode)}路线 {suggest.choice+1} · {suggest.minutes} 分{suggest.incomplete?" · 路线不完整":""}</span>
                    <strong>留足缓冲后余 {suggest.margin} 分</strong><ChevronRight size={15}/></button>}
                  <div
                    className="decision-guide"
                    data-risk={tight || plan.bufferPending || margin === null}
                    role="status"
                  >
                    <span>
                      {plan.bufferPending
                        ? "核对车站预留后再决定出发时间。"
                        : margin === null
                          ? "请先核对两场安排的起止时间。"
                          : (original?.remainingMinutes != null
                              ? "原余 " + original.remainingMinutes + " 分。"
                              : "") +
                            (margin < 0
                              ? "留足 " + plan.bufferMinutes + " 分缓冲，需在 " + leave + " 前走。"
                              : tight
                                ? "结束后尽快出发，避免耽误" + pair.to.event.title + "。"
                                : best?.mode === mode && best.choice === choice
                                  ? best.preferred
                                    ? "符合出行偏好，已计入缓冲。"
                                    : best.transfers
                                      ? "需换乘 " + best.transfers + " 次，时间够用。"
                                      : compare
                                        ? "已查方式中，" + modeName(mode) + "可优先考虑。"
                                        : simulated
                                          ? "按模拟车程，时间充足。"
                                          : "按当前参考，时间充足。"
                                  : "可比较其他方式。")}
                    </span>
                    <button aria-expanded={question} aria-label="问这段路" onClick={() => ask(!question)}>
                      <MessageCircle size={16} />
                      问这段路
                    </button>
                  </div>
                  {question && (
                    <div className="scenario-actions">
                      <span>活动晚结束多久？沿用当前耗时，不改日程。</span>
                      <div className="delay-presets">{[5,10,15,30].map(n=>
                        <button key={n} aria-label={"活动晚结束 "+n+" 分钟会怎样？"} onClick={()=>preview(n)}>{n} 分</button>)}</div>
                      <form onSubmit={e=>{e.preventDefault();if(+custom>=1 && +custom<=180 && Number.isInteger(+custom))preview(+custom)}}>
                        <input type="number" inputMode="numeric" min="1" max="180" required value={custom}
                          aria-label="自定义延迟分钟" placeholder="自定义分钟" onChange={e=>setCustom(e.target.value)}/>
                        <button type="submit">查看影响</button>
                      </form>
                    </div>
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
                            revealDecision();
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
                          <time>{r.latestDeparture ? legClock(r.latestDeparture) + " 前出发" : "待核对"}</time>
                          <strong>{r.doorToDoorMinutes} 分</strong>
                        </button>
                      );
                    })}
                  </div>
                  <details className="route-credit">
                    <summary>高德路线 · {sourceLabel}，非实时</summary>
                    {plan.accessEstimated && <div>{mode === "driving" ? "等车" : "取车与停车"}按预估值计算</div>}
                    {reading.shapeDeparture && (
                      <div>公交参考出发 {stamp.format(new Date(reading.shapeDeparture))}</div>
                    )}
                    {simulated && <div>车程 28 → 40 分钟为模拟拥堵，不代表实际路况。</div>}
                    高德路线{reading.shapeAt ? " · " + stamp.format(reading.shapeAt) + " 查询" : ""}
                  </details>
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
