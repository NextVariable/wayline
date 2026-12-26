import AMapLoader from "@amap/amap-jsapi-loader";
import { useEffect, useRef, useState } from "react";
import {
  Plus,Minus,Layers,
  MapPinned, ArrowUpRight,
  Sun,
  LocateFixed,
  Maximize2,
} from "lucide-react";
import type { AMapInstance, AMapSdk, AMapOverlay } from "../lib/amapTypes";
import type { RouteShape } from "../lib/routeShapes";
import { amap, type Coord, type Visit } from "./personalAgenda";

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
    setLoaded(false);
    setValue(undefined);
    const timer = setTimeout(() => {
      disposed = true;
      setValue(undefined);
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
        onStatus("已初始化 · 等待底图");
        map.on("complete", () => {
          if (!disposed) {clearTimeout(timer); setLoaded(true); onStatus("底图已加载")}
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
  const targets=rows.flatMap((v,i)=>v.to?[{...v.to,index:i+1,active:v.id===selected?.id}]:[]);
  targets.sort((a,b)=>Number(b.active)-Number(a.active));
  const webpage=new URL("https://uri.amap.com/marker");
  webpage.searchParams.set("markers",targets.slice(0,10).map(p=>[p.lng,p.lat,(p.active?"当前 · ":"地点 ")+p.index].join(",")).join("|"));
  webpage.searchParams.set("src","Wayline");
  webpage.searchParams.set("callnative","0");
  const webOnly=(!key||failed)&&targets.length>0;
  return <div className="r3-map">
    <div ref={ref} className="live-canvas" aria-label="高德行程地图" />
    {webOnly&&<div className="amap-web">
      <iframe title="高德网页版 · 行程地点" src={webpage.href} referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"/>
      <div className="web-rail"><a href={webpage.href} target="_blank" rel="noreferrer">高德网页版 · {targets.length>10?"前 10 个地点":"独立打开"} <ArrowUpRight/></a>
        <button onClick={failed?()=>setRetry(n=>n+1):info}>{failed?"重试地图":"查看连接"}</button>
      </div>
    </div>}
    {!loaded&&!webOnly&&<section className="map-status" aria-live="polite">
      <MapPinned/>
      <h2>{failed?"高德地图加载超时或失败":key?"正在打开高德地图":"高德地图未配置"}</h2>
      <p>{failed?"你仍可以查看行程。":!key?"连接高德后，可在这里查看地点和路线。":""}</p>
      {(failed||!key)&&<div>
        <button onClick={failed?()=>setRetry(n=>n+1):info}>{failed?"重新加载":"查看连接"}</button>
        {selected?.to&&<a target="_blank" rel="noreferrer" href={amap(selected.to)}>在高德查看<ArrowUpRight/></a>}
      </div>}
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
