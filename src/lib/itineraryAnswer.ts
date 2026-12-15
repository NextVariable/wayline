import type { CopilotContext } from "./aiContext";
import { localDateKey, modeName, type TravelMode } from "./todayMap";
import { legClock } from "./smartRoutes";

type Facts = Pick<CopilotContext, "events" | "bookings" | "actions" | "commutes">;

// These answers and the matching questions stay in the local thread.
export function itineraryAnswer(text: string, facts: Facts, now: number, day: string, rides: {start:string;end:string;label:string}[] = []) {
  const q = text.replace(/[？?。，！!\s]/g, "");
  const today = localDateKey(now);
  const date = q.includes("今天") ? today : day;
  if (/^(今天|当天|这天)?(火车|高铁|航班|城际交通)(几点|几点出发|几点到|坐多久|要多久|多长时间|安排)?$/.test(q)) {
    const kind=q.includes("航班")?"航班":q.includes("城际")?"":"铁路";
    const entries=rides.filter(r=>localDateKey(r.start)===date && r.label.startsWith(kind));
    return entries.map(r=>legClock(r.start)+"–"+legClock(r.end)+" · "+r.label).join("；") ||
      "当前视图没有可核对的这段交通，请在行程中查看订单。";
  }
  const events = facts.events
    .filter((e) => !e.stale && Number.isFinite(Date.parse(e.start)))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const remaining = events.filter(
    (e) => localDateKey(e.start) === date && (Date.parse(e.end) > now || Date.parse(e.start) >= now),
  );
  const render = (e: Facts["events"][number]) =>
    [e.allDay ? "全天" : legClock(e.start), e.title, e.placeName === e.title ? "" : e.placeName || "地点待确认"]
      .filter(Boolean)
      .join(" · ");
  const tripTime = (from: string | undefined, to: string) => {
    const leg = facts.commutes.find((c) => c.toEventId === to && (!from || c.fromEventId === from));
    if (
      !leg ||
      leg.pending ||
      ["pending", "stale", "overlap"].includes(leg.status) ||
      leg.routeMinutes == null ||
      !Number.isFinite(leg.routeMinutes)
    )
      return "";
    return [
      modeName(leg.mode as TravelMode),
      leg.source === "synthetic" ? "模拟" : leg.reference ? "参考" : "预计",
      "门到门约 " + (leg.routeMinutes + (leg.accessMinutes ?? 0)) + " 分钟",
      leg.latestDeparture && "建议 " + legClock(leg.latestDeparture) + " 前出发",
      leg.remainingMinutes != null &&
        leg.remainingMinutes < 0 &&
        (leg.reference ? "计入缓冲后可能差 " : "计入缓冲后差 ") + -leg.remainingMinutes + " 分钟",
    ]
      .filter(Boolean)
      .join(" · ");
  };
  if (
    /^(今天|现在|我|我的|请问)*(下一站|接下来去哪|下一个安排|下一场)(去哪里|去哪儿|去哪|在哪|是哪里|是什么|是啥|是什么时候|几点|怎么走|怎么去|去哪里呢|呢|儿)?$/.test(
      q,
    )
  ) {
    const next = remaining.find((e) => !e.allDay && Date.parse(e.start) >= now);
    if (!next) return "这一天没有待开始的定时安排。";
    const previous = events.find((e) => e.id === facts.commutes.find((c) => c.toEventId === next.id)?.fromEventId);
    const time = previous && tripTime(previous.id, next.id);
    return render(next) + (time ? "。从" + (previous.placeName || previous.title) + "出发，" + time : "");
  }
  if (/^(今天|当天)(还)?有(哪些|什么)安排$/.test(q))
    return remaining.map(render).join("；") || "这一天没有尚未结束的安排。";
  if (/^(当前出行的)?通勤风险$/.test(q))
    return (
      facts.actions
        .filter(
          (a) =>
            ["commute-time", "overlap", "intercity", "booking-conflict"].includes(a.type) &&
            a.status !== "resolved",
        )
        .map((a) => a.problem)
        .join("；") || "暂未发现通勤提醒，请在路段中核对时间。"
    );
  if (
    /^(酒店到(会议地点|会场|开会地点|会议室)(需要|要|大概需要)?(多久|多长时间)|住哪儿?|住哪里|今晚住哪[里儿]?|酒店在哪[里儿]?|哪家酒店|酒店叫什么)$/.test(
      q,
    )
  ) {
    const target = q.startsWith("今晚") ? today : date;
    const tonight = q.startsWith("今晚");
    const days = (start: string, end?: string) =>
      localDateKey(start) <= target &&
      (tonight && end ? target < localDateKey(end) : target <= localDateKey(end || start));
    const stays = facts.bookings.filter(
      (b) => b.kind === "stay" && b.state === "confirmed" && b.start && days(b.start, b.end),
    );
    const check = events.filter(
      (e) =>
        localDateKey(e.start) === target &&
        !(tonight && /退房/.test(e.title)) &&
        /酒店入住|酒店退房|入住酒店|酒店签到/.test(e.title) &&
        e.placeName,
    );
    const names = [...new Set([...stays.map((s) => s.to), ...check.map((c) => c.placeName)].filter(Boolean))];
    if (!names.length) return "当前日期未找到可核对的酒店地点，请查看行程中的住宿安排。";
    if (names.length > 1) return "这一天涉及多家酒店，请在行程中选择出发地点。";
    const line = (stays.some((s) => s.to === names[0]) ? "住宿订单" : "日程中的酒店") + " · " + names[0];
    if (!q.startsWith("酒店到")) return line;
    const out = events.find(
      (e) =>
        e.placeName === names[0] &&
        /退房/.test(e.title) &&
        (localDateKey(e.start) === target || localDateKey(e.start) === localDateKey(Date.parse(target) + 86400000)),
    );
    const to =
      out && events.find((e) => !e.allDay && Date.parse(e.start) >= Date.parse(out.end) && e.id !== out.id);
    const time = out && to && tripTime(out.id, to.id);
    return (
      line +
      "。" +
      (time
        ? "退房后到" + (to?.placeName || to?.title) + "，" + time
        : "暂无可核对的通勤时间，请在行程中选择从酒店出发的路段。")
    );
  }
  return null;
}
