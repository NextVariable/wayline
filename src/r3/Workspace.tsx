import {waitingForRouteSdk,onRouteSdkReady} from "./sdkRoutes";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  Search,
  Plus,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  CarFront,
  TrainFront,
  Send,
  MapPin,
  Sparkles,
  Info,
  Radio,
  Clock3,
  Check,
  RotateCcw,
  BedDouble,
  CalendarCheck,
  Navigation,
  Minus,
  History,
  Download,
  Sunrise,
  LocateFixed,
  TriangleAlert,
} from "lucide-react";
import { Wordmark } from "../experience/WorkspaceHeader";
import { TravelMap } from "./Map";
import {
  answer,
  analyze,
  night,
  offset,
  train,

  classify,
  type Input,
} from "./assistant";
import {
  calc,
  hm,
  mins,
  modeLabel,
  legs,
  events,
  point,
  queryRoute,
  combine,
  navUrl,
  evidence,
  legFor,
  stops,
  staticTour,
  verdict,
  safeTarget,
  type Key,
  type Leg,
  type Option,
  type Stop,
} from "./journey";
import { TIME_AWARE_PAST_EVENTS } from "../lib/timeAwareCase";
import "./style.css";

type View =
  | "home"
  | "agenda"
  | "trip"
  | "compare"
  | "delay"
  | "why"
  | "chat"
  | "night"
  | "add"
  | "profile"
  | "search"
  | "history"
  | "share"
  | "conflict"
  | "stop";
const today: Leg = "west-zhangjiang";
type Choices = Partial<Record<Leg, Option>>;
type Note = { q: string; a: string; source?:string };
function Step({
  label,
  value,
  set,
  min,
  max,
  step = 5,
  unit = "分钟",
}: {
  label: string;
  value: number;
  set: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}) {
  return (
    <div className="r-step">
      <span>{label}</span>
      <button
        aria-label={"减少" + label}
        disabled={value <= min}
        onClick={() => set(Math.max(min,value - step))}
      >
        <Minus />
      </button>
      <b>
        {value} {unit}
      </b>
      <button
        aria-label={"增加" + label}
        disabled={value >= max}
        onClick={() => set(Math.min(max,value + step))}
      >
        <Plus />
      </button>
    </div>
  );
}
function Row({
  icon,
  children,
  open,
  value,
}: {
  icon?: ReactNode;
  children: ReactNode;
  open: () => void;
  value?: ReactNode;
}) {
  return (
    <button className="r-row" onClick={open}>
      {icon}
      <span>{children}</span>
      {value && <strong>{value}</strong>}
      <ChevronRight />
    </button>
  );
}
function Clock({
  left,
  right,
  title,
  caption,
  warn,
  ride,
}: {
  left: number;
  right: number;
  title: string;
  caption: string;
  warn?: boolean;
  ride?: ReactNode;
}) {
  return (
    <div className="r-clock" key={left + "-" + right}>
      <div>
        <b className={warn ? "amber" : "blue"}>{hm(left)}</b>
        <small>{title}</small>
      </div>
      {ride || <ArrowRight />}
      <div>
        <b>{hm(right)}</b>
        <small>{caption}</small>
      </div>
    </div>
  );
}
function poster() {
  const a = document.createElement("a");
  a.download = "Wayline-Shanghai.svg";
  a.href = URL.createObjectURL(
    new Blob(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 450 600"><rect width="450" height="600" fill="#edf3fc"/><path d="M-60 590 Q 440 330 230 260 T 550 0" fill="none" stroke="#b7dff9" stroke-width="60"/><path d="M75 420 Q 150 210 338 280" stroke-width="3" stroke-dasharray="5 6" stroke="#195aff" fill="none"/><g fill="#195aff" stroke="white" stroke-width="4"><circle cx="75" cy="420" r="10"/><circle cx="338" cy="280" r="10"/></g><g font-family="sans-serif" fill="#10192c"><text x="28" y="50" font-size="18" font-weight="700">Wayline</text><text x="28" y="129" font-size="36" font-weight="700">上海 · 两日</text><text x="30" y="168" font-size="16">2026 年 12 月</text><text x="30" y="550" font-size="17">2 项安排 · 计划回顾</text></g></svg>',
      ],
      { type: "image/svg+xml" },
    ),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function savedPrep() {
  try {
    const n = Number(localStorage.getItem("wl:r3:example:prep"));
    return n >= 5 && n <= 90 && n % 5 === 0 ? n : null;
  } catch {
    return null;
  }
}
export default function Workspace() {
  const [page, setPage] = useState<View>("home"),
    [leg, setLeg] = useState<Leg>(today),
    [dark, setDark] = useState(false),
    [height, setHeight] = useState(0);
  const [all, setAll] = useState<Choices>(() => ({
      [today]: combine([], today)[0],
    })),
    [preview, setPreview] = useState<Option>(),
    [live, setLive] = useState<ChoicesList>({}),
    [state, setState] = useState(""),
    [diagnosis,diagnose]=useState(""),
    [refresh, reload] = useState(0);
  const [sim, setSim] = useState(
      () => new URLSearchParams(location.search).get("traffic") === "8",
    ),
    [delay, setDelay] = useState(0),
    [reserves, setReserves] = useState<Partial<Record<Leg, number>>>({});
  const [prep, setPrep] = useState(() => savedPrep() ?? 45),
    [memory, setMemory] = useState(savedPrep),
    [sleep, setSleep] = useState(8),
    [checkout, setCheckout] = useState(15);
  const model = useRef<AbortController | null>(null);
  const [q, write] = useState(""),
    [dialog, append] = useState<Note[]>([]),
    [follow, adjust] = useState(0);
  const [extra, add] = useState<Stop[]>([]),
    [skipped, skip] = useState<string[]>([]),
    [item, inspect] = useState<Stop>(stops[5]),
    [day, setDay] = useState(0),
    [filter, search] = useState("");
  const [notice, note] = useState(""),
    body = useRef<HTMLDivElement>(null),
    drag = useRef<number | null>(null),
    input = useRef<HTMLInputElement>(null);
  const [from, to] = events(leg),
    chosen = all[leg],
    reserve = reserves[leg] ?? safeTarget(leg),
    options = useMemo(() => {
      const list = combine(live[leg] ?? [], leg);
      return chosen && !list.includes(chosen) ? [...list, chosen] : list;
    }, [leg, live, chosen]);
  const viewed = page === "compare" ? preview ?? options[0] : chosen ?? live[leg]?.[0];
  const agenda = useMemo(
    () =>
      [...stops, ...extra]
        .filter((x) => !skipped.includes(x.id))
        .sort((a, b) => a.day - b.day || a.start - b.start),
    [extra, skipped],
  );
  const conflicts = agenda.flatMap((s, i) =>
    agenda
      .slice(i + 1)
      .filter((b) => b.day === s.day && s.start < b.end && b.start < s.end)
      .map((b) => [s, b]),
  );
  const jam = sim && leg === today && chosen?.mode === "driving" ? 8 : 0;
  const context: Input = {
    leg,
    chosen,
    options,
    reserve,
    start: from.end,
    deadline: to.start,
    now: leg === today ? 965 : from.end,
    agenda,
    delay: follow,
    jam,
    prep,
    sleep,
    checkout,
    all,
  };
  const advice = analyze(context),
    n = night(context),
    travel = (chosen?.mins ?? 0) + jam,
    plan = calc(from.end, to.start, travel, reserve, delay);
  const room=to.start-from.end-travel;
  const spare=room-reserve;
  const limit=room-delay;
  const alternatives=options.map(o=>({o,mins:o.mins+(sim&&leg===today&&o.mode==="driving"?8:0)}))
    .filter(x=>x.mins<travel).sort((a,b)=>a.mins-b.mins);
  const faster=alternatives[0];
  const windowMinutes=Math.max(0,to.end-Math.max(to.start,plan.eta));
  const timedVisit=to.end>to.start&&to.place!=="hotel";
  const boundary=spare>0?"还能留多久？":room>=0?"怎么留够到场时间？":"现在换走法还赶得上吗？";
  const decision=to.end===to.start&&limit<0?"预计赶不上计划时间，请核对车次或调整出发时间":limit>=reserve
    ? (limit===reserve?"刚好留够时间":"还能多留 "+(limit-reserve)+" 分钟")+"，"+hm(to.start-travel-reserve)+" 前走"
    : faster&&limit+travel-faster.mins>=0
    ? "改用"+modeLabel(faster.o)+"，预计 "+hm(from.end+delay+faster.mins)+" 到，"+(limit+travel-faster.mins>=reserve?"能留够时间":"能准时，但预留不足")
    : limit<0?"已查方案都赶不上，先确认"+to.title+"能否推迟":"还能准时到，预留时间会少 "+(reserve-limit)+" 分钟";
  const next = legs.find(
    (l) =>
      events(l)[0].place === to.place &&
      events(l)[0].day === to.day &&
      l !== leg,
  );
  const tip = (l: Leg) => {
    const o = combine(live[l] ?? [], l);
    return (
      "打车约 " +
      o[0].mins +
      " 分钟 · 公交约 " +
      o.find((t) => t.mode === "transit")?.mins +
      " 分钟"
    );
  };
  const go = (v: View) => {
    if (v !== "chat") model.current?.abort();
    if (v === "compare" && page !== "delay" && page !== "chat") adjust(0);
    setPage(v);
    setHeight(v === "chat" || v === "add" ? 1 : 0);
    if (v === "compare") setPreview(chosen);
    if (v === "delay") adjust(delay);
    if (v === "home") adjust(0);
    if (v === "agenda" || v === "trip") setDay(to.day);
  };
  function pick(l: Leg) {
    model.current?.abort();
    setLeg(l);
    setDay(events(l)[1].day);
    setPreview(undefined);
    setDelay(0);
    adjust(0);
    append([]);
    write("");
    go("home");
  }
  function stop(s: Stop) {
    inspect(s);
    go("stop");
  }
  function onPick(k: Key) {
    const s =
      stops.find((x) => x.place === k && x.day === to.day) ??
      stops.find((x) => x.place === k);
    if (s) stop(s);
  }
  useEffect(() => {
    const id = setTimeout(train, 600);
    return () => {
      clearTimeout(id);
      model.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => note(""), 3000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    if (body.current)
      body.current.scrollTop = page === "chat" ? body.current.scrollHeight : 0;
  }, [page, leg, dialog]);
  useEffect(() => {

    const controller = new AbortController();
    let current = true;
    let retryTimer:ReturnType<typeof setTimeout>|undefined;
    // The exhibit may spend the entire initial route budget loading the SDK.
    // Refresh only the active leg once, when that SDK eventually arrives.
    let unsubscribe:(()=>void)|undefined;
    const t = setTimeout(() => {
      if(waitingForRouteSdk())unsubscribe=onRouteSdkReady(()=>reload(v=>v+1));
      controller.abort();
    }, 30000);
    diagnose("");
    setState("正在更新");
    const query = (retry:boolean):Promise<void> => Promise.allSettled(
      (["driving", "transit"] as const).map((mode) =>
        queryRoute(leg, mode, controller.signal),
      ),
    ).then((results) => {
      if (!current) return;
      if (!retry && !controller.signal.aborted && results.every(r =>
          r.status==="rejected" && ["路线请求","高德查询失败","暂无路线","offline"].includes(r.reason?.message))) {
        retryTimer=setTimeout(()=>{if(current&&!controller.signal.aborted)void query(true)},1500);
      } else clearTimeout(t);
      const rows = results.flatMap((r) =>
        r.status === "fulfilled" ? r.value : [],
      );
      if(new URLSearchParams(location.search).get("diagnostics")==="1"){
        const failed=results.map((r,i)=>(i?"公交":"驾车")+" · "+(r.status==="fulfilled"?"成功":
          String(r.reason?.message??"").match(/^[A-Z_]{4,42}$|^[一-龥]{2,10}$|^no route$|^offline$|^wrong leg$/)?.[0]??"请求失败"));
        const traces=(performance.getEntriesByType("resource") as PerformanceResourceTiming[]).flatMap(entry=>{
          const u=new URL(entry.name);
          if(u.origin!==location.origin||!/^\/_AMapService\/(?:v[0-9]+\/direction|route)\//.test(u.pathname))return [];
          return [u.pathname.split("/").slice(2,4).join("/")+" "+entry.responseStatus+
            " "+(entry.serverTiming??[]).map(t=>t.name).filter(n=>/^wl-[a-z0-9-]+$/.test(n)).join(",")];
        }).slice(-4);
        diagnose([...failed,...traces].join(" · "));
      }
      setState(
        results.every((r) => r.status === "fulfilled")
          ? "已更新"
          : rows.length
            ? "部分未更新"
            : "未更新，保留原方案",
      );
      if (rows.length) {
        setLive((v) => ({ ...v, [leg]: rows }));
        // Preserve the selected mode as the real route replaces its estimate.
        const match = (previous?: Option) => previous
          ? rows.find(o=>o.mode===previous.mode && o.shape?.index===(previous.shape?.index??0))
            ?? rows.find(o=>o.mode===previous.mode) ?? previous
          : undefined;
        setAll(a=>({...a,[leg]:match(a[leg])}));
        setPreview(match);
      }
    });
    void query(false);
    return () => {
      current = false;
      clearTimeout(retryTimer);
      unsubscribe?.();
      clearTimeout(t);
      controller.abort();
    };
  }, [leg, refresh]);
  useEffect(() => {
    function back(e: KeyboardEvent) {
      if (e.key === "Escape") {
        model.current?.abort();
        setPage("home");
        setHeight(0);
        adjust(0);
      }
    }
    window.addEventListener("keydown", back);
    return () => window.removeEventListener("keydown", back);
  }, []);
  function ask(s: string) {
    const text = s.trim();
    if (!text) return;
    model.current?.abort();
    const ctrl = new AbortController();
    model.current = ctrl;
    if(chosen&&timedVisit&&/^(?:现在|赶过去|过去)?还?能(?:待|参加)多久[？?]?$/.test(text)){
      const eta=from.end+follow+travel;
      const left=Math.max(0,to.end-Math.max(to.start,eta));
      const a=hm(from.end+follow)+" 走，单程 "+travel+" 分钟，预计 "+hm(eta)+" 到。"+to.title+" 在 "+hm(to.end)+" 结束，"+(left?"最多能参加 "+left+" 分钟。":"抵达时已经结束。");
      append(old=>[...old.slice(-11),{q:text,a,source:"按示例行程试算"}]);write("");go("chat");return;
    }
    const intent = classify(text),
      a = answer(text, context, intent),
      delta = offset(text, context.start);
    // Keep computed arrival times and exact itinerary answers authoritative.
    if (a.startsWith("若 ") || (!a.startsWith("我只了解") && (
      ["leave","later","compare","schedule","night","risk","ticket","why"].includes(intent)
      || /换乘|几号线|时间冲突|撞车|重叠/.test(text)
    ) && !/给我建议|怎么安排更从容|给我一个备选计划/.test(text))) {
      append(old=>[...old.slice(-11),{q:text,a,source:"Wayline · 行程计算"}]);
      write("");
      go("chat");
      if (a.startsWith("若 ") && delta !== null) adjust(delta);
      return;
    }
    const turn: Note = { q:text, a:"正在分析这段行程…", source:"DeepSeek" };
    append(old=>[...old.slice(-11),turn]);
    const settle=(source:string,value=a)=>append(old=>old.map(t=>t===turn?{q:text,a:value,source}:t));
    const cancel=()=>settle("本地估算");
    ctrl.signal.addEventListener("abort",cancel,{once:true});
    const timer=setTimeout(()=>ctrl.abort(),25000);
    const duration=(mode:"driving"|"transit")=>options.find(o=>o.mode===mode)?.mins??0;
    void fetch("/api/wayline/ask",{
      method:"POST",headers:{"Content-Type":"application/json"},signal:ctrl.signal,
      body:JSON.stringify({q:text,leg,drive:duration("driving"),metro:duration("transit"),reserve,mode:chosen?.mode??"driving",jam,live:state==="已更新"})
    }).then(async r=>{
      const data=await r.json();
      if(ctrl.signal.aborted)return;
      if(r.ok&&data.source==="DeepSeek"&&data.answer)settle("DeepSeek · 示例行程",data.answer);
      else settle(data.code==="daily_limit"?"今日额度已用完 · 本地估算":"云端暂不可用 · 本地估算");
    }).catch(()=>{if(!ctrl.signal.aborted)settle("云端暂不可用 · 本地估算")})
      .finally(()=>{clearTimeout(timer);ctrl.signal.removeEventListener("abort",cancel)});
    write("");
    go("chat");
    if (a.startsWith("若 ") && delta !== null) adjust(delta);
  }
  function save(value: number | null) {
    try {
      if (value === null) localStorage.removeItem("wl:r3:example:prep");
      else localStorage.setItem("wl:r3:example:prep", String(value));
      setMemory(value);
      note(value ? "已记住准备时间" : "已删除，恢复示例默认值");
      if (!value) setPrep(45);
    } catch {
      note("浏览器未允许保存，仅本次使用");
    }
  }
  function heading(
    label: string,
    title: string,
    sub: string,
    back: View = "home",
  ) {
    return (
      <>
        <button className="r-back" onClick={() => go(back)}>
          <ArrowLeft />
          {label}
        </button>
        <h1>{title}</h1>
        <p>{sub}</p>
      </>
    );
  }
  const action = (
    label: string,
    act: () => void,
    second?: string,
    alt?: () => void,
  ) => (
    <div className="r-actions">
      {second && <button onClick={alt}>{second}</button>}
      <button className="primary" onClick={act}>
        {label}
      </button>
    </div>
  );
  const summary = (o: Option) => {
    if(o.mode==="driving")return (o.meters/1000).toFixed(1)+" 公里";
    const services=o.shape?.segments.flatMap(part=>part.line?[part.line]:[]) ?? [];
    const lines=(services.length?services:o.via.filter(v=>/号线|路$|快线/.test(v)).map(v=>v.split(" · ").at(-1)!))
      .map(line=>line.replace(/[（(].*$/,"").replace(/^地铁/,""));
    return <span className="r-lines">{lines.length>0 && <span>{lines.join(" → ")}</span>}{!!o.walk && <span>步行 {o.walk} 米</span>}{!lines.length&&!o.walk&&"查看乘车详情"}</span>;
  };
  const main = (
    <>
      <div className="r-kicker">
        <button onClick={() => go("agenda")}>
          <CalendarDays />
          示例行程 ·{" "}
          {point(to.place).city}{leg===today?" · 16:05":""}
        </button>
        <button onClick={() => go("agenda")}>
          12月{to.day ? "6日 周日" : "5日 周六"} <ChevronDown />
        </button>
      </div>
      <h1>{point(to.place).label}</h1>
      <p>
        {hm(to.start)} {to.title} · 从
        {point(from.place).label}出发
      </p>
      {chosen ? (
        <button
          className="r-clock-button"
          aria-label={
            "比较这段交通，" +
            hm(plan.latest) +
            " 出发，" +
            hm(to.start - reserve) +
            " 抵达"
          }
          onClick={() => go("compare")}
        >
          <Clock
            left={plan.latest}
            right={to.start - reserve}
            title={plan.slack < 0 ? "需提前离场" : "最晚出发"}
            caption="目标抵达"
            ride={<span className="r-ride">{chosen.mode==="driving"?<CarFront/>:<TrainFront/>}{chosen.mode==="driving"?"打车":"公交"} {travel} 分钟</span>}
            warn={plan.slack < 0}
          />
        </button>
      ) : (
        <button className="r-est" onClick={() => go("compare")}>
          {tip(leg)}
          <ArrowRight />
        </button>
      )}
      {conflicts.length > 0 && (
        <Row icon={<TriangleAlert />} open={() => go("conflict")}>
          有 {conflicts.length} 处时间重叠，请确认
        </Row>
      )}
      <button
        className={"r-tip " + advice.tone}
        onClick={() => go(chosen ? "why" : "compare")}
      >
        {advice.tone==="green"?<Check/>:chosen?<TriangleAlert/>:<Info/>}
        <span>
          <b>{advice.headline}</b>
          <small>{advice.detail}</small>
        </span>
        <ChevronRight />
      </button>
      <button className="r-provenance" onClick={()=>go(chosen?"why":"compare")}>
        <span>{chosen?evidence(chosen):"选择交通方式"}{state&&state!=="已更新"?" · "+state:""}{jam?" · 模拟拥堵":""}</span>
        <Info/>
      </button>
      {diagnosis&&<p role="status" style={{overflowWrap:"anywhere"}}>{diagnosis}</p>}
      <div className="r-decisions">
      <button
        className="primary"
        onClick={() => {
          if (!chosen) go("compare");
          else {
            go("delay");
          }
        }}
      >
        {chosen ? boundary : "比较交通方式"}
        <Clock3 />
      </button>
      <button
        className="r-link"
        onClick={() => (leg === today ? go("agenda") : pick(today))}
      >
        {leg === today ? "全天安排" : "回到当前一程"}
      </button>
      </div>
      {next ? (
        <button className="r-next" onClick={() => pick(next)}>
          <span>
            下一程 ·{' '}
            {point(events(next)[1].place).label.replace("虹桥中心酒店", "酒店")}
          </span>
          <b>
            {all[next]
              ? modeLabel(all[next]!) + " " + all[next]!.mins + " 分钟"
              : tip(next)}
          </b><ChevronRight/>
        </button>
      ) : (
        <Row open={() => go("trip")} icon={<CalendarCheck />}>
          苏州 ⇄ 上海 · 两日行程
        </Row>
      )}
      <section className="r-ref">

        {leg === today && chosen?.mode === "driving" && (
          <Row
            icon={<Clock3 />}
            open={() => setSim((s) => !s)}
            value={sim ? "关闭" : "＋8 分钟"}
          >
            模拟拥堵
          </Row>
        )}
        <Row icon={<Sunrise />} open={() => go("night")}>
          明早几点出发？
        </Row>

        <Row icon={<History />} open={() => go("profile")}>
          偏好与回顾
        </Row>
      </section>
    </>
  );
  const compareStart = from.end + follow;
  const compare = (
    <>
      {heading(
        "返回行程",
        "怎么去" + point(to.place).label + "？",
        (follow ? "推演 · " : "") +
          hm(compareStart) +
          " 出发 · " +
          hm(to.start) +
          " 开始 · 提前 " +
          reserve +
          " 分钟到场",
      )}
      <Step
        value={reserve}
        set={(v) => setReserves((r) => ({ ...r, [leg]: v }))}
        min={0}
        max={45}
        label="预留时间"
      />
      {options.map((o, i) => {
        const f = calc(
          compareStart,
          to.start,
          o.mins + (sim && leg === today && o.mode === "driving" ? 8 : 0),
          reserve,
        );
        const curr = preview === o;
        return (
          <button
            key={i}
            aria-pressed={curr}
            className={"r-option " + (curr ? "active" : "")}
            onClick={() => setPreview(o)}
          >
            {o.mode === "driving" ? <CarFront /> : <TrainFront />}
            <span>
              <b>
                {modeLabel(o)} · {o.mins} 分钟
                {f.eta > compareStart + o.mins ? " + 8 分钟模拟" : ""}
              </b>
              <small>
                {summary(o)}
              </small>
            </span>
            <span>
              <b>{hm(f.eta)} 到</b>
              <small className={f.slack < 0 ? "amber" : "green"}>
                {f.margin>=0&&f.slack<0?"少留 "+-f.slack+" 分钟":verdict(f.margin)}
              </small>
            </span>
          </button>
        );
      })}
      {preview && (
        <>
          <details key={leg+preview.mode+preview.mins} className="r-directions">
          <summary>{preview.mode==="driving"?"逐段导航":"步行与换乘详情"}</summary>
          <p className="r-path">
            {preview.via.join(preview.mode === "driving" ? " → " : "\n") ||
              "详见高德地图"}
          </p>
          </details>
          <p className="r-updated">{evidence(preview)}</p>
        </>
      )}
      {preview?.stages?.map((s, i) =>
        s.via.length > 0 ? (
          <details key={i}>
            <summary>
              {s.name} 上车 · {s.via.length + 1} 站
            </summary>
            <p>
              {s.via.join(" → ")} → {preview.stages?.[i + 1].name}
            </p>
          </details>
        ) : null,
      )}
      {follow !== 0 && (
        <button className="r-link" onClick={() => adjust(0)}>
          退出推演，恢复 {hm(from.end)} 出发
        </button>
      )}
      {(
        <Row
          open={() => reload((x) => x + 1)}
          icon={<RotateCcw />}
          value={state}
        >
          重新查询
        </Row>
      )}
      {chosen && (
        <button
          className="r-link"
          onClick={() => {
            setAll((a) => ({ ...a, [leg]: undefined }));
            go("home");
          }}
        >
          清除本程选择
        </button>
      )}
    </>
  );
  const consequence =
    plan.margin < 0
      ? "将晚到 " + -plan.margin + " 分钟"
      : plan.slack < 0
        ? "能赶上，预留少 " + -plan.slack + " 分钟"
        : "能赶上，还多 " + plan.slack + " 分钟";
  const whatIf = (
    <>
      {heading(
        "问 Wayline",
        consequence,
        "假设 " + hm(from.end) + " 散场改到 " + hm(plan.leave) + " · 未保存",
      )}
      <Clock
        left={plan.leave}
        right={plan.eta}
        title="假设出发"
        caption="预计抵达"
        warn={plan.slack < 0}
      />
      <div className="r-next">
        <span>{hm(to.start)} 开始</span>
        <b className={plan.margin < 0 ? "amber" : "green"}>
          {verdict(plan.margin)}
        </b>
      </div>
      {timedVisit&&<div className="r-next"><span>{to.title} · {hm(to.end)} 结束</span>
        <b>{windowMinutes?"最多可参加 "+windowMinutes+" 分钟":"抵达时已结束"}</b></div>}
      <Step
        label={"从 "+hm(from.end)+" 起再留"}
        value={delay}
        set={(v) => {
          setDelay(v);
          adjust(v);
        }}
        min={0}
        max={90}
      />
      <button className={"r-tip "+(plan.slack<0?"warn":"green")} onClick={() => go("agenda")}>
        {plan.slack<0?<TriangleAlert/>:<Check/>}
        <span>
          <b>{decision}</b>
          <small>
            {"按当前路程估算，只试算到"+point(to.place).label+"这一段。查看全天安排"}
          </small>
        </span>
      </button>
      {action(
        "比较其他走法",
        () => go("compare"),
        "退出推演",
        () => go("home"),
      )}
      {leg === today && chosen?.mode === "driving" && (
        <Row
          icon={<Clock3 />}
          open={() => setSim((s) => !s)}
          value={sim ? "关闭" : "＋8 分钟"}
        >
          模拟拥堵
        </Row>
      )}
    </>
  );
  const why = (
    <>
      {heading(
        "问 Wayline",
        jam ? "为什么要提前 8 分钟？" : "出发时间怎么算？",
        point(from.place).label + " → " + point(to.place).label,
      )}
      {chosen && (
        <>
          <div className="r-bars">
            {[0, ...(jam ? [jam] : [])].map((t) => (
              <div key={t}>
                <span>{t ? "模拟" : "原用时"}</span>
                <i
                  style={{ width: (chosen.mins / (travel || 1)) * 59 + "%" }}
                />
                {t > 0 && <i style={{ width: (t / travel) * 59 + "%" }} />}
                <b>{chosen.mins + t} 分</b>
              </div>
            ))}
          </div>
          <Row open={() => stop(to)} icon={<CalendarDays />}>
            {hm(to.start)} {to.title}
          </Row>
          <Row open={() => go("compare")} icon={<Clock3 />}>
            {hm(plan.latest)} 前出发{" "}
            <small>
              路上 {travel} 分钟，另留 {reserve} 分钟。
            </small>
          </Row>
        </>
      )}
      <p>
        {chosen ? evidence(chosen) + "。" : "请先选择交通方式。"}
        {jam ? "额外 8 分钟为模拟。" : ""}
        {!chosen?.shape ? "当前为历史估时，未取得轨迹时只标注站点。" : ""}
        估时以{point(from.place).label}为起点，实际用时随路况变化。
      </p>
      {leg === today && chosen?.mode === "driving" && (
        <Row open={() => setSim(!sim)} value={sim ? "关闭" : "开启"}>
          模拟拥堵 8 分钟
        </Row>
      )}
      {action(
        "比较交通",
        () => go("compare"),
        "返回地图",
        () => go("home"),
      )}
    </>
  );
  const agendaList = (
    <>
      {heading(
        "返回地图",
        page === "trip" ? "苏州 ⇄ 上海" : "全天安排",
        "12月5日至6日 · 两天一晚",
      )}
      <div className="r-tabs">
        {["12月5日 周六", "12月6日 周日"].map((s, i) => (
          <button
            key={i}
            aria-pressed={day === i}
            className={day === i ? "active" : ""}
            onClick={() => {
              setDay(i);
              setLeg(i ? "hotel-ckgsb" : today);
              append([]);
              adjust(0);
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {conflicts.length > 0 && (
        <Row icon={<TriangleAlert />} open={() => go("conflict")}>
          查看时间冲突
        </Row>
      )}
      {agenda
        .filter((s) => s.day === day)
        .map((s) => {
          const link = legs.find((l) => events(l)[1] === s);
          return (
            <div key={s.id} className="r-it">
              {link && (
                <button
                  className="r-hop"
                  onClick={() => {
                    pick(link);
                    setPreview(all[link]);
                    setPage("compare");
                  }}
                >
                  {all[link]
                    ? modeLabel(all[link]!) + " " + all[link]!.mins + " 分钟"
                    : tip(link)}
                  <ChevronRight />
                </button>
              )}
              <button
                className={"r-line " + (s === to ? "current" : "")}
                onClick={() => stop(s)}
              >
                <time>{hm(s.start)}</time>
                <i />
                <span>
                  {s.title}
                  <small>
                    {point(s.place).label}
                    {s.start !== s.end ? " · 至 " + hm(s.end) : ""}
                  </small>
                </span>
              </button>
            </div>
          );
        })}
      {action(
        "添加安排",
        () => go("add"),
        "回到当前一程",
        () => pick(today),
      )}
    </>
  );
  const chat = (
    <>
      {heading(
        "返回地图",
        "问 Wayline",
        point(from.place).label +
          " → " +
          point(to.place).label +
          " · 示例行程",
      )}
      <button className={"r-tip " + advice.tone} onClick={() => go("why")}>
        {advice.tone==="green"?<Check/>:chosen?<TriangleAlert/>:<Info/>}
        <span>
          <b>{advice.headline}</b>
          <small>{advice.detail}</small>
        </span>
      </button>
      <p style={{fontSize:12,color:"var(--muted)"}}>时间由 Wayline 计算，出行建议由 DeepSeek 提供。请勿输入个人信息。</p>
      {dialog.map((d, i) => (
        <div className="r-talk" key={i}>
          <b>{d.q}</b>
          <p>{d.a}</p><small role="status">{d.source}</small>
        </div>
      ))}
      <div className="r-suggest">
        {([
          chosen?.mode==="transit"?"换打车呢？":"换地铁呢？",
          ...(room>0?["晚走 "+Math.min(90,Math.max(1,spare>0?spare:room))+" 分钟呢？"]:["几点出发？"]),
          timedVisit&&chosen?"赶过去还能待多久？":"今天哪段时间最紧？",
          ...(dialog.length?["为什么？"]:[]),
        ]
        ).map((t) => (
          <button key={t} onClick={() => ask(t)}>
            {t}
          </button>
        ))}
      </div>
      <Row icon={<TrainFront />} open={() => go("compare")}>
        比较交通
      </Row>
      <Row icon={<Sunrise />} open={() => go("night")}>
        调整明早的准备时间
      </Row>
      {dialog.length > 0 && (
        <button
          className="r-link"
          onClick={() => {
            append([]);
            adjust(0);
          }}
        >
          清空本段对话
        </button>
      )}
    </>
  );
  const evening = (
    <>
      {heading(
        "问 Wayline",
        "明早 " + hm(n.depart) + " 出门",
        "从酒店到长江商学院 · 10:00 开课",
      )}
      <Clock
        left={n.bed % 1440}
        right={n.up}
        title="今晚入睡"
        caption="明早起床"
      />
      <p>
        按{n.confirmed ? "已选交通" : "打车估算"} {n.minutes} 分钟，提前 15
        分钟到场。只在这里建议，不添加日程或闹钟。
      </p>
      <Step
        label="睡眠"
        min={5}
        max={10}
        step={1}
        unit="小时"
        value={sleep}
        set={setSleep}
      />
      <Step label="起床后准备" min={5} max={90} value={prep} set={setPrep} />
      <Step label="退房" min={5} max={45} value={checkout} set={setCheckout} />
      {action(
        "查看这段路",
        () => pick("hotel-ckgsb"),
        "返回地图",
        () => go("home"),
      )}
      {prep !== memory && (
        <button className="r-link" onClick={() => save(prep)}>
          在本机记住准备 {prep} 分钟
        </button>
      )}
    </>
  );
  const addForm = (
    <>
      {heading("返回地图", "添加安排", "仅用于这次体验，不写入你的日历。")}
      <form
        className="r-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget),
            val = (k: string) => String(data.get(k));
          const s: Stop = {
            title: val("title").trim(),
            day: Number(val("day")),
            start: mins(val("begin")),
            end: mins(val("end")),
            place: val("place") as Key,
            id: "extra" + extra.length,
          };
          if (!s.title || s.start >= s.end) {
            note("请填写名称，并让结束时间晚于开始时间");
            return;
          }
          const conflict = agenda.some(
            (a) => a.day === s.day && a.end > s.start && a.start < s.end,
          );
          add((x) => [...x, s]);
          setPage(conflict ? "conflict" : "agenda");
          setDay(s.day);
          setHeight(0);
          if (!conflict) note("已加入这次体验");
        }}
      >
        <label>
          安排
          <input
            name="title"
            required
            maxLength={50}
            placeholder="如 客户会面"
          />
        </label>
        <label>
          日期
          <select name="day" defaultValue={day}>
            <option value={0}>12 月 5 日</option>
            <option value={1}>12 月 6 日</option>
          </select>
        </label>
        <label>
          行程地点
          <select name="place" defaultValue={to.place}>
            {Array.from(new Set(stops.map((s) => s.place))).map((p) => (
              <option key={p} value={p}>
                {point(p).name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <label>
            开始
            <input name="begin" type="time" required defaultValue="17:30" />
          </label>
          <label>
            结束
            <input name="end" type="time" required defaultValue="18:00" />
          </label>
        </div>
        <button className="primary">检查后加入</button>
      </form>
    </>
  );
  const profiles = (
    <>
      {heading("返回地图", "我的 Wayline", "苏沪两日 · 示例空间")}
      <Row
        icon={<Sunrise />}
        open={() => go("night")}
        value={memory ? memory + " 分钟" : "未记住"}
      >
        明早准备时间
      </Row>
      {memory && (
        <button className="r-link" onClick={() => save(null)}>
          删除这条记忆
        </button>
      )}
      <Row icon={<History />} open={() => go("history")}>
        行程回顾
      </Row>
      <Row icon={<Search />} open={() => go("search")}>
        搜索安排
      </Row>
      <Row icon={<Plus />} open={() => go("add")}>
        添加安排
      </Row>
      <Row icon={<CalendarDays />} open={() => go("trip")}>
        整趟行程
      </Row>
      <Row
        icon={<LocateFixed />}
        open={() => setDark(!dark)}
        value={dark ? "深色" : "浅色"}
      >
        切换外观
      </Row>
      <h3>再聊十分钟，还赶得上下一场吗？</h3>
      <p>
        Wayline 是你的个人商务出行智能体。它从你希望到场的时间往回算，帮你决定何时动身。试试从西岸去张江，切换驾车和公交地铁，看看还能在上一场多留多久。
      </p>
      <h3>这份示例用了哪些数据？</h3>
      <p>
        这里使用模拟日程，未连接你的日历或邮件。定位需手动开启，仅用于地图显示。你确认记住的准备时间会保存在本机。问答可能由 DeepSeek 提供，请勿输入个人信息。
      </p>
      {!staticTour && (
        <a href="/" className="r-link">
          返回原工作台与账号设置
        </a>
      )}
    </>
  );
  const history = (
    <>
      {heading(
        "我的 Wayline",
        "上海 · 两日",
        "2026 年 12 月 1 — 2 日 · 计划回顾",
        "profile",
      )}
      {TIME_AWARE_PAST_EVENTS.map(([, date, t, , k, label]) => (
        <div key={date} className="r-archive">
          <small>
            {date.slice(5).replace("-", " / ")} · {t}
          </small>
          <h3>{label}</h3>
          <p>{point(k).name}</p>
        </div>
      ))}
      <p>来自历史计划，尚未确认到访。</p>
      {action("预览分享图", () => go("share"))}
    </>
  );
  const conflict = (
    <>
      {heading(
        "全部安排",
        "这两项都要参加吗？",
        "你确认前，保留原来的交通选择。",
        "agenda",
      )}
      {conflicts.map(([a, b]) => (
        <div key={a.id + "-" + b.id}>
          {[a, b].map((s) => (
            <Row key={s.id} open={() => stop(s)} icon={<CalendarDays />}>
              {s.title}
              <small>
                {hm(s.start)} — {hm(s.end)} · {point(s.place).label}
              </small>
            </Row>
          ))}
          {[a, b]
            .filter((s) => s.id.startsWith("extra"))
            .map((s) => (
              <button
                key={s.id}
                className="r-link"
                onClick={() => {
                  skip((v) => [...v, s.id]);
                  go("agenda");
                }}
              >
                移除新增的「{s.title}」
              </button>
            ))}
        </div>
      ))}
      {action("先保留两项", () => go("agenda"))}
    </>
  );
  const views: Record<View, ReactNode> = {
    home: main,
    compare,
    delay: whatIf,
    why,
    trip: agendaList,
    agenda: agendaList,
    chat,
    night: evening,
    profile: profiles,
    add: addForm,
    history,
    conflict,
    share: (
      <>
        {heading(
          "行程回顾",
          "分享预览",
          "仅含城市、月份与安排数量。",
          "history",
        )}
        <div className="r-poster">
          Wayline<h1>上海 · 两日</h1>2026 年 12 月
          <small>2 项安排 · 计划回顾</small>
        </div>
        <button className="primary" onClick={poster}>
          <Download />
          保存分享图
        </button>
      </>
    ),
    search: (
      <>
        {heading("返回地图", "找一项安排", "搜索这两天的地点、车次和活动")}
        <input
          className="r-query"
          aria-label="搜索"
          placeholder="输入地点或活动"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
        {agenda
          .filter((s) =>
            (s.title + point(s.place).name)
              .toLowerCase()
              .includes(filter.toLowerCase()),
          )
          .map((s) => (
            <Row key={s.id} open={() => stop(s)} value={hm(s.start)}>
              {s.title}
            </Row>
          ))}
        {!agenda.some((s) =>
          (s.title + point(s.place).name)
            .toLowerCase()
            .includes(filter.toLowerCase()),
        ) && <p>没有找到相关安排</p>}
      </>
    ),
    stop: (
      <>
        {heading(
          "全部安排",
          item.title,
          "12月" +
            (item.day + 5) +
            "日 · " +
            hm(item.start) +
            (item.start !== item.end ? " — " + hm(item.end) : ""),
          "agenda",
        )}
        <h3>{point(item.place).name}</h3>
        <p>{point(item.place).address}</p>
        {legFor(item) && action("查看相关路段", () => pick(legFor(item)!))}
        {item.id.startsWith("extra") && (
          <button
            className="r-link"
            onClick={() => {
              skip((v) => [...v, item.id]);
              go("agenda");
            }}
          >
            移除本次添加
          </button>
        )}
        {item.place === "hotel" && (
          <Row open={() => go("night")} icon={<BedDouble />}>
            查看作息建议
          </Row>
        )}
        <button className="r-link" onClick={() => go("home")}>
          返回地图
        </button>
      </>
    ),
  };
  return (
    <main
      className={
        "r3 " +
        (dark ? "dark " : "") +
        (height === 1 ? "raised" : height === -1 ? "lowered" : "")
      }
      lang="zh-CN"
    >
      <aside className="r-sheet">
        <header>
          <Wordmark onHome={() => pick(today)} />
          <button aria-label="搜索安排" onClick={() => go("search")}>
            <Search />
          </button>
          <button aria-label="添加安排" onClick={() => go("add")}>
            <Plus />
          </button>
          <button
            className="r-avatar"
            aria-label="我的偏好"
            onClick={() => go("profile")}
          >
            F
          </button>
        </header>
        <button
          aria-label="调整面板高度"
          className="r-handle"
          onPointerDown={(e) => {
            drag.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onPointerUp={(e) => {
            if (drag.current === null) return;
            const dist = drag.current - e.clientY;
            drag.current = null;
            setHeight((v) =>
              Math.abs(dist) < 16
                ? v === 1
                  ? 0
                  : 1
                : Math.max(-1, Math.min(1, v + Math.sign(dist))),
            );
          }}
          onClick={(e) => {
            if (!e.detail) setHeight((v) => (v === 1 ? 0 : 1));
          }}
        >
          <i />
        </button>
        <div className="r-body" ref={body}>
          <div className="r-in" data-view={page} key={page + leg}>
            {views[page]}
          </div>
        </div>
        {page === "compare" && (
          <div className="r-confirm">
            {" "}
            {preview && preview !== chosen
              ? action(
                  follow ? "只采用路线" : "采用这条路线",
                  () => {
                    setAll((a) => ({ ...a, [leg]: preview }));
                    go("home");
                    note("已更新这段行程");
                  },
                  "取消",
                  () => go("home"),
                )
              : chosen && (
                  <a
                    className="primary"
                    href={navUrl(leg, chosen.mode)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Navigation />
                    在高德查看路线
                  </a>
                )}
          </div>
        )}
        {notice && (
          <div className="r-toast" role="status">
            {notice}
          </div>
        )}
        {page !== "add" && page !== "compare" && (
          <form
            className="r-ask"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) ask(q);
              else go("chat");
            }}
          >
            <button
              aria-label="打开助手"
              type="button"
              onClick={() => go("chat")}
            >
              <Sparkles />
            </button>
            <input
              ref={input}
              value={q}
              onChange={(e) => write(e.target.value)}
              onFocus={() => {
                if (page !== "chat") go("chat");
              }}
              placeholder="问这段行程…"
              maxLength={180}
              aria-label="问这段行程"
            />
            <button aria-label="发送">
              <Send />
            </button>
          </form>
        )}
      </aside>
      <TravelMap
        leg={leg}
        choice={viewed}
        alternatives={options}
        inspectRoute={(option) => {
          go("compare");
          setPreview(option);
        }}
        focus={["delay", "compare", "why"].includes(page)}
        region={page === "trip"}
        dark={dark}
        toggle={() => setDark((v) => !v)}
        onPick={onPick}
        jam={viewed?.mode === "driving" && sim && leg === today ? 8 : 0}
        detail={() => {
          if (page === "compare") setHeight(1);
          else go("compare");
        }}
        all={(whole) => go(whole ? "trip" : "home")}
      />
      <button
        className="r-mobileF r-avatar"
        aria-label="个人偏好"
        onClick={() => go("profile")}
      >
        F
      </button>
    </main>
  );
}
type ChoicesList = Partial<Record<Leg, Option[]>>;
