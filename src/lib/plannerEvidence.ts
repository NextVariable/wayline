import {validShapes} from "./routeShapes";
import type { PlannerResult, RoadPrediction, RouteTiming } from "../types/place";

type RouteEvidence = NonNullable<PlannerResult["routeEvidence"]>;
type RouteLeg = RouteEvidence["legs"][number];
type RoutePoint = RouteLeg["points"][number];

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string" && value.length < 4000;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const nonnegative = (value: unknown): value is number => finite(value) && value >= 0;

function isRoutePoint(value: unknown): value is RoutePoint {
  return record(value) && finite(value.latitude) && Math.abs(value.latitude) <= 90 &&
    finite(value.longitude) && Math.abs(value.longitude) <= 180;
}

function isRouteLeg(value: unknown): value is RouteLeg {
  return record(value) && text(value.from) && text(value.to) &&
    (value.alternatives===undefined || validShapes(value.alternatives)) && nonnegative(value.duration) && nonnegative(value.distance) &&
    Array.isArray(value.points) && value.points.length <= 100000 && value.points.every(isRoutePoint);
}

const timings: RouteTiming[] = ["forecast-road", "query-time-road", "scheduled-transit", "historical-reference", "walking"];
const timestamp = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));

function normalizePrediction(value: unknown): RoadPrediction | undefined {
  if (!record(value) || !timestamp(value.departure)) return;
  const { departure, sampleRange } = value;
  if (record(sampleRange) && nonnegative(sampleRange.min) && nonnegative(sampleRange.max) && sampleRange.max >= sampleRange.min &&
      nonnegative(sampleRange.count) && sampleRange.count >= 2 && timestamp(sampleRange.until))
    return { departure, sampleRange:{min:sampleRange.min,max:sampleRange.max,count:sampleRange.count,until:sampleRange.until} };
  return { departure };
}

export function normalizeRouteEvidence(value: unknown): RouteEvidence | undefined {
  if (!record(value) || value.source !== "amap" || !nonnegative(value.observedAt)) return;
  const { legs, mode, scope, observedAt } = value;
  if (!Array.isArray(legs) || legs.length > (scope === "joint" ? 64 : 11) || !legs.every(isRouteLeg)) return;
  const timing = timings.find(candidate => candidate === value.timing);
  const prediction = timing === "forecast-road" ? normalizePrediction(value.prediction) : undefined;
  if (timing === "forecast-road" && (!prediction || mode !== "driving")) return;
  return {
    source: "amap",
    timing,
    prediction,
    observedAt,
    legs,
    ...(scope === "joint" ? { scope } : {}),
    ...(mode === "driving" || mode === "walking" || mode === "transit" ? { mode } : {}),
  };
}
