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
  const [value, setValue] = useState<{ sdk: AMapSdk; map: AMapInstance }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [fit, setFit] = useState(0);
  const [loaded, setLoaded]=useState(false);
  const [whole, setWhole] = useState(false);
  const key = import.meta.env.VITE_AMAP_KEY;
  const custom = import.meta.env.VITE_AMAP_DAY_STYLE;
  const style =
    "amap://styles/" +
    (dark ? "dark" : /^[a-f0-9]{32}$/i.test(custom) ? custom : "normal");
  const first = useRef(style);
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
    // Custom styles require vector tiles. Allow software WebGL where supported.
    if (/^[a-f0-9]{32}$/i.test(custom)) {
      const gl=document.createElement("canvas").getContext("webgl");
      if(gl){ Object.assign(window,{forceWebGL:true}); gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    }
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
        onStatus("已初始化 · 等待底图");
        map.on("complete", () => {
          if (!disposed) {clearTimeout(timer); setLoaded(true)}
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
  }, [key, retry, onStatus, custom]);
  useEffect(() => {
    value?.map.setMapStyle(style);
  }, [value, style]);
  useEffect(() => {
    if(!loaded)return;
    const status=()=>{
      const requested=performance.getEntriesByType("resource").some(r=>(r as PerformanceResourceTiming).initiatorType!=="fetch"&&/\/v4\/map\/styles(?:\?|$)/.test(r.name));
      const vector=Array.from(ref.current?.querySelectorAll("canvas")??[]).some(c=>c.getContext("webgl")||c.getContext("webgl2"));
      onStatus(!vector?"标准底图 · 当前未启用矢量渲染":dark?"已选择夜间底图":style.endsWith("/normal")?"标准底图 · 未配置专属样式":requested?"矢量底图 · 已请求专属日间样式":"矢量底图 · 专属样式未核实");
    };
    const timer=window.setTimeout(status,1250);
    return ()=>clearTimeout(timer);
  },[loaded,dark,style,onStatus]);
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
    let debounce:number;
    const resize = new ResizeObserver(()=>{clearTimeout(debounce);debounce=window.setTimeout(frame,110)});
    resize.observe(map.getContainer());
    return () => {
      cancelAnimationFrame(h);
      clearTimeout(debounce);
      resize.disconnect();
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
    <div className="r3-switch">
      {loaded&&value&&route?<><button className={whole?"on":""} onClick={()=>setWhole(true)}>全天地点</button>
      <button className={!whole?"on":""} onClick={()=>setWhole(false)}>当前路段</button></>:<>
      <button className={overview?"on":""} onClick={()=>{if(!rows.length)trips();else overviewChange(!overview)}}>全部地点</button><button className={overview?"":"on"} onClick={()=>{overviewChange(false);setFit(n=>n+1)}}>{Number(day.slice(5,7))}月{Number(day.slice(8,10))}日</button></>}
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
