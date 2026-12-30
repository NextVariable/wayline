import { placePairKey, type TodayLegPair, type TravelMode } from "../lib/todayMap";
import { assessCommute } from "../lib/tripFeasibility";
import { TIGHT_REMAINING_MINUTES } from "../lib/smartRoutes";
import { chosenReading } from "../lib/exampleRoutes";
import type { RouteEvidence } from "../lib/tripDomain";

export type Modes = Partial<Record<TravelMode, RouteEvidence>>;
export type Settings = {
  preferences: Record<string, TravelMode>;
  buffers: Record<string, number>;
  access: Partial<Record<TravelMode, number>>;
};
export type Selection = { mode: TravelMode; choice: number };

export function commuteFor(day: TodayLegPair[], event: string) {
  const legs = day.filter((l) => !l.crossCity && !l.sameSpot);
  return legs.find((l) => l.to.event.id === event) ?? legs.find((l) => l.from.event.id === event);
}

// Shift just this activity's end. An overlapping online commitment may still be
// the actual earliest departure. No mutation of the calendar or supplier result.
export function delayedLeg(pair: TodayLegPair, minutes: number) {
  if (!minutes || pair.endPending) return pair;
  const end = Date.parse(pair.from.event.end) + minutes * 60000;
  const departure = Math.max(end, Date.parse(pair.departure ?? pair.from.event.end));
  if (!Number.isFinite(departure)) return pair;
  return {
    ...pair,
    from: { ...pair.from, event: { ...pair.from.event, end: new Date(end).toISOString() } },
    departure: new Date(departure).toISOString(),
    gapMinutes: Math.floor((Date.parse(pair.to.event.start) - departure) / 60000),
  };
}

// A shortfall against a personal safety margin is not necessarily lateness.
export function arrivalSummary(slack: number | null, buffer: number) {
  if (slack == null || !Number.isFinite(slack + buffer)) return "到达时间待确认";
  const early = slack + buffer;
  return early === 0 ? "预计准点" : early > 0 ? "提前 " + early + " 分" : "预计迟到 " + -early + " 分";
}

export function decide(pair: TodayLegPair, routes: Modes, selection: Selection, settings: Settings, now: number) {
  const key = placePairKey(pair);
  const preferred = settings.preferences[key];
  const assess = (r: RouteEvidence) =>
    assessCommute(
      pair,
      [r],
      r.mode,
      { calendarCurrent: true, mailboxCurrent: true, now },
      { bufferOverride: settings.buffers[key], accessOverride: settings.access[r.mode] },
    ).verdict;
  const reading = chosenReading(routes[selection.mode]!, selection.choice);
  const plan = assess(reading);
  const candidates = Object.values(routes).flatMap((route) => {
    if (route.mode === "selfDrive" && preferred !== "selfDrive" && selection.mode !== "selfDrive") return [];
    if (route.shapeState !== "reference") return [];
    const shapes = route.alternatives;
    if (route.shapeAt != null && now - route.shapeAt > 1800000) return [];
    return (shapes?.length ? shapes : [undefined]).flatMap((shape, index) => {
    // Assess time and transfers only. Do not rebuild every coordinate array.
    const r = !index || !shape ? route : {...route, choice:index, minutes:Math.ceil(shape.duration/60),
      source: route.source==="synthetic" ? "estimate" as const : route.source};
    if (shape && (!shape.segments.length || !Number.isFinite(shape.duration) || shape.duration <= 0)) return [];
    const result = assess(r);
    if (
      !result.latestDeparture ||
      result.remainingMinutes == null ||
      result.remainingMinutes < 0 ||
      result.bufferPending
    )
      return [];
    const segments = r.alternatives?.[r.choice ?? 0]?.segments ?? [];
    const lines = segments.filter((s) => s.kind === "transit").map((s) => s.line);
    const transfers = lines.some((s) => !s)
      ? undefined
      : lines.filter((s, i) => i === 0 || s !== lines[i - 1]).length;
    return [
      {
        mode: r.mode,
        choice:index,
        minutes: result.doorToDoorMinutes,
        incomplete: !!shape?.missing,
        walks: segments.filter(s => s.kind==="walk").length,
        margin: result.remainingMinutes,
        transfers: transfers == null ? undefined : Math.max(0, transfers - 1),
        preferred: preferred === r.mode,
        tight: result.remainingMinutes < TIGHT_REMAINING_MINUTES,
        simulated: r.source === "synthetic",
      },
    ];
    });
  });
  // Avoid ranking unlike evidence (a simulated taxi vs a measured drive).
  // First preserve the buffer, then honor a saved preference. For close
  // alternatives prefer fewer known transfers, without inventing a time cost.
  const comparable = candidates.filter((c) => c.simulated === (reading.source === "synthetic"));
  // A within-mode rescue should stay visible even if a car is quicker.
  const rescue = comparable.filter(c=>c.mode===selection.mode && c.choice!==selection.choice);
  const relevant = plan.remainingMinutes!=null && plan.remainingMinutes<0 && rescue.length ? rescue : comparable;
  const complete = relevant.filter(c=>!c.incomplete);
  const eligible = complete.length ? complete : relevant;
  const safe = eligible.filter((c) => !c.tight);
  const pool = safe.length ? safe : eligible;
  const max = Math.max(...pool.map((c) => c.margin));
  const preferredPool = pool.filter(c => c.preferred && max - c.margin <= 5);
  const best = (preferredPool.length ? preferredPool : pool)
      .filter((c) => max - c.margin <= 5)
      .sort((a, b) => (a.transfers ?? Infinity) - (b.transfers ?? Infinity) || a.walks - b.walks || b.margin - a.margin)[0];
  return { reading, plan, assess, best };
}
