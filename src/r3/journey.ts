import {viaSDK} from "./sdkRoutes";
import {
  TIME_AWARE_EVENTS as agenda,
  TIME_AWARE_PLACES as venues,
} from "../lib/timeAwareCase";

import { validShapes, type RouteShape } from "../lib/routeShapes";
import observations from "./observations.json";

export type Key = keyof typeof venues;
export type Mode = "driving" | "transit";
export type Leg = keyof typeof observations;
export type Option = {
  mode: Mode;
  mins: number;
  meters: number;
  walk: number;
  via: string[];
  stages?: { name: string; xy: number[]; via: string[] }[];
  shape?: RouteShape;
  observedAt?: number;
};
export type Stop = {
  place: Key;
  start: number;
  end: number;
  day: number;
  title: string;
  id: string;
};
export const keys = Object.keys(venues) as Key[];
const short: Record<Key, string> = {
  campus: "西交利物浦大学",
  sip: "苏州园区站",
  station: "上海站",
  hku: "港大经管学院",
  west: "西岸会展中心",
  zhangjiang: "张江科学之门",
  hotel: "虹桥中心酒店",
  ckgsb: "长江商学院",
  hongqiao: "上海虹桥站",
};
export const point = (id: Key) => {
  const [name, city, lat, lng, address] = venues[id];
  return {
    id,
    name,
    city,
    lat,
    lng,
    address,
    citycode: city === "上海" ? "021" : "0512",
    label: short[id],
  };
};
export const coords = (id: Key): [number, number] => [
  venues[id][2],
  venues[id][3],
];
export const mins = (s: string) =>
  Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
export const hm = (v: number) => {
  const t = ((v % 1440) + 1440) % 1440;
  return (
    (v < 0 ? "前日 " : v >= 1440 ? "次日 " : "") +
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    String(t % 60).padStart(2, "0")
  );
};
export const stops: Stop[] = agenda.map(([id, day, a, b, place, title]) => ({
  place,
  start: mins(a),
  end: mins(b),
  title,
  id,
  day,
}));
export const legs = Object.keys(observations) as Leg[];
export const ends = (key: Leg) => key.split("-") as [Key, Key];
export const events = (key: Leg) => {
  const [a, b] = ends(key);
  const i = stops.findIndex(
    (s, i) => s.place === a && stops[i + 1]?.place === b,
  );
  return [stops[i], stops[i + 1]] as const;
};
export function legFor(s: Stop) {
  return (
    legs.find((l) => events(l)[1].id === s.id) ??
    legs.find((l) => events(l)[0].id === s.id)
  );
}
export function combine(live: Option[], key: Leg): Option[] {
  const raw = observations[key] as Option[];
  return (["driving", "transit"] as const).flatMap((m) =>
    live.some((v) => v.mode === m)
      ? live.filter((v) => v.mode === m)
      : raw.filter((v) => v.mode === m),
  );
}
export function calc(
  start: number,
  deadline: number,
  travel: number,
  reserve: number,
  delta = 0,
) {
  const eta = start + travel + delta,
    margin = deadline - eta;
  return {
    eta,
    margin,
    slack: margin - reserve,
    latest: deadline - reserve - travel,
    leave: start + delta,
  };
}
export function verdict(m: number) {
  return m === 0
    ? "正好准时"
    : m > 0
      ? "提前 " + m + " 分钟"
      : "迟到 " + -m + " 分钟";
}
export const safeTarget = (l: Leg) =>
  ["campus-sip", "ckgsb-hongqiao"].includes(l) ? 25 : 10;
export const staticTour = import.meta.env.MODE === "r3";
export async function queryRoute(
  key: Leg,
  mode: Mode,
  signal: AbortSignal,
): Promise<Option[]> {
  const r=await fetch("/_AMapService/route/"+key+"/"+mode,{signal});
  if (!r.ok) throw Error("offline");
  let payload=await r.json();
  if(payload.source==="sdk"&&payload.id===key&&payload.mode===mode){
    const [from,to]=ends(key);
    payload={id:key,mode,source:"amap",...await viaSDK(point(from),point(to),mode,signal)};
  }
  const shapes:RouteShape[]=payload.alternatives;
  if (payload.id!==key||payload.mode!==mode)throw Error("wrong leg");
  if (
    payload.source !== "amap" ||
    payload.observedAt < Date.now() - 1800000 ||
    payload.observedAt > Date.now() + 60000 ||
    !Number.isFinite(payload.observedAt) ||
    !validShapes(shapes) ||
    !shapes.length
  )
    throw Error("no route");
  return shapes.map((shape) => ({
    mode,
    meters: shape.distance,
    mins: Math.ceil(shape.duration / 60),
    walk: payload.walk?.[shape.index] ?? 0,
    observedAt: payload.observedAt,
    shape,
    via: shape.segments.flatMap((s) =>
      s.line
        ? [s.line + (s.stops ? " · " + s.stops.join(" → ") : "")]
        : s.instruction
          ? [s.instruction]
          : [],
    ),
  }));
}
export function navUrl(leg: Leg, mode: Mode) {
  const url = new URL("https://uri.amap.com/navigation");
  ends(leg).forEach((id, i) => {
    const p = point(id);
    url.searchParams.set(i ? "to" : "from", [p.lng, p.lat, p.name].join(","));
  });
  url.searchParams.set("mode", mode === "driving" ? "car" : "bus");
  url.searchParams.set("coordinate", "gaode");
  url.searchParams.set("callnative", window.innerWidth < 760 ? "1" : "0");
  return url.href;
}
export const modeLabel = (o: Option) =>
  o.mode === "driving" ? "打车" : "公共交通";
export const evidence = (o: Option) =>
  o.observedAt
    ? "高德查询 · " +
      new Date(o.observedAt).toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Shanghai",
      }) +
      (o.mode === "transit" ? " · 查询时刻参考" : "")
    : "高德 12/26 估时 · 非实时";
