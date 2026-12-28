import AMapLoader from "@amap/amap-jsapi-loader";
import { useEffect, useRef, useState } from "react";
import {
  Plus,Minus,Layers,
  MapPinned,
  Sun,
  LocateFixed,
  Maximize2,
} from "lucide-react";
import type { AMapInstance, AMapSdk, AMapOverlay } from "../lib/amapTypes";
import { dayStyle, describeStyle, fitInsets, labelOffset, requestedStyle } from "./liveMapView";
import "./liveMapView.css";
import type { RouteShape } from "../lib/routeShapes";
import { clock, dayOf, type Coord, type Visit } from "./personalAgenda";

type Props = {
  day:string;
  overview:boolean;overviewChange:(value:boolean)=>void;
  menu:React.ReactNode;
  info:()=>void;
  trips:()=>void;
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
  onStatus,day,menu,trips,info,overview,overviewChange,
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
  const [value, setValue] = useState<{
    sdk: AMapSdk;
    map: AMapInstance & {getMapStyle?: () => string};
    webgl?: boolean;
  }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [fit, setFit] = useState(0);
  const [loaded, setLoaded]=useState(false);
  const [whole, setWhole] = useState(false);
  const key = import.meta.env.VITE_AMAP_KEY;
  const custom = dayStyle(import.meta.env.VITE_AMAP_DAY_STYLE);
  const selectedStyle = dark ? "dark" : custom;
  const desired = useRef(selectedStyle);
  desired.current = selectedStyle;
  const applied = useRef({id:"",since:0});
  const camera = useRef<{map:AMapInstance; key:string; route?: RouteShape} | null>(null);
  const selectedAt = useRef(-Infinity);
  const bar = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    if (!key || !ref.current) {
      onStatus("未连接 · 缺少 JS Key 或安全码");
      return;
    }
    onStatus("正在加载");
    let disposed = false,
      map: AMapInstance | undefined;
    setFailed(false);
    setLoaded(false);
    setValue(undefined);
    const timer = setTimeout(() => {
      disposed = true;
      setValue(undefined);
      onStatus("地图连接超时");
      setFailed(true);
    }, 12500);
    // Only probe a disposable canvas. Calling getContext() on a map canvas
    // could create a new context and produce a false positive.
    let supported: boolean | undefined;
    if (custom !== "normal") {
      try {
        const gl = document.createElement("canvas").getContext("webgl");
        supported = !!gl && !gl.isContextLost();
        if (supported) Object.assign(window, {forceWebGL:true});
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
      } catch { supported = undefined; }
    }
    AMapLoader.load({ key, version: "2.0", plugins: ["AMap.AutoComplete"] })
      .then((sdk: AMapSdk & {Browser?:{isWebGL?:boolean}}) => {
        if (disposed || !ref.current) return;
        const webgl = sdk.Browser?.isWebGL ?? supported;
        const id = webgl === false ? "normal" : desired.current;
        applied.current = {id,since:performance.now()};
        map = new sdk.Map(ref.current, {
          viewMode: "2D",
          resizeEnable: true,
          mapStyle: "amap://styles/" + id,
          zoom: 5,
          showIndoorMap: false,
        });
        onStatus("已初始化 · 等待底图");
        map.on("complete", () => {
          if (!disposed) {clearTimeout(timer); setLoaded(true)}
        });
        setValue({ sdk, map, webgl });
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
  }, [key, retry, onStatus, custom]);
  useEffect(() => {
    if (!value) return;
    const id = value.webgl === false ? "normal" : selectedStyle;
    if (applied.current.id !== id) {
      const since = performance.now();
      try {
        value.map.setMapStyle("amap://styles/" + id);
        applied.current = {id, since};
      } catch {
        onStatus("底图样式切换失败 · 保留当前地图");
        return;
      }
    }
    if (!loaded) return;
    const status = () => {
      let reported: string | undefined;
      try { reported = value.map.getMapStyle?.(); } catch { /* SDK has no usable getter */ }
      const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const requested = requestedStyle(entries, id, applied.current.since, window.location.origin);
      onStatus(describeStyle(selectedStyle, reported, value.webgl, requested));
    };
    status();
    const timer = window.setTimeout(status, 1500);
    value.map.on("complete", status);
    return () => { clearTimeout(timer); value.map.off("complete", status); };
  }, [value, loaded, selectedStyle, onStatus]);
  const pins = JSON.stringify(
    rows.flatMap((x, i) => (x.to ? [{ id: x.id, n: i + 1, ...x.to }] : [])),
  );
  const origin = JSON.stringify(from),
    position = JSON.stringify(location);
  useEffect(() => {
    if (!value) return;
    const { map, sdk } = value;
    const overlays: AMapOverlay[] = [];
    let label: HTMLSpanElement | undefined;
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
        label = document.createElement("span");
        label.textContent = p.name;
        pin.append(label);
      }
      const m = new sdk.Marker({
        position: [p.lng, p.lat],
        content: pin,
        anchor: "center",
        zIndex: primary ? 140 : 105,
      });
      if (id) {
        m.on("click", () => { selectedAt.current = performance.now(); pick.current(id); });
        pin.onkeydown = event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            pick.current(id);
          }
        };
      } else {
        pin.tabIndex = -1;
        pin.style.pointerEvents = "none";
      }
      overlays.push(m);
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
    const host = map.getContainer();
    const headerEnd = () => (bar.current?.getBoundingClientRect().bottom ?? 0) - host.getBoundingClientRect().top;
    const layoutLabel = () => {
      if (!label || !dest) return;
      const pixel = map.lngLatToContainer?.([dest.lng, dest.lat]);
      if (!pixel) return;
      label.hidden = pixel.x < 0 || pixel.x > host.clientWidth || pixel.y < 0 || pixel.y > host.clientHeight;
      if (label.hidden) return;
      label.style.setProperty("--pin-x", labelOffset(pixel.x, host.clientWidth, label.offsetWidth) + "px");
      label.classList.toggle("below", pixel.y < headerEnd() + label.offsetHeight + 32);
    };
    const active = whole ? undefined : route;
    const frame = () => {
      if (!overlays.length || !host.clientWidth || !host.clientHeight) return;
      const mobile = matchMedia("(max-width: 760px)").matches;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      // A route can arrive before "complete" mounts the badge. Reserve its
      // final area on the first fit, using the same threshold as the CSS.
      const padding = fitInsets(host.clientWidth, host.clientHeight, mobile, !!active && host.clientHeight >= 300, headerEnd());
      const zoom = overlays.length === 1 ? 15 : 16;
      const target = map.getFitZoomAndCenterByOverlays?.(overlays, padding, zoom);
      if (target && Number.isFinite(target[0]) && target[1]) map.setZoomAndCenter(target[0], target[1], reduced, 280);
      else map.setFitView(overlays, reduced, padding, zoom);
      layoutLabel();
    };
    const key = JSON.stringify([pins, selected?.id, active ? origin : position, whole, fit]);
    const previous = camera.current;
    let debounce: number | undefined;
    // Rebuilding the overlays for day/night colors must not reset a user pan.
    const render = () => {
      if (previous?.map === map && previous.key === key && previous.route === active) layoutLabel();
      else {
        frame();
        camera.current = {map, key, route:active};
      }
    };
    // AMap may cancel motion started inside a touch-end callback.
    const delay = matchMedia("(pointer: coarse)").matches ? selectedAt.current + 100 - performance.now() : 0;
    const h = requestAnimationFrame(() => {
      if (delay > 0) debounce = window.setTimeout(render, delay);
      else render();
    });
    let width = host.clientWidth, height = host.clientHeight;
    const resize = new ResizeObserver(() => {
      if (width === host.clientWidth && height === host.clientHeight) return;
      width = host.clientWidth;
      height = host.clientHeight;
      clearTimeout(debounce);
      debounce = window.setTimeout(frame, 110);
    });
    resize.observe(host);
    map.on("moveend", layoutLabel);
    map.on("zoomend", layoutLabel);
    return () => {
      cancelAnimationFrame(h);
      clearTimeout(debounce);
      resize.disconnect();
      map.off("moveend", layoutLabel);
      map.off("zoomend", layoutLabel);
      if (overlays.length) map.remove(overlays);
    };
  }, [value, pins, selected?.id, origin, position, route, dark, whole, fit]);
  useEffect(() => {
    setWhole(false);
  }, [route, selected?.id]);
  const scale=(step:number)=>{
    if(value)value.map.setZoom(Math.max(3,Math.min(18,value.map.getZoom()+step)),false);
  };
  const offline=failed||!key;
  return <div className="r3-map">
    <div ref={ref} className="live-canvas" aria-label="高德行程地图" />
    {!loaded&&<section className="map-status" aria-live="polite">
      <MapPinned/>
      <h2>{failed?"地图未能加载":key?"正在连接地图":"个人地图未连接"}</h2>
      {offline&&<>
        <p>{failed?"请检查网络、地图凭据和高德允许的域名。":"连接高德配置后，可在这里查看行程地图。"}</p>
        <div>{failed&&<button onClick={()=>setRetry(n=>n+1)}>重新加载</button>}
          <button onClick={info}>{failed?"检查连接":"恢复个人地图"}</button>
        </div>
        {!!rows.length&&<div className="map-recovery" aria-label="行程地点">
          {rows.map(v=><button key={v.id} aria-pressed={selected?.id===v.id} onClick={()=>onPick(v.id)}>
            <time>{dayOf(v.start).slice(5).replace("-","/")}　{clock(v.start)}</time>
            <span>{v.to?.name||v.where||v.title}</span>
          </button>)}
        </div>}
      </>}
    </section>}
    <div ref={bar} className="r3-switch">
      {loaded&&value&&route?<><button className={whole?"on":""} aria-pressed={whole} onClick={()=>{setWhole(true);setFit(n=>n+1)}}>全天地点</button>
      <button className={!whole?"on":""} aria-pressed={!whole} onClick={()=>{setWhole(false);setFit(n=>n+1)}}>当前路段</button></>:<>
      <button className={overview?"on":""} aria-pressed={overview} onClick={()=>{if(!rows.length)trips();else {overviewChange(true);setFit(n=>n+1)}}}>全部地点</button><button className={overview?"":"on"} aria-pressed={!overview} onClick={()=>{overviewChange(false);setFit(n=>n+1)}}>{Number(day.slice(5,7))}月{Number(day.slice(8,10))}日</button></>}
    </div>

    {loaded&&value&&route&&!whole&&<div className="atlas-time">{Math.ceil(route.duration/60)} 分钟　{(route.distance/1000).toFixed(1)} km</div>}
    <div className="r3-tools">
      <button aria-label="明暗切换" onClick={toggle}>{dark?<Sun/>:<Layers/>}</button>
      <button aria-label="我的位置" disabled={busy} onClick={locate}><LocateFixed/></button>
      {loaded&&<div className="r3-zoom"><button aria-label="放大" onClick={()=>scale(1)}><Plus/></button><button aria-label="缩小" onClick={()=>scale(-1)}><Minus/></button></div>}
      {value&&<button aria-label="全览地点" onClick={()=>{setWhole(true);setFit(n=>n+1)}}><Maximize2/></button>}
    </div>
    <div className="atlas-mobile">{menu}</div>
  </div>
}
