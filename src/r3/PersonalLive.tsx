import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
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
  Layers,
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

type Props = {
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

export default function PersonalLive(p: Props) {
  const [dark, setDark] = useState(p.dark);
  const [panel, show] = useState<"day" | "settings" | "ask">("day");
  const [height, resize] = useState(0);
  const drag = useRef<number | null>(null);
  const [focus, pick] = useState("");
  const [position, locate] = useState<Coord>();
  useEffect(() => {
    if (!position) return;
    const timer = setTimeout(() => {
      locate(undefined);
      gps(false);
      warn("位置已过期，请重新定位。");
    }, 300000);
    return () => clearTimeout(timer);
  }, [position]);
  const [useGPS, gps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [warning, warn] = useState("");
  const [transfer, change] = useState<Transfer>();
  const [reserve, pad] = useState(10);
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
  const source = useMemo(
    () => upcoming(p.entries, p.mail, p.today, p.cities),
    [p.entries, p.mail, p.today, p.cities],
  );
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
  const moving = !!state && !state.response && !state.error;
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
    pick(id);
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
    change(value);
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
        change({ ...value, response });
      }
    } catch {
      if (!controller.signal.aborted) {
        setRouteStatus(modes[mode] + " · 最近一次查询失败");
        change({ ...value, error: true });
      }
    }
  }
  async function ask() {
    const q = draft.trim();
    if (!q || !ready || !enabled || sending) return;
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
      (selected ? "，焦点安排 " + selected.title.slice(0, 80) : "") +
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
    <div className="live-date">
      <CalendarDays size={17} />
      <select
        aria-label="选择行程日期"
        value={day}
        onChange={(e) => {
          pick("");
          p.onDay(e.target.value);
        }}
      >
        {(dates.length ? dates : [day]).map((d) => (
          <option key={d} value={d}>
            {displayDay(d, p.today)}
          </option>
        ))}
      </select>
      <button onClick={() => show("settings")} aria-label="管理连接">
        <Settings2 />
      </button>
    </div>
  );
  const settings = (
    <>
      <h1>信息来源</h1>
      <button className="live-source" onClick={p.sources}>
        <b>Google 日历</b>
        <small>
          {p.calendarError || p.calendar?.needsReconnect
            ? "同步失败，点击核对"
            : p.calendar?.connected
              ? p.calendar.selected?.length
                ? synced(p.calendar.lastSync)
                : "已授权 · 请选择日历"
              : "选择日历或重新授权"}
        </small>
      </button>
      <button className="live-source" onClick={p.sources}>
        <b>Gmail 订单</b>
        <small>
          {p.mail?.singleSample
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
      </div>
      <div className="live-source">
        <b>高德路线</b>
        <small>{moving ? "正在查询" : routeStatus}</small>
      </div>
      <div className="live-source">
        <b>DeepSeek</b>
        <small>{aiText}</small>
      </div>
      <button className="r-link" onClick={p.accountPage}>
        账号与空间 <ChevronRight />
      </button>
      <button className="r-link" onClick={p.history}>
        <History /> 行程历史
      </button>
      <button className="r-link" onClick={p.add}>
        <Plus /> 添加安排
      </button>
      {p.calendar?.connected && (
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
          {checking ? "同步中…" : "同步日历并检查邮箱"}
        </button>
      )}
    </>
  );
  const access = (
    <div className="live-access">
      <p>Wayline　/　个人空间</p>
      <h1>
        {pending
          ? "正在读取账号…"
          : p.account === "unavailable"
            ? "Google 登录尚未配置"
            : p.account === "signed-in"
              ? "请先核对账号空间"
              : "打开你的行程"}
      </h1>
      {!pending && (
        <>
          <p>
            {import.meta.env.MODE === "hosted"
              ? "用受邀的 Google 账号登录即可使用高德和 DeepSeek。日历和 Gmail 可分别授权，换设备登录同一账号后继续同步。"
              : import.meta.env.MODE === "mac"
                ? "请使用受邀的 Google 账号。首次登录后可分别授权日历和 Gmail，以后打开自动同步。"
                : "登录后读取已授权的日历和出行订单。你可以分别管理这两项连接。"}
          </p>
          {p.account === "guest" ? (
            <button className="primary" onClick={p.signin}>
              使用 Google 登录 <ArrowUpRight />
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
  const latest =
    selected && shape
      ? Date.parse(selected.start) -
        (Math.ceil(shape.duration / 60) + reserve) * 60000
      : undefined;
  const available =
    useGPS || !previous ? p.now : Math.max(p.now, Date.parse(previous.end));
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
      {origin && (
        <div className="live-modes">
          {(["driving", "transit"] as const).map((mode) => (
            <button
              key={mode}
              aria-pressed={state?.mode === mode}
              onClick={() => compare(mode)}
            >
              {mode === "driving" ? <CarFront /> : <TrainFront />}
              {modes[mode]}
            </button>
          ))}
        </div>
      )}
      {moving && <p role="status">正在查询高德路线…</p>}
      {state?.error && (
        <p role="alert">高德暂未返回有效路线。请重试或用高德核对。</p>
      )}
      {shape && state?.response && (
        <>
          <div className="live-choices">
            {state.response.routes.map((r, i) => (
              <button
                key={i}
                aria-pressed={state.index === i}
                onClick={() => change({ ...state, index: i })}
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
          {!selected.allDay && latest !== undefined && (
            <div className="live-depart">
              <div>
                <span>建议出发</span>
                <strong>
                  {dayOf(new Date(latest).toISOString()) !== day
                    ? "前一天 "
                    : ""}
                  {time(latest)}
                </strong>
              </div>
              <label>
                预留{" "}
                <select
                  value={reserve}
                  onChange={(e) => pad(Number(e.target.value))}
                >
                  {[5, 10, 15, 20, 30].map((t) => (
                    <option key={t} value={t}>
                      {t} 分
                    </option>
                  ))}
                </select>
              </label>
              {latest < available && (
                <small className="amber">
                  按当前起点与时间，含预留少{" "}
                  {Math.ceil((available - latest) / 60000)} 分钟
                </small>
              )}
            </div>
          )}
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
  return (
    <main
      className={
        "r3 r-live " +
        (ready ? "" : "live-login ") +
        (dark ? "dark " : "") +
        (height === 1 ? "raised" : height === -1 ? "lowered" : "")
      }
      lang="zh-CN"
    >
      <aside className="r-sheet">
        <header>
          <Wordmark onHome={() => show("day")} />
          {ready && (
            <>
              <button aria-label="历史" onClick={p.history}>
                <History />
              </button>
              <button aria-label="添加安排" onClick={p.add}>
                <Plus />
              </button>
            </>
          )}
          <button
            aria-label="账号"
            className="r-avatar"
            onClick={() => (ready ? show("settings") : p.accountPage())}
          >
            <Settings2 />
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
            const d = drag.current - e.clientY;
            drag.current = null;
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
          <div className="r-in" key={panel + day}>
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
                    <p>DeepSeek · {aiText}</p>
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
                {(p.calendarError ||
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
                    <p>{selected.where}</p>
                    <div className="live-range">
                      <strong>
                        {selected.allDay ? "全天" : clock(selected.start)}
                      </strong>
                      {!selected.allDay && selected.end !== selected.start && (
                        <>至 {clock(selected.end)}</>
                      )}
                      <small>{selected.source}</small>
                    </div>
                    {clashes.length > 0 && (
                      <aside className="live-warning">
                        与{clashes.map((x) => "「" + x.title + "」").join("、")}
                        重叠。请选择想查看的安排，预览不会更改日历。
                      </aside>
                    )}
                    {selected.note && <p>{selected.note}</p>}
                    {!selected.to && !selected.review && (
                      <button className="r-link" onClick={() => p.sources()}>
                        尚无准确坐标 · 核对来源
                      </button>
                    )}
                    {routeControls}
                    {warning && <p role="alert">{warning}</p>}
                    <div className="live-agenda">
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
                    <h1>暂无近期行程</h1>
                    <p>核对来源，或手动添加一项安排。</p>
                    {settings}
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
              placeholder={enabled ? "问这段行程…" : "查看 DeepSeek 连接状态"}
              onFocus={() => {
                show("ask");
                resize(1);
              }}
              onChange={(e) => write(e.target.value)}
            />
            <button
              aria-label="发送"
              disabled={!enabled || sending || !draft.trim()}
            >
              <Send />
            </button>
          </form>
        )}
      </aside>
      {ready && (
        <LiveMap
          onStatus={setMapStatus}
          rows={rows}
          selected={selected}
          from={origin}
          route={shape}
          dark={dark}
          toggle={() => setDark((x) => !x)}
          locate={ready ? handleLocation : p.accountPage}
          busy={busy}
          onPick={activate}
          location={position}
        />
      )}
    </main>
  );
}
