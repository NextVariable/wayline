import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  CarFront,
  CarTaxiFront,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Crosshair,
  Flag,
  Footprints,
  Minus,
  Moon,
  Plus,
  Sun,
  TrainFront,
} from "lucide-react";
import { MapView } from "../components/MapView";
import { TodaySheetHandle } from "../components/TodaySheetHandle";
import { Wordmark } from "./WorkspaceHeader";
import { chosenReading, loadReference, referenceModes, useReferences } from "../lib/exampleRoutes";
import { demoLegResults, DEMO_NOW } from "../lib/demoWorkspace";
import { assessCommute } from "../lib/tripFeasibility";
import { legClock } from "../lib/smartRoutes";
import { presentRoute } from "../lib/routePresentation";
import type { TodayLegPair, TravelMode } from "../lib/todayMap";
import type { City } from "../types/place";
import "./Passage.css";

const modes = [
  ["driving", "打车", CarTaxiFront],
  ["transit", "公交地铁", TrainFront],
  ["selfDrive", "自驾", CarFront],
  ["walking", "步行", Footprints],
] as const;
const freshness = { calendarCurrent: true, mailboxCurrent: true, now: DEMO_NOW };

export default function Passage({
  pair,
  city,
  direction,
}: {
  pair: TodayLegPair;
  city: City;
  direction: "A" | "B";
}) {
  const [mobile, setMobile] = useState(() => matchMedia("(max-width:700px)").matches);
  const [night, theme] = useState(() => new URLSearchParams(location.search).get("theme") === "dark");
  const [zoom, changeZoom] = useState(0);
  const [fit, refit] = useState(0);
  const [phase, stage] = useState<"plan" | "origin" | "route">("route");
  const [mode, setMode] = useState<TravelMode>("driving");
  const [choice, choose] = useState(0);
  const [congested, simulate] = useState(false);
  const data = useReferences(false);
  const places = useMemo(() => [pair.from.place, pair.to.place], [pair]);
  const options = useMemo(
    () => referenceModes(pair, demoLegResults([pair], DEMO_NOW, congested)[pair.id], data),
    [pair, congested, data],
  );
  const base = options[mode]!;
  const transitKey = options.transit?.referenceKey;
  useEffect(() => {
    if (transitKey) loadReference(transitKey);
  }, [transitKey]);
  const ready = base.shapeState === "reference";
  const reading = chosenReading(base, choice);
  const index = reading.choice ?? 0;
  const assessment = (entry: typeof base) => assessCommute(pair, [entry], entry.mode, freshness).verdict;
  const plan = assessment(reading);
  const routes = useMemo(
    () =>
      phase === "route" && ready
        ? [
            {
              ...presentRoute(pair, chosenReading(base, index), mode, plan.status === "insufficient", true),
              selectOption: choose,
            },
          ]
        : [],
    [phase, ready, pair, base, index, mode, plan.status],
  );
  const leave = legClock(plan.latestDeparture);
  const at = legClock(pair.from.event.end);
  const due = legClock(pair.to.event.start);
  const margin = plan.remainingMinutes;
  const a = direction === "A";
  const shapes = base.alternatives ?? [];
  const distance = shapes[index]?.distance;
  const taxi = mode === "driving" && !index;
  const line = shapes[index]?.segments.map((s) => s.line).filter(Boolean);
  const select = (m: TravelMode) => {
    setMode(m);
    choose(0);
  };
  const go = (p: typeof phase) => {
    stage(p);
    window.dispatchEvent(new Event("wayline:reveal-today"));
  };
  const exit = () => location.assign(location.pathname);
  const back = () => (phase === "plan" ? exit() : go("plan"));
  useEffect(() => {
    const media = matchMedia("(max-width:700px)");
    const update = () => setMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phase !== "plan") {
        stage("plan");
        window.dispatchEvent(new Event("wayline:reveal-today"));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phase]);
  useEffect(() => {
    if (phase === "route" && base.referenceKey && base.shapeState === "loading") loadReference(base.referenceKey);
  }, [phase, base.referenceKey, base.shapeState]);
  const waypoints = (
    <div className="passage-stops">
      {places.map((place, i) => (
        <button
          key={place.id}
          onClick={() => {
            if (i) refit((v) => v + 1);
            go(i ? "route" : "origin");
          }}
          aria-label={i ? "查看前往" + place.name + "的路线" : "选择起点" + place.name}
        >
          {i ? <Flag size={15} fill="currentColor" /> : <Circle size={14} strokeWidth={4} />}
          <span>{place.name}</span>
          <time>{i ? due + " 开始" : at + " 结束"}</time>
        </button>
      ))}
    </div>
  );
  const transport = (
    <div className="passage-modes" role="group" aria-label="交通方式">
      {modes.map(([id, title, Icon]) => {
        const item = options[id];
        const minutes =
          item?.shapeState === "reference" && assessment(id === mode ? reading : item).doorToDoorMinutes;
        return (
          <button key={id} aria-pressed={mode === id} onClick={() => select(id)} aria-label={title}>
            <Icon size={19} />
            <span>{title}</span>
            {minutes && <small>{minutes} 分</small>}
          </button>
        );
      })}
    </div>
  );
  const compare = ready && (
    <div className="passage-options" role="group" aria-label="比较路线">
      {shapes.map((shape, i) => {
        const detail = assessment(chosenReading(base, i));
        const lines = [
          ...new Set(shape.segments.flatMap((segment) => (segment.line ? [segment.line.split(/[（(]/)[0]] : []))),
        ].join(" → ");
        return (
          <button key={i} aria-pressed={index === i} onClick={() => choose(i)} aria-label={"路线 " + (i + 1)}>
            <span className="passage-index">{index === i ? <Check size={15} strokeWidth={2.6} /> : i + 1}</span>
            <span>
              {lines && !mobile ? lines : "路线 " + (i + 1)}
              <small>
                {(shape.distance / 1000).toFixed(1)} 公里{!i && mode === "driving" ? " · 模拟" : ""}
              </small>
            </span>
            <strong>
              {detail.doorToDoorMinutes}
              <small> 分</small>
            </strong>
            {a && !mobile && <time>{legClock(detail.latestDeparture)} 出发</time>}
          </button>
        );
      })}
    </div>
  );
  const switchTraffic = mode === "driving" && index === 0 && ready && (
    <button className="passage-traffic" aria-pressed={congested} onClick={() => simulate((v) => !v)}>
      <ArrowRightLeft size={15} />
      {congested ? "恢复 28 分钟" : "模拟拥堵"}{" "}
    </button>
  );
  const summary = ready ? (
    <div className="passage-summary" aria-live="polite" key={mode + index + congested}>
      <div>
        <small>{a ? "建议最晚出发" : "门到门"}</small>
        <strong>
          {a ? leave : plan.doorToDoorMinutes}
          {!a && <em> 分钟</em>}
        </strong>
      </div>
      <div>
        <small>{a ? "门到门" : "最晚出发"}</small>
        <strong>
          {a ? plan.doorToDoorMinutes : leave}
          {a && <em> 分钟</em>}
        </strong>
      </div>
      <div data-tight={margin != null && margin < 10}>
        <small>{margin != null && margin < 0 ? "可能差" : "缓冲后剩余"}</small>
        <strong>
          {margin == null ? "—" : Math.abs(margin)}
          <em> 分钟</em>
        </strong>
      </div>
    </div>
  ) : (
    <div className="passage-missing" role="status">
      {base.shapeState === "loading" ? "正在查询高德路线…" : "暂时没有可用路线"}
      {base.shapeState === "failed" && base.referenceKey && (
        <button onClick={() => loadReference(base.referenceKey!, true)}>重新查询</button>
      )}
    </div>
  );
  const detail = ready && (
    <div className="passage-detail">
      <div>
        {taxi
          ? "模拟车程"
          : mode === "driving" || mode === "selfDrive"
            ? "车程"
            : mode === "walking"
              ? "步行"
              : "公交地铁"}{" "}
        {plan.routeMinutes} 分
        {!!plan.accessMinutes && (
          <>
            {" "}
            ＋ {mode === "selfDrive" ? "取停车" : "等车"} {plan.accessMinutes} 分
          </>
        )}{" "}
        · 缓冲 {plan.bufferMinutes} 分
      </div>
      <div>
        {at} 离开，约 {legClock(plan.estimatedArrival)} 抵达
        {distance && (a || !mobile) ? " · " + (distance / 1000).toFixed(1) + " 公里" : ""}
      </div>
      {line?.length > 0 && (
        <div>{[...new Set(line.flatMap((l) => (l ? [l.split(/[（(]/)[0]] : [])))].join(" → ")}</div>
      )}
      <div className="passage-evidence">
        {switchTraffic}
        <details>
          <summary>高德路线 · {taxi ? "模拟用时" : "查询参考"}</summary>
          <small className="passage-reading">
            {reading.shapeAt &&
              new Date(reading.shapeAt).toLocaleString("zh-CN", {
                timeZone: "Asia/Shanghai",
                dateStyle: "short",
                timeStyle: "short",
              })}{" "}
            查询。{taxi ? "仅借用路线形状，车程为模拟值。" : "用时仅供参考，不代表当日路况。"}
            {shapes[index]?.missing ? "部分路段缺失。" : ""}
          </small>
        </details>
      </div>
    </div>
  );
  const planning = phase !== "route";
  return (
    <main className="passage" data-direction={direction} data-night={night} data-phase={phase}>
      <div className="passage-map">
        <MapView
          demo
          direction={direction}
          city={city}
          places={places}
          mode={night ? "business" : "young"}
          mapMode="explore"
          showMiniMap={false}
          routePlaces={places}
          todayRoutes={routes}
          todayFocus={routes[0]?.id}
          selectedPlace={phase === "origin" ? places[0] : null}
          onSelectPlace={(place) => go(place.id === places[0].id ? "origin" : "route")}
          focusNonce={fit}
          zoomCommand={zoom}
        />
      </div>
      <header className="passage-head">
        <button onClick={back} aria-label={planning ? "回到工作台" : "返回行程"}>
          <ArrowLeft size={19} />
        </button>
        <Wordmark onHome={exit} />
        <span>12 月 5 日 · 上海</span>
      </header>
      {!a && !mobile && !planning && waypoints}
      <nav className="passage-tools" aria-label="地图">
        <button aria-label="切换明暗" onClick={() => theme((v) => !v)}>
          {night ? <Sun /> : <Moon />}
        </button>
        <button aria-label="查看全程" onClick={() => refit((v) => v + 1)}>
          <Crosshair />
        </button>
        {!mobile && (
          <>
            <button aria-label="放大" onClick={() => changeZoom((v) => v + 1)}>
              <Plus />
            </button>
            <button aria-label="缩小" onClick={() => changeZoom((v) => v - 1)}>
              <Minus />
            </button>
          </>
        )}
      </nav>
      <section className="passage-panel" aria-label="西岸至张江">
        {mobile && (
          <TodaySheetHandle
            mobile
            summary={{
              title: planning ? places[1].name : "前往" + places[1].name,
              time: ready && !planning ? leave : due,
              status: ready && !planning ? "建议出发" : "下一站",
            }}
          />
        )}
        <div className="passage-body trip-panel-scroll">
          {planning ? (
            <div className="passage-events">
              <small>12 月 5 日　/　周六下午</small>
              {[pair.from, pair.to].map(({ event, place }, i) => (
                <button
                  key={event.id}
                  onClick={() => go(i ? "route" : "origin")}
                  aria-pressed={phase === "origin" ? !i : undefined}
                >
                  <time>
                    {legClock(event.start)} – {legClock(event.end)}
                  </time>
                  <span>
                    {event.title}
                    <small>{place.name}</small>
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
              <button className="passage-go" onClick={() => go("route")}>
                比较通勤方案
                <ArrowRight size={18} />
              </button>
            </div>
          ) : (
            <>
              {(a || mobile) && waypoints}
              {a && summary}
              {transport}
              {!a && summary}
              {a && !mobile && detail}
              {!a && shapes.length > 1 && mobile ? (
                <div className="passage-cycle">
                  <button
                    aria-label="上一条路线"
                    onClick={() => choose((index + shapes.length - 1) % shapes.length)}
                  >
                    <ChevronLeft />
                  </button>
                  <span>
                    路线 {index + 1} / {shapes.length}　{(distance / 1000).toFixed(1)} 公里
                  </span>
                  <button aria-label="下一条路线" onClick={() => choose((index + 1) % shapes.length)}>
                    <ChevronRight />
                  </button>
                </div>
              ) : (
                compare
              )}
              {(!a || mobile) && detail}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
