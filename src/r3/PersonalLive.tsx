import {StyleCheck} from "./StyleCheck";
import {arrivalTime} from "./arrivalTime";
import {MapConnection} from "./MapConnection";
import {ProviderCheck,Choices,Readiness,Explain,BreakPlan,Resolve} from "./DecisionPanels";
import {isSite,readPad,readPref,routesAvailable,setPref,timing,offsetLabel} from "./decisions";
import {useOwnerImport} from "./PersonalImport";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Search,
  BriefcaseBusiness,
  Plus,
  CarFront,
  TrainFront,
  Navigation,
  ArrowUpRight,
  ChevronRight,
  ArrowLeft,
  Sparkles,
  Send,
  RotateCcw,
  History,
  Layers, ArrowRight, ChevronDown, MapPin, Info,
  Settings2,
} from "lucide-react";
import { Wordmark } from "../experience/WorkspaceHeader";
import { callAiCopilot, fetchAiStatus, type AiStatus } from "../lib/aiClient";
import type { CopilotContext } from "../lib/aiContext";
import type { CalendarEntry } from "../lib/calendarEvents";
import type { Mailbox } from "../lib/useTripMailbox";
import type { GoogleCalendarStatus } from "../lib/useGoogleCalendar";
import { bookingPlaceKey, useBookingPlaces } from "../lib/useBookingPlaces";
import { wgsToGcj } from "../lib/trackCoordinates";
import {
  amap,
  clock,
  coord,
  conflicts,
  dayOf,
  queryLive,
  upcoming,
  type Visit,
  type Coord,
  type Travel,
} from "./personalAgenda";
import LiveMap from "./LiveMap";
import "./style.css";
import "./live.css";

import {Atlas, Welcome, type Page} from "./Atlas";
import type { BusinessTrip } from "../lib/businessTrips";
import "./atlas.css";

export type Props = {
  home:string;
  resolve:(id:string,place:NonNullable<CalendarEntry["place"]>)=>void;
  initial:string;
  planned:BusinessTrip[];
  past:BusinessTrip[];
  preferences:()=>void;
  entries: CalendarEntry[];
  today: string;
  owner: string;
  mail?: Mailbox;
  calendar: GoogleCalendarStatus | null;
  account: string;
  sync: string;
  cities: string[];
  context: CopilotContext;
  calendarError: boolean;
  now: number;
  day?: string;
  dark: boolean;
  onDay: (day: string) => void;
  signin: () => void;
  accountPage: () => void;
  sources: () => void;
  add: () => void;
  trips: () => void;
  settings: () => void;
  search: () => void;
  history: () => void;
  refresh: () => Promise<void>;
};
type Result = Awaited<ReturnType<typeof queryLive>>;
type Transfer = {
  key: string;
  mode: Travel;
  response?: Result;
  error?: boolean;
  index: number;
};
const modes = { driving: "驾车", transit: "公交地铁" };
const time = (ms: number) => clock(new Date(ms).toISOString());
const synced = (at?: number | null) =>
  at
    ? "上次同步 " +
      new Date(at).toLocaleString("zh-CN", {
        timeZone: "Asia/Shanghai",
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "等待首次同步";
const displayDay = (key: string, today: string) => {
  const d = new Date(key);
  return (
    (key === today
      ? "今天 · "
      : Date.parse(key) - Date.parse(today) === 86400000
        ? "明天 · "
        : "") +
    (d.getUTCMonth() + 1) +
    " 月 " +
    d.getUTCDate() +
    " 日 周" +
    "日一二三四五六"[d.getUTCDay()]
  );
};

export default function PersonalLive(props: Props) {
  const archive=useOwnerImport(props);
  const p={...props,entries:archive.entries,planned:archive.planned};
  const [preview,choose]=useState("");
  const [pendingMode,fetching]=useState<Travel>();
  const [failMode,failed]=useState<Travel>();
  const [remember,setRemember]=useState(()=>readPad(p.owner));
  const [memoError,memoFail]=useState(false);
  const stored=useRef(new Map<string,Transfer>());
  const [oldTime,prior]=useState<number>();
  const [detail,see]=useState(false);
  const [dragY,slide]=useState<number>();
  const sheet=useRef<HTMLElement>(null);
  const [lens,scope]=useState(false);

  const [dark, setDark] = useState(()=>sessionStorage.getItem("wayline.theme."+p.owner)==="night");
  const [page,go]=useState<Page>();
  const seen="wayline.intro."+p.owner;
  const [welcome,intro]=useState(()=>sessionStorage.getItem(seen)!=="yes");
  const done=()=>{sessionStorage.setItem(seen,"yes");intro(false)};
  const [delay,simulate]=useState(false);
  const [expanded,expand]=useState(false);
  const agenda=useRef<HTMLDivElement>(null);
  const [panel, show] = useState<"day" | "settings" | "ask">("day");
  const [height, resize] = useState(0);
  const drag = useRef<number | null>(null);
  const [focus, pick] = useState("");
  const [position, locate] = useState<Coord>();
  useEffect(() => {
    if (!position) return;
    const until=Date.now()+300000;
    const expire=()=>{
      if(Date.now()<until)return;
      locate(undefined);
      gps(false);
      warn("位置已过期，请重新定位。");
    };
    const timer=setTimeout(expire,300000);
    document.addEventListener("visibilitychange",expire);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",expire)};
  }, [position]);
  const [useGPS, gps] = useState(false);
  const [accuracy,measure]=useState<number>();
  const [busy, setBusy] = useState(false);
  const [warning, warn] = useState("");
  const [transfer, change] = useState<Transfer>();
  const [reserve, pad] = useState(()=>readPad(p.owner)??10);
  const [mapStatus, setMapStatus] = useState("正在加载");
  const [routeStatus, setRouteStatus] = useState("选择出行方式后验证");
  const [modelStatus, setModelStatus] = useState("已配置 · 尚未调用");
  const [ai, setAI] = useState<AiStatus>();
  const [checking, check] = useState(false);
  const [draft, write] = useState("");
  const [talk, say] = useState<
    { q: string; a?: string; failed?: boolean; day: string; source?: string }[]
  >([]);
  const [sending, send] = useState(false);
  const ready = p.account === "ready";
  const pending =
    p.account === "loading" ||
    (p.account === "signed-in" && p.sync === "syncing");
  const call = useRef<AbortController | undefined>(undefined);
  const scroll = useRef<HTMLDivElement>(null);
  const all = useMemo(
    () => upcoming(p.entries, p.mail, p.today, p.cities),
    [p.entries, p.mail, p.today, p.cities],
  );
  const kept=all.find(v=>v.id===preview);
  const source=kept?all.filter(x=>!conflicts(all,kept).includes(x)):all;
  const dates = [...new Set(source.map((v) => dayOf(v.start)))];
  const next =
    source.find(
      (v) =>
        !v.allDay &&
        (Date.parse(v.end) > p.now || Date.parse(v.start) >= p.now),
    ) ?? source[0];
  const day =
    p.day && dates.includes(p.day) ? p.day : next ? dayOf(next.start) : p.today;
  const visits = source.filter((x) => dayOf(x.start) === day);
  const resolved = useBookingPlaces(
    visits.flatMap((x) => [x.terminal, x.exit].flatMap((v) => (v ? [v] : []))),
    p.owner,
  );
  const rows = visits.map((x) => ({
    ...x,
    to: x.terminal
      ? coord(x.terminal.place ?? resolved[bookingPlaceKey(x.terminal)])
      : x.to,
    arrival: x.exit
      ? coord(x.exit.place ?? resolved[bookingPlaceKey(x.exit)])
      : undefined,
  }));
  const selected =
    rows.find((x) => x.id === focus) ??
    rows.find((x) => x.id === next?.id) ??
    rows[0];
  const clashes = selected ? conflicts(source, selected) : [];
  const previous = rows[rows.indexOf(selected) - 1];
  const startPoint =
    previous &&
    !previous.review &&
    !previous.allDay &&
    !clashes.length &&
    !conflicts(source, previous).length
      ? previous.exit
        ? previous.arrival
        : previous.to
      : undefined;
  const origin = useGPS ? position : startPoint;
  const routeKey = JSON.stringify([
    selected?.id,
    selected?.start,
    selected?.to,
    origin,
    previous?.end,
    selected?.review,
    clashes.length,
  ]);
  const state = transfer?.key === routeKey ? transfer : undefined;
  const shape = state?.response?.routes[state.index];
  useEffect(() => {
    if (!state?.response) return;
    const t = setTimeout(
      () => change(undefined),
      Math.max(0, state.response.observed + 1800000 - Date.now()),
    );
    return () => clearTimeout(t);
  }, [state]);
  useEffect(()=>{
    simulate(false);expand(false);failed(undefined);fetching(undefined);prior(undefined);see(false);
    const last=stored.current.get(routeKey);
    change(last?.response&&Date.now()-last.response.observed<1800000?last:undefined);
  },[routeKey]);
  const moving = !!pendingMode;
  const enabled =
    ai?.enabled &&
    ai.budget.remainingUsd > 0 &&
    ai.budget.calls.used < ai.budget.calls.limit;
  const aiText = !ai
    ? "正在检查"
    : ai.reason === "unreachable"
      ? "服务不可达"
      : !ai.configured
        ? "未找到密钥"
        : !enabled
          ? "未启用或预算不足"
          : modelStatus;
  const activate = (id: string) => {
    scope(false);const dest=source.find(v=>v.id===id);if(dest)p.onDay(dayOf(dest.start));pick(id);
    show("day");
    resize(0);
    scroll.current?.scrollTo(0, 0);
  };
  const handleLocation = () => {
    if (!ready || busy) return;
    setBusy(true);
    warn("");
    if (!navigator.geolocation) {
      warn("浏览器不支持定位。");
      setBusy(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const [lng, lat] = wgsToGcj(pos.coords.longitude, pos.coords.latitude);
        measure(Math.ceil(pos.coords.accuracy));
        if(pos.coords.accuracy>500){gps(false);locate(undefined);warn("定位范围超过 500 米，请在开阔处重试或选择已确认的起点。");setBusy(false);return}
        locate({ name: "当前位置", lng, lat });
        gps(true);
        setBusy(false);
      },
      () => {
        setBusy(false);
        warn("没有取得当前位置，请在 Chrome 允许本机定位后重试。");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
    );
  };
  const { onDay, day: openedDay } = p;
  useEffect(() => {
    if (day !== openedDay && next) onDay(day);
  }, [day, openedDay, onDay, next]);
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [panel, day]);
  useEffect(() => () => call.current?.abort(), [routeKey]);
  useEffect(() => {
    if (!ready) return;
    let current = true;
    void fetchAiStatus(p.owner, { force: true }).then((v) => {
      if (current) setAI(v);
    });
    return () => {
      current = false;
    };
  }, [p.owner, ready, panel]);
  async function compare(mode: Travel) {
    if (!selected?.to || !origin) return;
    call.current?.abort();
    const controller = new AbortController();
    call.current = controller;
    const value = { key: routeKey, mode, index: 0 };
    fetching(mode);failed(undefined);
    try {
      const departure =
        useGPS || !previous
          ? Date.now()
          : Math.max(Date.parse(previous.end), Date.now());
      const response = await queryLive(
        origin,
        selected.to,
        mode,
        departure,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setRouteStatus(
          modes[mode] + " · " + time(response.observed) + " 已取得路线",
        );
        const timeKey=routeKey+mode;
        const prev=stored.current.get(timeKey)?.response;
        prior(prev?Math.ceil(prev.routes[0].duration/60):undefined);
        const result={ ...value, response };
        if(stored.current.size>60)stored.current.clear();
        stored.current.set(routeKey,result);stored.current.set(timeKey,result);
        change(result);fetching(undefined);simulate(false);expand(true);
      }
    } catch {
      if (!controller.signal.aborted) {
        setRouteStatus(modes[mode] + " · 最近一次查询失败");
        failed(mode);fetching(undefined);
      }
    }
  }
  async function ask() {
    const q = draft.trim();
    if (!q || !ready || sending) return;
    const arrival=arrivalTime(q,selected&&!selected.allDay?clock(selected.start):undefined);
    if(arrival){
      say(old=>[...old,{q,day,a:arrival,source:"Wayline · 本机时间计算"}]);
      write("");show("ask");resize(1);return;
    }
    if(!enabled){
      const reply=/冲突|重叠|同时/.test(q)?
        rows.filter(r=>conflicts(source,r).length).map(v=>clock(v.start)+" "+v.title).join("、")||"当日未发现时间重叠。":
        /出发|赶上|迟到|几点走/.test(q)?
        selected&&!selected.allDay&&latest!==undefined?"建议 "+offsetLabel(latest,day)+" 前出发，已留 "+reserve+" 分钟。":"请先确认起点和交通方式。没有真实路线用时，无法推算出发时间。":
        /行程|安排|下一站|明天|今天/.test(q)?
        source.filter(v=>dayOf(v.start)===(q.includes("明天")?new Date(Date.parse(p.today)+86400000).toISOString().slice(0,10):q.includes("今天")?p.today:day)).map(v=>clock(v.start)+" "+v.title).join(" · ")||"未找到该日安排。":
        "DeepSeek 尚未连接。可以先核对当日安排、时间冲突或出发时间。";
      say(old=>[...old,{q,day,a:reply,source:"本机核对 · 未调用模型"}]);write("");show("ask");resize(1);return;
    }
    send(true);
    show("ask");
    resize(1);
    write("");
    say((old) => [...old, { day, q }]);
    const trail = talk
      .filter((t) => t.day === day && t.a && !t.failed)
      .slice(-3)
      .flatMap((t) => [
        { role: "user" as const, content: t.q },
        { role: "assistant" as const, content: t.a! },
      ]);
    const routeInfo =
      shape && state
        ? "；高德" +
          modes[state.mode] +
          "查询约 " +
          Math.ceil(shape.duration / 60) +
          " 分钟，预留 " +
          reserve +
          " 分钟"
        : "";
    const prompt =
      "当前查看 " +
      day +
      (selected ? "，焦点安排 " + selected.title.slice(0, 80)+(selected.allDay?"（全天）":" "+clock(selected.start)+"–"+clock(selected.end)) : "") +
      routeInfo +
      "。只提供建议，不修改安排。\n" +
      q;
    try {
      const r = await callAiCopilot({
        owner: p.owner,
        messages: [...trail, { role: "user", content: prompt }],
        context: p.context,
      });
      if (r.ok && r.usage) setModelStatus("本次已收到模型回答");
      if (!r.ok && r.status >= 500) setModelStatus("最近一次请求未成功");
      say((old) => [
        ...old.slice(0, -1),
        {
          day,
          q,
          failed: !r.ok,
          source: r.ok
            ? r.usage
              ? "DeepSeek"
              : import.meta.env.MODE === "hosted"
                ? "Wayline 行程计算"
                : "Wayline 本地计算"
            : undefined,
          a: r.ok
            ? r.message + (r.proposal ? "（仅供参考，未写入）" : "")
            : r.code === "model_busy"
              ? "助手正忙，请稍后再试。"
              : r.status === 429
                ? "已达到用量限制。"
                : "模型未返回有效回答，请检查连接。",
        },
      ]);
    } catch {
      say((old) => [
        ...old.slice(0, -1),
        { day, q, a: "连接失败，请稍后再试。", failed: true },
      ]);
    } finally {
      send(false);
      void fetchAiStatus(p.owner, { force: true }).then(setAI);
    }
  }
  const dateNav = (
    <div className="r-kicker">
      <button onClick={()=>go("trips")}><CalendarDays/>{day===p.today?"今天":Date.parse(day)-Date.parse(p.today)===86400000?"明天":"行程"}{selected?" / "+(rows.indexOf(selected)+1)+" · "+rows.length:" / 行程"}</button>
      <label className="atlas-date">
        {displayDay(day,p.today).split(" · ").pop()} <ChevronDown/>
        <select aria-label="选择行程日期" value={day} onChange={e=>{pick("");p.onDay(e.target.value)}}>
          {(dates.length?dates:[day]).map(d=><option key={d} value={d}>{displayDay(d,p.today)}</option>)}
        </select>
      </label>
    </div>
  );
  const lastUpdate=archive.updated?new Date(archive.updated+28800000).toISOString().slice(5,16).replace("T"," ").replace("-","/"):"";
  const stale=archive.updated&&p.now-archive.updated>2*3600000;
  const calendarReady=!!(p.calendar?.connected&&p.calendar.selected?.length&&!p.calendar.needsReconnect);
  const mailReady=!!(p.mail?.connected&&!p.mail.needsReconnect);
  const settings = (
    <>
      <h1>信息来源</h1>
      {archive.expired?<section className="journey-check"><h3>私人行程已过期</h3><p>上次更新于北京时间 {lastUpdate}。已隐藏旧安排，请连接 Google 日历和 Gmail，或查看原日历。</p><button className="r-link" onClick={archive.refresh}>重新读取</button></section>:archive.updated?<section className="journey-check"><h3>私人行程 · 未来 7 天</h3><p>通过 ChatGPT 更新 · 北京时间 {archive.date} {clock(new Date(archive.updated).toISOString())}。日历 {archive.calendar} 项 · Gmail 出行订单 {archive.gmail} 项。下方单独列出 Google 直接授权状态。</p><button className="r-link" onClick={archive.refresh}>重新读取</button><button className="r-link" onClick={archive.hide}>隐藏到下次同步</button></section>:archive.date&&<section className="journey-check"><h3>已一次性导入</h3><p>{archive.date} · 日历安排和高德门址，仅本人可见。Google 授权后使用实时来源。</p><button className="r-link" onClick={archive.hide}>隐藏本次导入</button></section>}
      <MapConnection/>
      <ProviderCheck/>
      <button className="live-source" onClick={p.sources}>
        <b>{archive.updated?"Google 日历直连":"Google 日历"}</b>
        <small>
          {p.calendar?.configured === false ? "站点未配置 Google 授权" : p.calendarError || p.calendar?.needsReconnect
            ? "同步失败，点击核对"
            : p.calendar?.connected
              ? p.calendar.selected?.length
                ? synced(p.calendar.lastSync)
                : "已授权 · 请选择日历"
              : "选择日历或重新授权"}
        </small>
      </button>
      <button className="live-source" onClick={p.sources}>
        <b>{archive.updated?"Gmail 订单直连":"Gmail 订单"}</b>
        <small>
          {p.mail?.enabled === false ? "站点未启用 Gmail 授权" : p.mail?.singleSample
            ? "当前仅限单条测试，已排除"
            : p.mail?.uncertain || p.mail?.partial || p.mail?.needsReconnect
              ? "同步待核对"
              : p.mail?.connected
                ? synced(p.mail.lastSync)
                : "检查只读授权"}
        </small>
      </button>
      <div className="live-source">
        <b>高德地图</b>
        <small>{mapStatus}</small>
        {isSite&&<StyleCheck/>}
      </div>
      <div className="live-source">
        <b>高德路线</b>
        <small>{!routesAvailable ? "站点未配置路线服务" : moving ? "正在查询" : routeStatus}</small>
      </div>
      <div className="live-source">
        <b>DeepSeek</b>
        <small>{aiText}</small>
      </div>
      <button className="r-link" onClick={()=>go("space")}><Settings2 /> 偏好与账号 <ChevronRight /></button>
      <button className="r-link" onClick={p.search}><Search /> 搜索地点</button>
      <button className="r-link" onClick={()=>go("trips")}><BriefcaseBusiness /> 全部行程</button>
      {isSite&&<a className="r-link" target="_top" href="/signout-with-chatgpt">退出当前账号 <ChevronRight /></a>}
      <button className="r-link" onClick={()=>go("past")}>
        <History /> 行程历史
      </button>
      <button className="r-link" onClick={p.add}>
        <Plus /> 添加安排
      </button>
      {(calendarReady||mailReady) && (
        <button
          className="primary"
          disabled={checking}
          onClick={async () => {
            check(true);
            try {
              await p.refresh();
            } finally {
              check(false);
            }
          }}
        >
          <RotateCcw />
          {checking?"同步中…":calendarReady&&mailReady?"同步日历并检查邮箱":calendarReady?"同步日历":"检查 Gmail 订单"}
        </button>
      )}
    </>
  );
  const access = (
    <div className="live-access">
      <p>Wayline　/　个人空间</p>
      <h1>
        {pending
          ? "正在打开个人空间…"
          : p.account === "unavailable"
            ? "未能读取站点身份"
            : p.account === "signed-in"
              ? "请先核对账号空间"
              : "打开你的行程"}
      </h1>
      {!pending && (
        <>
          <p>
            {isSite
              ? "请使用已获邀请的 ChatGPT 账号打开本站。Google 日历与 Gmail 需要分别授权。"
              : import.meta.env.MODE === "mac"
                ? "请使用受邀的 Google 账号。首次登录后可分别授权日历和 Gmail，以后打开自动同步。"
                : "登录后读取已授权的日历和出行订单。你可以分别管理这两项连接。"}
          </p>
          {p.account === "guest" ? (
            <button className="primary" onClick={p.signin}>
              {isSite?"使用 ChatGPT 登录":"使用 Google 登录"} <ArrowUpRight />
            </button>
          ) : (
            <button className="primary" onClick={p.accountPage}>
              检查账号设置
            </button>
          )}
        </>
      )}
    </div>
  );
  const available =
    useGPS || !previous ? p.now : Math.max(p.now, Date.parse(previous.end));
  const minutes=shape?Math.ceil(shape.duration/60):0;
  const plan=selected&&shape?timing(Date.parse(selected.start),available,minutes,reserve,delay?15:0):undefined;
  const {latest,start=available,eta=available,margin=0}=plan??{};
  const routeControls = selected?.to && !selected.review && (
    <>
      <div className="live-start">
        {startPoint && (
          <button aria-pressed={!useGPS} onClick={() => gps(false)}>
            从{startPoint.name}
          </button>
        )}
        <button onClick={handleLocation} disabled={busy} aria-pressed={useGPS}>
          <Navigation size={15} />
          {busy ? "定位中…" : "从我的位置"}
        </button>
      </div>
      {origin && routesAvailable && (
        <div className="live-modes">
          {(["driving", "transit"] as const).map((mode) => (
            <button
              key={mode}
              aria-pressed={state?.mode === mode} aria-busy={pendingMode===mode}
              onClick={() => compare(mode)}
            >
              {mode === "driving" ? <CarFront /> : <TrainFront />}
              {modes[mode]}{(()=>{const last=stored.current.get(routeKey+mode)?.response;return last&&Date.now()-last.observed<1800000?" · "+Math.ceil(last.routes[0].duration/60)+" 分":""})()}
            </button>
          ))}
        </div>
      )}
      {origin&&routesAvailable&&<div className="decision-ledger">{(["driving","transit"] as const).map(mode=>{
        const answer=stored.current.get(routeKey+mode)?.response;
        if(!answer||Date.now()-answer.observed>=1800000)return null;
        const eta=available+answer.routes[0].duration*1000;
        const margin=Math.floor((Date.parse(selected.start)-eta)/60000);
        return <span key={mode}>{modes[mode]} · {offsetLabel(eta,day)} 到<b>{selected.allDay?"":margin<0?"晚 "+(-margin)+" 分":"提前 "+margin+" 分"}</b></span>
      })}</div>}
      {moving && <p role="status">正在查询高德路线…</p>}
      {failMode&&<button className="r-link amber" onClick={()=>compare(failMode)}>查询失败{shape?"，保留原路线":""} · 重试{modes[failMode]}</button>}
      {shape&&state&&!moving&&<button className="r-link" onClick={()=>compare(state.mode)}>更新路况 <RotateCcw/></button>}
      {!routesAvailable&&<p>未连接高德路线服务。</p>}
      {shape && state?.response && (
        <>
          <div className="live-choices">
            {state.response.routes.map((r, i) => (
              <button
                key={i}
                aria-pressed={state.index === i}
                onClick={() => {const next={ ...state,index:i };stored.current.set(routeKey,next);change(next);prior(undefined);simulate(false)}}
              >
                <b>{Math.ceil(r.duration / 60)} 分</b>{" "}
                {(r.distance / 1000).toFixed(1)} km
              </button>
            ))}
          </div>
          <p>
            {time(state.response.observed)} 高德查询 ·{" "}
            {state.mode === "driving"
              ? "当前车程，不含候车"
              : useGPS
                ? "按现在出发查询"
                : "按上一项结束时间或当前时间查询"}
          </p>
          {!selected.allDay && latest !== undefined && <label className="atlas-reserve">提前到达
             <select value={reserve} onChange={e=>pad(Number(e.target.value))}>
               {[5,10,15,20,30].map(t=><option key={t} value={t}>{t} 分钟</option>)}
             </select></label>}
          {reserve!==remember&&<button className="r-link" onClick={()=>{if(setPref(p.owner,"reserve",String(reserve)))setRemember(reserve);else memoFail(true)}}>记住提前 {reserve} 分钟到达 · 仅此设备</button>}
          {memoError&&<p>未能保存，仍按本次选择计算。</p>}
          <details>
            <summary>路线详情</summary>
            {shape.segments.map((s, i) => (
              <p key={i}>
                {s.line ||
                  s.instruction ||
                  (s.kind === "walk" ? "步行" : "沿图示路线行进")}
              </p>
            ))}
          </details>
        </>
      )}
      <a
        className="r-link"
        href={amap(selected.to, shape ? origin : undefined, state?.mode)}
        target="_blank"
        rel="noreferrer"
      >
        在高德打开 <ArrowUpRight />
      </a>
    </>
  );
  const base=()=>{go(undefined);show("day");resize(0);if(readPad(p.owner)!==remember){setRemember(readPad(p.owner));pad(readPad(p.owner)??10)}};
  const info=()=>{go(undefined);show("settings");resize(1)};
  if(archive.waiting)return <main className="r3 live-unavailable" role="status">正在读取私人行程…</main>;
  if (ready&&!archive.updated&&!archive.failed&&welcome&&!source.length&&!p.calendar?.connected&&!p.mail?.connected)
    return <Welcome p={p} done={done} locate={handleLocation} busy={busy} located={!!position} warning={warning}/>;
  if (ready&&page) return <Atlas page={page} p={p} go={go} close={base} sources={info} dark={dark} select={(date,id)=>{base();p.onDay(dayOf(date));activate("event:"+id)}}/>;
  const following=rows[rows.indexOf(selected)+1];
  const stamp=(at:number)=>offsetLabel(at,day);
  const menu=<button className="r-avatar" aria-label="个人空间" onClick={()=>go("space")}>{p.initial||<Settings2/>}</button>;
  const evidence=<div className="r-ref">
    <button className="r-label" onClick={info}>依据与时间 <Info/></button>
    <div className="r-meta"><CalendarDays/>{selected?.source||"Google 日历"} · {selected?.id.startsWith("event:owner-import:")?archive.date:selected?.source==="Wayline"?"手动添加":selected?.source==="Gmail 订单"?synced(p.mail?.lastSync):p.calendar?.connected?synced(p.calendar.lastSync):"未连接"}</div>
    <div className="r-meta"><MapPin/>{position?"当前定位 · 约 "+accuracy+" 米范围":origin?"起点 · "+origin.name:state?.response?routeStatus:"未使用当前位置"}</div>
  </div>;
  return (
    <main
      className={
        "r3 r-live " +
        (ready ? "" : "live-login ") +
        (dark ? "dark " : "") +
        (height === 1 ? "raised" : height === -1 ? "lowered" : "")
      }
      lang="zh-CN" ref={sheet} data-dragging={dragY!==undefined||undefined}
      style={dragY===undefined?undefined:{"--split":dragY+"px"} as React.CSSProperties}
    >
      <aside className="r-sheet">
        <header>
          <Wordmark onHome={() => show("day")} />
          {ready && (
            <>
              <button aria-label="搜索" onClick={p.search}><Search/></button>
              <button aria-label="添加安排" title="添加安排" onClick={p.add}>
                <Plus />
              </button>
            </>
          )}
          {ready&&menu}
        </header>
        <button
          aria-label="调整面板高度"
          className="r-handle"
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();resize(h=>h===1?0:1)}if(e.key==="ArrowUp")resize(1);if(e.key==="ArrowDown")resize(-1)}}
          onPointerMove={e=>{
            if(drag.current===null||!sheet.current)return;
            const box=sheet.current.getBoundingClientRect();
            slide(Math.max(box.height*.16,Math.min(box.height*.76,e.clientY-box.top)));
          }}
          onPointerDown={(e) => {
            drag.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => {
            slide(undefined);drag.current = null;
          }}
          onPointerUp={(e) => {
            if (drag.current === null) return;
            const d = drag.current - e.clientY;
            slide(undefined);drag.current = null;
            resize((h) =>
              Math.abs(d) < 14
                ? h === 1
                  ? 0
                  : 1
                : Math.max(-1, Math.min(1, h + Math.sign(d))),
            );
          }}
          onClick={(e) => {
            if (!e.detail) resize((h) => (h === 1 ? 0 : 1));
          }}
        >
          <i />
        </button>
        <div className="r-body" ref={scroll}>
          <div className="r-in" key={panel + day+(selected?.id||"")}>
            {!ready ? (
              access
            ) : panel !== "day" ? (
              <>
                <button
                  className="r-back"
                  onClick={() => {
                    show("day");
                    resize(0);
                  }}
                >
                  <ArrowLeft /> 返回行程
                </button>
                {panel === "settings" ? (
                  settings
                ) : (
                  <>
                    <h1>问 Wayline</h1>
                    <p>{enabled?"DeepSeek · "+aiText:"本机核对 · DeepSeek "+aiText}</p>
                    {!talk.some(t=>t.day===day)&&<div className="journey-check">{["当天有哪些安排？","哪些安排时间重叠？","几点走能赶上？"].map(q=><button className="decision-row" key={q} onClick={()=>write(q)}>{q}<ChevronRight/></button>)}</div>}
                    <p>
                      行程核对优先由 Wayline 计算。调用 DeepSeek
                      时发送问题和当前安排摘要，不附带邮件正文。
                    </p>
                    {talk
                      .filter((t) => t.day === day)
                      .map((t, i) => (
                        <div className="r-talk" key={i}>
                          <b>{t.q}</b>
                          <p>{t.a || "正在分析…"}</p>
                          {t.source && <small>{t.source}</small>}
                        </div>
                      ))}
                  </>
                )}
              </>
            ) : (
              <>
                {dateNav}
                {archive.failed&&<button className="r-link amber" onClick={archive.refresh}>读取个人安排失败 · 重试</button>}
                {archive.expired?<button className="r-link amber" onClick={info}>私人行程已过期 · {lastUpdate} 更新</button>:stale?<button className="r-link amber" onClick={info}>超过两小时未更新 · 请核对原日历</button>:null}
                {archive.date&&<button className="import-note" onClick={info}>{archive.updated?"日历与订单 · "+archive.date.slice(5).replace("-","/")+" "+clock(new Date(archive.updated).toISOString())+" 更新":"Google 日历 · "+archive.date.slice(5).replace("-","/")+" 一次导入"} <Info/></button>}
                {kept&&<button className="r-link" onClick={()=>choose("")}>正在预览一场 · 恢复所有安排 <RotateCcw/></button>}
                {selected&&<Readiness rows={all} p={p} day={day}/>}
                {((p.calendarError && p.calendar?.configured !== false) ||
                  p.calendar?.needsReconnect ||
                  p.mail?.uncertain ||
                  p.mail?.partial ||
                  p.mail?.needsReconnect ||
                  p.sync === "offline") && (
                  <button
                    className="r-link amber"
                    onClick={() => show("settings")}
                  >
                    同步异常，当前安排可能已过期
                  </button>
                )}
                {selected ? (
                  <>
                    <h1>{selected.title}</h1>
                    <p>{selected.allDay?"全天":clock(selected.start)} · {selected.where}</p>
                    {shape&&latest!==undefined&&!selected.allDay?<div key={start} className="r-clock">
                      <div><b className="blue">{stamp(start)}</b><small>{delay?"模拟出发":latest<available?"最早可出发":"最晚出发"}</small></div>
                      <ArrowRight/>
                      <div><b>{stamp(eta)}</b><small>预计到达</small></div>
                    </div>:!selected.allDay&&selected.end!==selected.start&&<div className="r-clock">
                       <div><b className="blue">{clock(selected.start)}</b><small>开始时间</small></div>
                       <ArrowRight/><div><b>{stamp(Date.parse(selected.end))}</b><small>结束时间</small></div></div>}
                    {shape&&latest!==undefined&&!selected.allDay&&<>
                      <div className={"r-tip "+(margin<reserve?"amber":"green")}><Sparkles/><span><b>{margin<0?"预计迟到 "+-margin+" 分钟":margin<reserve?"比预留时间少 "+(reserve-margin)+" 分钟":"可提前 "+margin+" 分钟到达"}</b><small>{modes[state!.mode]}约 {minutes} 分钟 · 已预留 {reserve} 分钟{delay?" · 假设用时不变":""}</small></span></div>
                      <Explain key={latest} day={day} latest={latest} now={p.now} alerts={readPref(p.owner,"alerts")!=="off"} target={Date.parse(selected.start)} minutes={minutes} reserve={reserve} previous={readPref(p.owner,"alerts")==="off"?undefined:oldTime}/>
                      <button className="primary" onClick={()=>simulate(!delay)}>{delay?"回到原计划":"如果晚走 15 分钟呢？"}<Sparkles/></button>
                    </>}
                    {clashes.length>0&&<Choices v={selected} clashes={clashes} onPick={activate} preview={id=>{choose(id);activate(id)}}/>}
                    {selected.terminal&&selected.exit&&<p>请为进站和安检单独预留时间，检票截止以车站为准。</p>}
                    {selected.review&&<button className="r-link amber" onClick={p.sources}>核对变更与原订单 <ChevronRight/></button>}
                    {selected.to&&<button className="r-link" onClick={()=>see(!detail)}>{detail?"收起地点":"查看地点与来源"} <ChevronDown/></button>}
                    {detail&&selected.to&&<p>{selected.to.name} · {selected.source} <a href={amap(selected.to)} target="_blank" rel="noreferrer">高德核对</a></p>}
                    {selected.note && <p>{selected.note}</p>}
                    {!selected.to && !selected.review && (
                      <Resolve v={selected} p={p}/>
                    )}
                    {following&&!clashes.length&&<BreakPlan from={selected} to={following} now={p.now} day={day} reserve={reserve}/>}
                    {following&&<button className="r-next" onClick={()=>activate(following.id)}><span>下一程</span><b>{clock(following.start)}　{following.title}</b></button>}
                    {selected.to&&!selected.review&&<details className="atlas-travel" open={expanded||!shape} onToggle={e=>{if(shape)expand(e.currentTarget.open)}}><summary>交通方式与路线</summary>{routeControls}</details>}
                    {warning && <p role="alert">{warning}</p>}
                    <button className="r-link" onClick={()=>{resize(1);agenda.current?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"})}}>查看全天安排</button>
                    {evidence}
                    <div className="live-agenda" ref={agenda}>
                      <h3>当天安排</h3>
                      {rows.map((v, i) => (
                        <button
                          key={v.id}
                          aria-pressed={selected.id === v.id}
                          onClick={() => activate(v.id)}
                        >
                          <time>{v.allDay ? "全天" : clock(v.start)}</time>
                          <i>{i + 1}</i>
                          <span>
                            {v.title}
                            <small>{v.where}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <h1>{archive.expired||archive.failed?"暂时无法确认行程":"下一程，去哪里？"}</h1>
                    <p>{archive.expired?"超过 24 小时未更新，旧安排已隐藏。请查看原日历。":archive.failed?"请重试或查看原日历。":"添加会议或车次，按时间查看今天的安排。"}</p>
                    <div className="atlas-list atlas-empty">
                      <button onClick={()=>go("trips")}><BriefcaseBusiness/><span><b>跨城行程</b><small>{p.planned.length?p.planned.length+" 趟待出发":"查看多日安排和订单"}</small></span><ChevronRight/></button>
                      <button onClick={()=>go("past")}><History/><span><b>出行回顾</b><small>{p.past.length?p.past.length+" 趟历史行程":"查看过去的计划和记录"}</small></span><ChevronRight/></button>
                    </div>
                    <button className="primary" onClick={p.add}><Plus/>添加安排</button>
                    <button className="r-link" onClick={()=>p.calendar?.connected||p.mail?.connected?info():intro(true)}>设置行程来源</button>
                    {warning&&<p role="alert">{warning}</p>}
                    {evidence}
                  </>
                )}
              </>
            )}
          </div>
        </div>
        {ready && (
          <form
            className="r-ask"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) void ask();
              else show("ask");
            }}
          >
            <button
              type="button"
              aria-label="查看助手"
              onClick={() => {
                show("ask");
                resize(1);
              }}
            >
              <Sparkles />
            </button>
            <input
              aria-label="询问行程"
              value={draft}
              maxLength={420}
              placeholder={enabled ? "问这段行程…" : "查安排、时间冲突或出发时间…"}
              onFocus={() => {
                show("ask");
                resize(1);
              }}
              onChange={(e) => write(e.target.value)}
            />
            <button
              aria-label="发送"
              disabled={sending || !draft.trim()}
            >
              <Send />
            </button>
          </form>
        )}
      </aside>
      {ready && (
        <LiveMap
          onStatus={setMapStatus}
          rows={lens?source:rows} overview={lens} overviewChange={scope}
          selected={selected}
          from={origin}
          route={lens?undefined:shape}
          dark={dark}
          toggle={() => {sessionStorage.setItem("wayline.theme."+p.owner,dark?"day":"night");setDark(!dark)}}
          menu={menu} trips={()=>go("trips")} info={info} day={day}
          locate={ready ? handleLocation : p.accountPage}
          busy={busy}
          onPick={activate}
          location={position}
        />
      )}
    </main>
  );
}
