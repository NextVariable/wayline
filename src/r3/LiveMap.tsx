import AMapLoader from "@amap/amap-jsapi-loader";
import { useEffect, useRef, useState } from "react";
import {
  Map as MapIcon,
  Moon,
  Sun,
  LocateFixed,
  Maximize2,
} from "lucide-react";
import type { AMapInstance, AMapSdk, AMapOverlay } from "../lib/amapTypes";
import type { RouteShape } from "../lib/routeShapes";
import type { Coord, Visit } from "./personalAgenda";

type Props = {
  onStatus: (text: string) => void;
  rows: Visit[];
  selected?: Visit;
  onPick: (id: string) => void;
  from?: Coord;
  route?: RouteShape;
  dark: boolean;
  toggle: () => void;
  locate: () => void;
  location?: Coord;
  busy: boolean;
};

export default function LiveMap({
  onStatus,
  rows,
  selected,
  onPick,
  from,
  route,
  dark,
  toggle,
  locate,
  location,
  busy,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState<{ sdk: AMapSdk; map: AMapInstance }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [fit, setFit] = useState(0);
  const [whole, setWhole] = useState(false);
  const key = import.meta.env.VITE_AMAP_KEY;
  const custom = import.meta.env.VITE_AMAP_DAY_STYLE;
  const style =
    "amap://styles/" +
    (dark ? "dark" : /^[a-f0-9]{32}$/i.test(custom) ? custom : "fresh");
  const first = useRef(style);
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    if (!key || !ref.current) {
      onStatus("未载入地图配置");
      return;
    }
    onStatus("正在加载");
    let disposed = false,
      map: AMapInstance | undefined;
    setFailed(false);
    const timer = setTimeout(() => {
      disposed = true;
      onStatus("地图连接超时");
      setFailed(true);
    }, 12500);
    AMapLoader.load({ key, version: "2.0", plugins: ["AMap.AutoComplete"] })
      .then((sdk: AMapSdk) => {
        if (disposed || !ref.current) return;
        map = new sdk.Map(ref.current, {
          viewMode: "2D",
          resizeEnable: true,
          mapStyle: first.current,
          zoom: 5,
          showIndoorMap: false,
        });
        clearTimeout(timer);
        onStatus("已初始化 · 等待底图");
        map.on("complete", () => {
          if (!disposed) onStatus("底图已加载");
        });
        setValue({ sdk, map });
      })
      .catch(() => {
        clearTimeout(timer);
        if (!disposed) {
          onStatus("地图加载失败");
          setFailed(true);
        }
      });
    return () => {
      disposed = true;
      clearTimeout(timer);
      map?.destroy();
    };
  }, [key, retry, onStatus]);
  useEffect(() => {
    value?.map.setMapStyle(style);
  }, [value, style]);
  const pins = JSON.stringify(
    rows.flatMap((x, i) => (x.to ? [{ id: x.id, n: i + 1, ...x.to }] : [])),
  );
  const origin = JSON.stringify(from),
    position = JSON.stringify(location);
  useEffect(() => {
    if (!value) return;
    const { map, sdk } = value;
    const overlays: AMapOverlay[] = [];
    const markers: AMapOverlay[] = [];
    const coords = new Set<string>();
    const marker = (p: Coord, id: string, n: string, primary: boolean) => {
      const code = p.lng + "," + p.lat;
      if (coords.has(code)) return;
      coords.add(code);
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "live-pin" + (primary ? " chosen" : "");
      pin.setAttribute("aria-label", p.name);
      pin.textContent = n;
      if (primary) {
        const label = document.createElement("span");
        label.textContent = p.name;
        pin.append(label);
      }
      const m = new sdk.Marker({
        position: [p.lng, p.lat],
        content: pin,
        anchor: "center",
        zIndex: primary ? 140 : 105,
      });
      if (id) m.on("click", () => pick.current(id));
      overlays.push(m);
      markers.push(m);
    };
    const points = JSON.parse(pins) as (Coord & { id: string; n: number })[];
    const dest = points.find((p) => p.id === selected?.id);
    if (dest) marker(dest, dest.id, String(dest.n), true);
    if (!whole && route && origin) {
      marker(JSON.parse(origin), "", "起", false);
      route.segments.forEach((s) => {
        const foot = s.kind === "walk";
        overlays.push(
          new sdk.Polyline({
            path: s.path,
            strokeColor: foot ? "#487698" : dark ? "#7acaff" : "#165af2",
            strokeStyle: foot ? "dashed" : "solid",
            strokeWeight: foot ? 4 : 7,
            showDir: !foot,
            isOutline: true,
            outlineColor: dark ? "#172130" : "#ffffff",
            borderWeight: 2,
            lineJoin: "round",
            lineCap: "round",
            zIndex: 60,
          }),
        );
      });
    } else {
      for (const p of points) marker(p, p.id, String(p.n), false);
      if (position) marker(JSON.parse(position), "", "我", false);
    }
    if (overlays.length) map.add(overlays);
    const frame = () => {
      if (markers.length === 1 && dest && !route)
        map.setZoomAndCenter(15, [dest.lng, dest.lat], false, 360);
      else if (overlays.length)
        map.setFitView(overlays, false, [98, 55, 75, 55], 16);
    };
    const h = requestAnimationFrame(frame);
    const resize = new ResizeObserver(frame);
    resize.observe(map.getContainer());
    return () => {
      cancelAnimationFrame(h);
      resize.disconnect();
      if (overlays.length) map.remove(overlays);
    };
  }, [value, pins, selected?.id, origin, position, route, dark, whole, fit]);
  useEffect(() => {
    setWhole(false);
  }, [route, selected?.id]);
  return (
    <div className="r3-map">
      <div ref={ref} className="live-canvas" aria-label="高德行程地图" />
      {!value && (
        <div className="live-unavailable">
          <MapIcon size={32} />
          {!key
            ? "高德网页地图密钥未载入"
            : failed
              ? "高德地图加载失败"
              : "正在连接高德地图…"}
          {failed && (
            <button
              onClick={() => {
                setRetry((v) => v + 1);
              }}
            >
              重试
            </button>
          )}
        </div>
      )}
      {route && (
        <div className="r3-switch">
          {["当前路段", "全天地点"].map((x, i) => (
            <button
              key={x}
              className={whole === !!i ? "on" : ""}
              onClick={() => setWhole(!!i)}
            >
              {x}
            </button>
          ))}
        </div>
      )}
      <div className="r3-tools">
        <button aria-label="明暗切换" onClick={toggle}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <button aria-label="我的位置" disabled={busy} onClick={locate}>
          <LocateFixed />
        </button>
        <button
          aria-label="全览地点"
          onClick={() => {
            setWhole(true);
            setFit((n) => n + 1);
          }}
        >
          <Maximize2 />
        </button>
      </div>
    </div>
  );
}
