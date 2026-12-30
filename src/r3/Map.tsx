import {registerRouteSdk} from "./sdkRoutes";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AMapSdk, AMapInstance, AMapOverlay } from "../lib/amapTypes";
import {TravelMap as StandardMap} from "./ReferenceMap";
import {describeStyle,requestedStyle} from "./liveMapView";
import {mapMode,readyMap,sunnyDayMode} from "./mapMode";
import {recoverMap,sharedSdk,watchMapStage} from "./mapStartup";
import AMapLoader from "@amap/amap-jsapi-loader";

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
  point,
  navUrl,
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
type PublicSdk=AMapSdk & {Browser?:{isWebGL?:boolean}};
let acquire:(()=>Promise<PublicSdk>)|undefined;
function loadMap(key:string){
  acquire??=sharedSdk<PublicSdk>(
    ()=>AMapLoader.load({key,version:"2.0",plugins:[]}),
    ()=>(AMapLoader as typeof AMapLoader & {reset?:()=>void}).reset?.()
  );
  return acquire();
}
export function TravelMap(props: Parameters<typeof StandardMap>[0] & {alternatives:Option[];inspectRoute:(o:Option)=>void}){
  const [standard,setStandard]=useState("");
  const configRetries=useRef(0);
  useEffect(()=>{
    if(!standard)return;
    return recoverMap(standard,configRetries.current,()=>{
      if(standard.startsWith("配置"))configRetries.current++;
      setStandard("");
    });
  },[standard]);
  const fallback=useCallback((reason:string)=>setStandard(reason),[]);
  useEffect(()=>{
    if(standard!=="高德 SDK"||!acquire)return;
    let active=true;
    // A slow SDK can finish after we have already shown the reference map.
    void acquire().then(()=>{if(active)setStandard("")},()=>{});
    return ()=>{active=false};
  },[standard]);
  return standard?<StandardMap {...props} degraded={standard} restore={()=>{configRetries.current=0;setStandard("")}}/>:<NativeMap {...props} fallback={fallback}/>;
}
function NativeMap({
  fallback, alternatives, inspectRoute,
  leg,
  choice,
  focus,
  region,
  dark,
  toggle,
  onPick,
  detail,
  all,

}: {
  alternatives:Option[];
  inspectRoute:(o:Option)=>void;
  fallback:(reason:string)=>void;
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
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<AMapInstance|null>(null), pin = useRef<AMapOverlay|null>(null);
  const [reset, resetView] = useState(0), [status,setStatus]=useState("正在加载高德地图"), [notice,setNote]=useState(""), [tiles,retry]=useState(0);
  const [native,setNative]=useState<{sdk:AMapSdk;m:AMapInstance}>();
  const [from,to]=ends(leg);
  const [overview,setOverview]=useState<Leg>();
  const closeUp=!region && (focus || overview!==leg);
  const inspect=useRef(inspectRoute);
  inspect.current=inspectRoute;
  const pick=useRef(onPick);
  pick.current=onPick;
  const firstPaintRetry=useRef(false);
  const firstStyleAt=useRef(0);
  const [styleReport,setStyleReport]=useState("");
  const [mode,setMode]=useState(mapMode(undefined,undefined));
  useEffect(()=>{
    const host=element.current;
    if(!host)return;
    let stale=false, m:AMapInstance|undefined;
    const ready=(state:string)=>{
      if(stale||!element.current)return;
      element.current.dataset.mapState=state;
      readyMap(state);
    };
    const abort=new AbortController();
    let stage="配置";
    function fail(){
      if(stale)return;
      stale=true;
      clock.stop();
      abort.abort();
      fallback(stage);
    }
    const clock=watchMapStage(host,()=>{
      if(stale)return;
      if(stage==="底图加载"&&!firstPaintRetry.current){
        firstPaintRetry.current=true;
        retry(v=>v+1);
      }else fail();
    });
    clock.next();
    setStatus("正在加载高德地图");
    setNative(undefined);
    async function start(){
      const res=await fetch("/_AMapService/config",{cache:"no-store",signal:abort.signal});
      if(!res.ok){stage="配置 "+res.status;throw Error()}
      const {key,style}=await res.json();
      if(stale)return;
      if(!/^[a-f0-9]{32}$/i.test(key)){stage="地图密钥";throw Error()}
      let supported:boolean|undefined;
      try{
        const gl=document.createElement("canvas").getContext("webgl");
        supported=!!gl&&!gl.isContextLost();
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
      }catch{supported=false}
      Object.assign(window,{forceWebGL:supported,_AMapSecurityConfig:{serviceHost:location.origin+"/_AMapService"}});
      stage="高德 SDK";
      clock.next();
      const sdk=await loadMap(key);
      if(stale)return;
      registerRouteSdk(sdk);
      clock.next(()=>{
        try{ mount(sdk,style,supported) }catch{fail()}
      });
    }
    function mount(sdk:PublicSdk,style:string,supported:boolean|undefined){
      if(stale)return;
      stage="底图加载";
      const selected=sunnyDayMode(style,sdk.Browser?.isWebGL??supported);
      setMode(selected);
      firstStyleAt.current=performance.now();
      m=new sdk.Map(host!,{center:[121.51,31.2],zoom:11,viewMode:"2D",mapStyle:"amap://styles/"+selected.id,resizeEnable:true,showIndoorMap:false,
        showBuildingBlock:true,buildingAnimation:false,features:["bg","point","road","building"]});
      map.current=m;
      m.on("complete",()=>{
        if(stale)return;
        clock.stop();
        setStatus("");ready("loaded");
      });
      setNative({sdk,m});
    }
    start().catch(fail);
    return ()=>{stale=true;clock.stop();abort.abort();pin.current=null;m?.destroy();map.current=null;};
  },[tiles,fallback]);
  useEffect(()=>{
    setStyleReport("");
    if(!native)return;
    const selected=dark?"dark":mode.id;
    const instance=native.m as AMapInstance & {getMapStyle?:()=>string};
    const since=firstStyleAt.current;
    firstStyleAt.current=performance.now();
    if(instance.getMapStyle?.()!=="amap://styles/"+selected)instance.setMapStyle("amap://styles/"+selected);
    if(dark||selected==="normal")return;
    const check=()=>setStyleReport(describeStyle(selected,instance.getMapStyle?.(),true,
      requestedStyle(performance.getEntriesByType("resource") as PerformanceResourceTiming[],selected,since,location.origin)));
    const observer=typeof PerformanceObserver==="undefined"?null:new PerformanceObserver(check);
    observer?.observe({entryTypes:["resource"]});
    check();
    return ()=>observer?.disconnect();
  },[native,dark,mode]);
  useEffect(()=>{
    if(!native)return;
    const {sdk,m}=native;
    const keys=region?regional:closeUp?[from,to]:su.includes(from)?su:tomorrow.includes(to)&&to!=="hotel"?tomorrow:sh;
    const overlays:AMapOverlay[]=[];
    // GeoHUB controls the basemap. Wayline draws the A route above it (f09b0f2).
    const routes:InstanceType<AMapSdk["Polyline"]>[]=[];
    const width=()=>Math.max(6,Math.min(11,8+(m.getZoom()-12)*1.25));
    const resizeRoutes=()=>{
      const strokeWeight=width();
      for(const line of routes)line.setOptions({strokeWeight});
    };
    if(!region && choice?.shape){
      const others=alternatives.filter(o=>o.mode===choice.mode && o.shape &&
        o.shape.index!==choice.shape?.index && o.observedAt===choice.observedAt).slice(0,2);
      if(closeUp){
        for(const [i,o] of [choice,...others].entries()){
          const parts=o.shape!.segments;
          if(i)for(const part of parts){
            overlays.push(new sdk.Polyline({path:part.path,strokeColor:dark?"#94a8c5":"#8399b3",
              strokeWeight:4,strokeStyle:part.kind==="walk"?"dashed":"solid",
              lineJoin:"round",isOutline:true,outlineColor:dark?"#192c42":"#fff",borderWeight:1,zIndex:60}));
          }
          const points=parts.flatMap(part=>part.path);
          if(!points.length)continue;
          const tag=document.createElement("button");
          tag.type="button";
          tag.className="wl-duration"+(i?" secondary":" primary-route");
          tag.textContent=o.mins+" 分钟 · 路线 "+(o.shape!.index+1);
          tag.onclick=e=>{e.stopPropagation();inspect.current(o)};
          overlays.push(new sdk.Marker({position:points[Math.floor(points.length*[.44,.64,.29][i])],
            content:tag,anchor:i?"bottom-center":"top-center",zIndex:i?105:110}));
        }
      }
      // Join only steps sharing an exact endpoint so the outline has no internal seams.
      const strokes:typeof choice.shape.segments=[];
      for(const part of choice.shape.segments){
        const prev=strokes.at(-1), end=prev?.path.at(-1), start=part.path[0];
        if(prev?.kind==="road" && part.kind==="road" && end && start && end[0]===start[0] && end[1]===start[1])
          prev.path.push(...part.path.slice(1));
        else strokes.push({...part,path:[...part.path]});
      }
      for(const part of strokes){
        const walk=part.kind==="walk";
        const line=new sdk.Polyline({
          path:part.path, lineJoin:"round", lineCap:"round", isOutline:true,
          strokeColor:walk?"#667994":dark?"#5ac9ff":"#1064db",
          strokeWeight:walk?4:width(), strokeOpacity:1,
          strokeStyle:walk?"dashed":"solid", showDir:false,
          outlineColor:walk?"#fff":dark?"#102237":"#083889",
          borderWeight:walk?1:1.6, zIndex:90,
        });
        if(!walk)routes.push(line);
        overlays.push(line);
      }
    }
    if(routes.length)m.on("zoomend",resizeRoutes);
    for(const id of keys){
      const p=point(id),active=id===from||id===to;
      const label=document.createElement("button");
      label.className="wl-poi"+(active?" active":"")+(id===from?" origin":"") + " poi-"+id;
      label.setAttribute("aria-label",p.label);
      label.title=p.label;
      label.dataset.order=String(keys.indexOf(id)+1);
      label.textContent=p.label;
      label.type="button";
      label.onclick=e=>{e.stopPropagation();pick.current(id)};
      const marker=new sdk.Marker({position:[p.lng,p.lat],content:label,anchor:"bottom-center",zIndex:active?150:100});
      overlays.push(marker);
    }
    m.add(overlays);
    const fit=()=>{
      if(!element.current||map.current!==m)return;
      const {clientWidth:w,clientHeight:h}=element.current;
      if(!w||!h)return;
      const sheet=element.current.closest(".r3")?.querySelector(".r-sheet");
      const inset=sheet && matchMedia("(min-width: 960px)").matches ? sheet.getBoundingClientRect().right : 0;
      const usable=w-inset;
      const tight=usable<620||h<420;
      element.current!.classList.toggle("compact-pois",tight);
      const top=Math.min(100,Math.round(h*.26)),bottom=Math.min(tight?72:90,Math.round(h*.22));
      const pad=Math.min(usable*.21,tight?68:98);
      m.setFitView(overlays,true,[top,bottom,inset+pad,pad],15);
    };
    const observer=new ResizeObserver(fit);
    observer.observe(element.current!);
    fit();
    return ()=>{
      observer.disconnect();
      if(map.current!==m)return;
      if(routes.length)m.off("zoomend",resizeRoutes);
      m.remove(overlays);
    };
  },[native,leg,choice,alternatives,region,closeUp,reset,from,to,dark]);
  function locate(){
    const m=map.current;
    if(!native||!m||!navigator.geolocation)return setNote("暂时无法定位");
    navigator.geolocation.getCurrentPosition(p=>{
      if(map.current!==m)return;
      const pos=wgsToGcj(p.coords.longitude,p.coords.latitude);
      if(pin.current)m.remove(pin.current);
      pin.current=new native.sdk.CircleMarker({center:pos,radius:8,fillColor:"#1765ef",strokeColor:"#fff",fillOpacity:1});
      m.add(pin.current);m.setZoomAndCenter(14,pos);setNote("");
    },()=>setNote("无法获取位置，仍以计划地点估算"),{timeout:7000});
  }
  return (
    <div className="r3-map">
      <div className="r3-canvas wl-native" ref={element} aria-label="出行地图" />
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
            setOverview(region || closeUp ? leg : undefined);
            resetView((v) => v + 1);
          }}
          className={!region && !closeUp ? "on" : ""}
        >
          {region ? "返回当天" : closeUp ? "全日视野" : "当前路段"}
        </button>
      </div>
      <div className="r3-tools">
        <button onClick={toggle} aria-label="切换深浅色">
          {dark ? <Sun /> : <Moon />}
        </button>
        <button aria-label="恢复视野" onClick={() => {setOverview(undefined);resetView((v) => v + 1)}}>
          <Maximize2 />
        </button>
        <button onClick={locate} aria-label="定位">
          <LocateFixed />
        </button>
        <div className="r3-zoom">
          <button onClick={() => map.current?.setZoom(map.current.getZoom()+1,false)} aria-label="放大">
            <Plus />
          </button>
          <button onClick={() => map.current?.setZoom(map.current.getZoom()-1,false)} aria-label="缩小">
            <Minus />
          </button>
        </div>
      </div>
      <div className="r3-source">
        {status ? (
          <button onClick={() => retry((v) => v + 1)}>{status}</button>
        ) : (
          <span title={styleReport||mode.label}>高德地图 · {dark?"夜间":mode.id==="normal"?mode.label:styleReport.includes("标准底图")?"标准图":styleReport.includes("已检测到样式请求")?mode.label:"样式待确认"}</span>
        )}
        <span>
          {region ? "车站与住宿" : choice?.shape ? choice.shape.missing ? "轨迹不完整" : "高德路线" : closeUp ? "暂无轨迹，仅显示起终点" : "仅显示站点"} 
          <a href={navUrl(leg,choice?.mode??"driving")} target="_blank" rel="noreferrer">在高德打开</a>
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
