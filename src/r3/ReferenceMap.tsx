import {readyMap} from "./mapMode";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ArrowUpRight,
  LocateFixed,
  Minus,
  Moon,
  Plus,
  Sun,
  TrainFront,
  CarFront,
  Maximize2,
} from "lucide-react";
import {
  point, navUrl,
  coords,
  ends,
  type Key,
  type Leg,
  type Option,
} from "./journey";
import { wgsToGcj } from "../lib/trackCoordinates";

const sh: Key[] = ["station", "hku", "west", "zhangjiang", "hotel"];
const tomorrow: Key[] = ["hotel", "ckgsb", "hongqiao"];
const su: Key[] = ["campus", "sip"];
const regional: Key[] = ["sip", "station", "hotel", "hongqiao"];
const reduce = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export function TravelMap({
  leg,
  choice,
  focus,
  region,
  dark,
  toggle,
  onPick,
  detail,
  all,
  jam, degraded, restore,
}: {
  degraded?:string; restore?:()=>void;
  leg: Leg;
  choice?: Option;
  focus: boolean;
  region: boolean;
  dark: boolean;
  toggle: () => void;
  onPick: (id: Key) => void;
  detail: () => void;
  all: (whole?: boolean) => void;
  jam: number;
}) {
  const element = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    geo = useRef<L.CircleMarker | null>(null);
  const [reset, resetView] = useState(0),
    [status, setStatus] = useState("加载底图"),
    [notice, setNote] = useState(""),
    [tiles, retry] = useState(0);
  const [from, to] = ends(leg),
    keys = region
      ? regional
      : su.includes(from)
        ? su
        : from === "hotel" || from === "ckgsb"
          ? tomorrow
          : sh;
  const pick = useRef(onPick),
    inspect = useRef(detail);
  pick.current = onPick;
  inspect.current = detail;
  const memory = useRef<{ id: string; center: L.LatLng; zoom: number } | null>(
    null,
  );
  useEffect(() => {
    const m = L.map(element.current!, {
      attributionControl: false,
      zoomControl: false,
      zoomSnap: 0.1,
      minZoom: 7,
      maxZoom: 17,
      zoomDelta: 0.6,
      preferCanvas: false,
      fadeAnimation: !reduce(),
      zoomAnimation: !reduce(),
    }).setView([31.203, 121.49], 11);
    map.current = m;
    const ro = new ResizeObserver(() =>
      m.invalidateSize({ pan: true, animate: false }),
    );
    ro.observe(element.current!);
    return () => {
      ro.disconnect();
      map.current = null;
      m.remove();
      geo.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current!;
    let success = false;
    const layer = L.tileLayer(
      "https://wprd0{s}.is.autonavi.com/appmaptile?x={x}&y={y}&z={z}&size=1&scl=1&style=7",
      {
        subdomains: "1234",
        minZoom: 7,
        maxZoom: 17,
        keepBuffer: 1,
        className: "r3-amap",
        updateWhenIdle: true,
        referrerPolicy: "strict-origin-when-cross-origin",
      },
    );

    const missing = () => {
      if (!success) setStatus("底图暂不可用 · 重试");
    };
    const timer = setTimeout(missing, 6500);
    setStatus("加载底图");
    layer
      .on("tileload", () => {
        if (!success) {
          success = true;

          setStatus("");
          m.getContainer().dataset.amap="standard";
          readyMap("standard");
        }
      })
      .on("load", missing)
      .addTo(m);
    return () => {
      clearTimeout(timer);
      layer.off();
      layer.remove();

    };
  }, [tiles]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNote(""), 3800);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    const m = map.current!,
      state = memory.current;
    const id = [leg, region, reset].join(".");
    const narrow = m.getSize().x < 650;
    const target = focus && !region ? [from, to] : keys;
    const bounds = L.latLngBounds(target.map(coords));
    if (!region) {
      for (const stop of choice?.stages ?? [])
        bounds.extend([stop.xy[1], stop.xy[0]]);
      for (const segment of choice?.shape?.segments ?? [])
        for (const [x, y] of segment.path) bounds.extend([y, x]);
    }
    const options = {
      paddingTopLeft: L.point(
        narrow ? 48 : 128,
        Math.min(m.getSize().y * 0.28, narrow ? 78 : 136),
      ),
      paddingBottomRight: L.point(
        narrow ? 48 : 136,
        Math.min(m.getSize().y * 0.26, narrow ? 67 : 155),
      ),
      maxZoom: 14.8,
      animate: !reduce() && !!m.getContainer().dataset.moved,
      duration: 0.5,
    };
    m.stop();
    if (!focus && state?.id === id && state.zoom >= 7) {
      m.setView(state.center, state.zoom, { animate: options.animate });
      memory.current = null;
    } else {
      if (
        focus &&
        m.getContainer().dataset.moved &&
        !region &&
        state?.id !== id
      )
        memory.current = { id, center: m.getCenter(), zoom: m.getZoom() };
      else if (!focus) memory.current = null;
      m.fitBounds(bounds, options);
    }
    m.getContainer().dataset.moved = "1";
  }, [focus, keys, from, to, leg, reset, region, choice]);
  useEffect(() => {
    const m = map.current!,
      g = L.layerGroup().addTo(m),
      active = !region && focus ? [from, to] : keys;
    const shadow = {
      className: "r3-line-edge",
      color: dark ? "#101d32" : "white",
      weight: 8,
      opacity: 0.92,
      interactive: false,
    };
    if (!region && choice?.shape) {
      let center: L.LatLng;
      const shape = choice?.shape;
      if (shape) {
        for (const part of shape.segments) {
          const pts = part.path.map(([x, y]) => L.latLng(y, x));
          L.polyline(pts, { ...shadow, weight: 10 }).addTo(g);
        }
        for (const part of shape.segments) {
          const pts = part.path.map(([x, y]) => L.latLng(y, x));
          L.polyline(pts, {
            color: dark ? "#77b5ff" : "#1e64fa",
            weight: part.kind === "walk" ? 4 : 6.5,
            dashArray: part.kind === "walk" ? "3 7" : undefined,
            interactive: false,
          }).addTo(g);
          if (part.kind !== "walk")
            L.polyline(pts, {
              weight: 2.5,
              color: "#def7ff",
              dashArray: "14 150",
              opacity: 0.9,
              className: "r3-trace",
              interactive: false,
            }).addTo(g);
        }
        for (const t of shape.traffic)
          if (t.traffic && t.traffic !== "畅通")
            L.polyline(
              t.path.map(([x, y]) => L.latLng(y, x)),
              {
                weight: 6,
                color: t.traffic === "缓行" ? "#f29948" : "#e65d3c",
                interactive: false,
              },
            ).addTo(g);
        const mid = shape.segments[Math.floor(shape.segments.length / 2)].path;
        const [lng, lat] = mid[Math.floor(mid.length / 2)];
        center = L.latLng(lat, lng);
      } else return;
      const pill = document.createElement("button");
      pill.className = "r3-route-badge";
      pill.textContent = choice
        ? (choice.mode === "driving" ? "打车" : "公交") +
          "  " +
          (choice.mins + jam) +
          " 分钟"
        : "比较交通";
      if (jam) {
        const plus = document.createElement("em");
        plus.textContent = "模拟 +" + jam + " 分";
        pill.append(plus);
      }
      pill.onclick = () => inspect.current();
      const badge = L.marker(center, {
        keyboard: false,
        icon: L.divIcon({
          className: "r3-bubble",
          html: pill,
          iconSize: [1, 1],
          iconAnchor: [0, choice?.stages ? -28 : -12],
        }),
      }).addTo(g);
      if (
        active.length > 2 &&
        m
          .latLngToContainerPoint(coords(from))
          .distanceTo(m.latLngToContainerPoint(coords(to))) < 70
      )
        badge.remove();
    }
    const nodes = active.map((key, i) => {
      const id = region ? i + 1 : keys.indexOf(key) + 1,
        selected = !region && (key === from || key === to);
      const btn = document.createElement("button");
      btn.className = "r3-stop" + (selected ? " selected" : "");
      btn.setAttribute("aria-label", point(key).name);
      btn.onclick = () => pick.current(key);
      const number = document.createElement("b");
      number.textContent = String(id);
      btn.append(number);
      const caption = document.createElement("span");
      caption.textContent = point(key).label;
      btn.append(caption);
      const mark = L.marker(coords(key), {
        keyboard: false,
        zIndexOffset: selected ? 500 : 0,
        icon: L.divIcon({
          className: "r3-poi",
          html: btn,
          iconSize: [40, 40],
          iconAnchor: [20, 20],
        }),
      }).addTo(g);
      return { key, mark, caption, selected };
    });
    const arrange = () => {
      const size = m.getSize(),
        xy = (p: L.LatLng) => m.latLngToContainerPoint(p);
      const rects = nodes.map((n) => {
        const p = xy(n.mark.getLatLng());
        return [p.x - 15, p.y - 15, p.x + 15, p.y + 15];
      });
      rects.push(
        [0, 0, size.x, 62],
        [size.x - 65, size.y - 150, size.x, size.y],
      );
      const bubble = m
        .getContainer()
        .querySelector<HTMLElement>(".r3-route-badge");

      const parent = m.getContainer().getBoundingClientRect();
      const fits = (x: number, y: number, w: number, h: number) =>
        x >= 4 &&
        y >= 56 &&
        x + w <= size.x - 4 &&
        y + h <= size.y - (size.x < 650 ? 39 : 8) &&
        !rects.some(([a, b, c, d]) => x < c && x + w > a && y < d && y + h > b);
      for (const el of m
        .getContainer()
        .querySelectorAll<HTMLElement>(".r3-transfer")) {
        const b = el.getBoundingClientRect();
        const x = b.left - parent.left,
          y = b.top - parent.top;
        const show = fits(x, y, b.width, b.height);
        el.style.visibility = show ? "visible" : "hidden";
        if (show) rects.push([x - 3, y - 4, x + b.width + 3, y + b.height + 4]);
      }
      if (bubble) {
        bubble.style.visibility = "hidden";
        bubble.style.left = "0px";
        bubble.style.top = "0px";
        const r = bubble.getBoundingClientRect();
        for (const [dx, dy] of [
          [0, 0],
          [-60, 0],
          [60, 0],
          [0, 27],
          [0, -88],
          [-45, -78],
          [45, -78],
        ]) {
          const x = r.left - parent.left + dx,
            y = r.top - parent.top + dy;
          if (!fits(x, y, r.width, r.height)) continue;
          Object.assign(bubble.style, {
            left: dx + "px",
            top: dy + "px",
            visibility: "visible",
          });
          rects.push([x - 3, y - 3, x + r.width + 3, y + r.height + 3]);
          break;
        }
      }
      for (const n of [...nodes].sort(
        (a, b) => Number(b.selected) - Number(a.selected),
      )) {
        const p = xy(n.mark.getLatLng()),
          w = n.caption.offsetWidth + 4;
        n.caption.style.visibility = "hidden";
        for (const [x, y] of [
          [-w / 2, -43],
          [-w / 2, 19],
          [19, -10],
          [-w - 19, -10],
          [-w + 12, 19],
          [-12, -43],
        ]) {
          const l = p.x + x,
            t = p.y + y;
          if (
            l < 3 ||
            t < 3 ||
            l + w > size.x - 3 ||
            t + 20 > size.y - 4 ||
            rects.some(
              ([a, b, c, d]) => a < l + w && c > l && b < t + 21 && d > t,
            )
          )
            continue;
          rects.push([l, t, l + w, t + 21]);
          Object.assign(n.caption.style, {
            visibility: "visible",
            left: x + 22 + "px",
            top: y + 20 + "px",
          });
          break;
        }
      }
    };
    m.on("moveend resize zoomend", arrange);
    const handle = requestAnimationFrame(arrange);
    return () => {
      cancelAnimationFrame(handle);
      m.off("moveend resize zoomend", arrange);
      g.remove();
    };
  }, [keys, focus, choice, region, from, to, dark, jam]);
  function locate() {
    const m = map.current!;
    if (!navigator.geolocation) {
      setNote("此设备不能定位，继续使用计划地点");
      return;
    }
    setNote("正在定位…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (map.current !== m) return;
        const [x, y] = wgsToGcj(p.coords.longitude, p.coords.latitude);
        geo.current?.remove();
        geo.current = L.circleMarker([y, x], {
          radius: 8,
          color: "white",
          fillColor: "#1669fa",
          fillOpacity: 1,
        }).addTo(m);
        m.setView([y, x], 14);
        setNote("仅显示这次位置，未更改起点");
      },
      () => setNote("无法获取位置，仍以计划地点估算"),
      { timeout: 7000, maximumAge: 0 },
    );
  }
  return (
    <div className="r3-map">
      <div className="r3-canvas" ref={element} aria-label="出行地图" />
      <div className="r3-switch">
        <button className={region ? "on" : ""} onClick={() => all(true)}>
          <svg
            aria-hidden="true"
            className="r3-fold"
            viewBox="0 1 32 23"
            fill="currentColor"
          >
            <path d="M1.5 7.25 11.8 3l8.15 4.25v8l-1.25.5V8l-6.95-3.6L2.75 8v12l9.65-3.75 9.35 4.15 7.5-3.25V4.8l-8.3 3.15.58-1.47L30.5 3v15l-8.78 3.8-9.34-4.16L1.5 21.9Z" />
          </svg>
          整趟行程
        </button>
        <button
          onClick={() => {
            if (region || focus) all(false);
            resetView((v) => v + 1);
          }}
          className={!region && !focus ? "on" : ""}
        >
          {region ? "返回当天" : focus ? "全日视野" : eventsDate(leg)}
        </button>
      </div>
      <div className="r3-tools">
        <button onClick={toggle} aria-label="切换深浅色">
          {dark ? <Sun /> : <Moon />}
        </button>
        <button aria-label="恢复视野" onClick={() => resetView((v) => v + 1)}>
          <Maximize2 />
        </button>
        <button onClick={locate} aria-label="定位">
          <LocateFixed />
        </button>
        <div className="r3-zoom">
          <button onClick={() => map.current?.zoomIn()} aria-label="放大">
            <Plus />
          </button>
          <button onClick={() => map.current?.zoomOut()} aria-label="缩小">
            <Minus />
          </button>
        </div>
      </div>
      <div className="r3-source">
        {restore&&<button onClick={restore}>{degraded}失败 · 重试主图</button>}
        {status ? (
          <button onClick={() => retry((v) => v + 1)}>{status}</button>
        ) : (
          <span>高德基础图 © AutoNavi</span>
        )}
        <span>
          {region ? "车站与住宿" : choice?.shape ? "高德路线" : "仅显示地点"}
          <a href={navUrl(leg,choice?.mode??"driving")} target="_blank" rel="noreferrer">在高德查看路线 ↗</a>
        </span>
      </div>
      {notice && <div className="r3-notice">{notice}</div>}
      {!region && (
        <button className="r3-map-info" onClick={detail}>
          {choice?.mode === "transit" ? <TrainFront /> : <CarFront />}{" "}
          {choice ? "路线详情" : "比较交通"} <ArrowUpRight />
        </button>
      )}
    </div>
  );
}
function eventsDate(l: Leg) {
  return ["sip-campus", "hotel-ckgsb", "ckgsb-hongqiao"].includes(l)
    ? "12月6日"
    : "12月5日";
}
