import { StopDiagram } from "./StopDiagram";
import {RouteCallouts} from "../experience/RouteCallouts";
import {traceSelection} from "../experience/routeMotion";
import "./MapView.css";
import { mountPreviewBaseMap, type BaseMapStatus } from "../lib/previewBaseMap";
import { isPublicPreview, localExample, readPublicMapKey } from "../lib/publicPreview";
import { mapPadding, onMapResize, useMapCameraIntent } from "../experience/mapCamera";

import AMapLoader from "@amap/amap-jsapi-loader";
import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChinaMiniMap, type MapViewport } from './ChinaMiniMap';
import { installMapLongPress } from '../lib/mapLongPress';
import type { City, MapMode, Place } from "../types/place";
// categoryGlyph / categoryTone 已迁至 PlacePin.tsx 的 renderPlacePinHTML
import { activeBounds, arrangePins, pinKind, pinGlyph, routeStrokes, createRouteScene, type MapRoute, type PinAnchor } from "../lib/spatialMap";
import { trackSegments, type TrackPoint } from "../lib/footprints";
import { wgsToGcj, gcjToWgs } from "../lib/trackCoordinates";
import { resetMapNorth, subscribeMapOrientation } from "../lib/mapOrientation";
import { createSmoothMapZoom, zoomAvailability, type MapZoomState } from "../lib/mapZoom";
import type { AMapInstance, AMapMarker, AMapOverlay, AMapSdk } from "../lib/amapTypes";
import { modeName } from "../lib/todayMap";
import type { CurrentPosition } from "../lib/currentLocation";
type PlaceMarker = AMapMarker & {
  __place?: Place; __visual?: string; __button?: HTMLButtonElement; __priority?: number;
};
const emptyPlaces: Place[] = [];
const perspective = !isPublicPreview && typeof location !== "undefined" &&
  new URLSearchParams(location.search).get("view")==="3d";

interface FootprintMap {
  points: TrackPoint[];
  focusKey: string;
  label: string;
}

// ── 主组件：高德地图（+ 降级）────────────────────────────────────

export type CameraMemory = Map<string,{lng:number; lat:number; zoom:number}>;
export function MapView({
  direction, reviewPalette, takeover, pendingMode, historyView, cameraMemory, cameraKey, cameraContext, frameCity,
  city,
  places,
  selectedPlace,
  onSelectPlace,
  mode,
  mapMode,
  focusNonce,
  zoomCommand,
  onZoomStateChange,
  northCommand = 0,
  onRotationChange,
  routePlaces = emptyPlaces,
  nextPlaceId,
  fullDay,
  routeOverview = false,
  routeFitCommand = 0,
  footprint,
  myPosition,
  locationFocus = 0,
  scopeCities,
  roadPoints,
  focusedLeg,
  todayRoutes,
  todayFocus,
  stayArea,
  demo = false,
  showMiniMap = true,
}: {
  direction?:"A"|"B";
  reviewPalette?:"normal"|"fresh"|"macaron"|"whitesmoke"|"sky";
  takeover?:number; pendingMode?:MapRoute["travelMode"]; historyView?:boolean; frameCity?:string; cameraMemory?:CameraMemory; cameraKey?:string; cameraContext?:string;
  city: City;
  places: Place[];
  selectedPlace?: Place | null;
  onSelectPlace: (place: Place) => void;
  mode: "young" | "business";
  mapMode: MapMode;
  focusNonce: number;
  zoomCommand: number;
  northCommand?: number;
  onZoomStateChange?: (state: MapZoomState) => void;
  onRotationChange?: (rotation: number) => void;
  routePlaces?: Place[];
  roadPoints?: {latitude:number;longitude:number}[][];
  /** Leg of roadPoints to emphasise; the others dim and the camera frames it. */
  focusedLeg?: number;
  todayRoutes?: MapRoute[];
  nextPlaceId?: string;
  fullDay?: boolean;
  todayFocus?: string | null;
  stayArea?: Place;
  demo?: boolean;
  showMiniMap?: boolean;
  routeOverview?: boolean;
  routeFitCommand?: number;
  footprint?: FootprintMap;
  myPosition?: CurrentPosition | null;
  locationFocus?: number;
  scopeCities?: City[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<AMapInstance | null>(null);
  const routeLineRef = useRef<AMapOverlay[] | null>(null);
  const satelliteLayerRef = useRef<AMapOverlay | null>(null);
  const previousZoomCommand = useRef(zoomCommand);
  const previousNorthCommand = useRef(northCommand);
  const markersMapRef = useRef(new Map<string, PlaceMarker>());
  const amapRef = useRef<AMapSdk | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [baseMapStatus, setBaseMapStatus] = useState<BaseMapStatus>("loading");
  const [baseMapRetry, setBaseMapRetry] = useState(0);
  const [viewport,setViewport]=useState<MapViewport>({center:{lat:city.lat,lng:city.lng}});
  const [mapRetry, setMapRetry] = useState(0);
  // Only loopback candidates can opt into this published day style.
  const dayStyle = import.meta.env.MODE === "candidate" && localExample
    ? import.meta.env.WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE
    : undefined;
  const customDay = mode === "young" && typeof dayStyle === "string" &&
    /^[a-f0-9]{32}$/i.test(dayStyle) && new URLSearchParams(location.search).get("basemap") !== "stock";
  const jumpTo=useCallback((lat:number,lng:number)=>{
    const map=mapRef.current;
    if(map){map.__smoothZoom?.stop();map.setZoomAndCenter(10,wgsToGcj(lng,lat));}
  },[]);
  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady)return;
    let detail = -1;
    const report=()=>{
      const level = map.getZoom()<11 ? 0 : map.getZoom()<15 ? 1 : 2;
      if (!isPublicPreview && detail!==level) {
        detail=level;
        // The review style keeps geographic labels at route scale and filters icons in GeoHUB.
        map.setFeatures?.(["bg","road","building","point"].slice(0, customDay || reviewPalette ? 4 : 2 + level));
      }
      map.getContainer().dataset.mapScale = map.getZoom() < 11 ? "overview" : "local";
      if (!showMiniMap || demo) return;
      const c=map.getCenter(),b=map.getBounds(),sw=b.getSouthWest(),ne=b.getNorthEast();
      const [lng,lat]=gcjToWgs(c.lng,c.lat),[west,south]=gcjToWgs(sw.lng,sw.lat),[east,north]=gcjToWgs(ne.lng,ne.lat);
      setViewport({center:{lat,lng},bounds:{west,south,east,north}});
    };
    report();map.on('moveend',report);map.on('zoomend',report);
    const container=map.getContainer();
    const stop=installMapLongPress(container,p=>{const r=container.getBoundingClientRect(),c=map.containerToLngLat([p.x-r.left,p.y-r.top]);map.__smoothZoom?.stop();map.setZoomAndCenter(Math.max(10,Math.min(18,map.getZoom()+2)),c);});
    return ()=>{map.off('moveend',report);map.off('zoomend',report);stop();};
  },[mapReady,showMiniMap,demo,customDay,reviewPalette]);

  // ── 稳定化回调引用，避免每次渲染触发 effect ──
  const onSelectPlaceRef = useRef(onSelectPlace);
  const pinTapAt = useRef(-Infinity);
  onSelectPlaceRef.current = onSelectPlace;

  const amapKey = (import.meta.env.VITE_AMAP_KEY as string) || "";
  const builtinStyle = direction && localExample
    ? "amap://styles/" + (direction==="A" ? mode==="business"?"darkblue":"normal" : mode==="business"?"dark":"macaron")
    : mode === "business" ? "amap://styles/dark" : "amap://styles/fresh";
  const reviewStyle = reviewPalette && direction && localExample
    ? mode==="business" ? "dark" : reviewPalette==="sky" ? undefined : reviewPalette
    : undefined;
  const mapStyle = reviewStyle ? "amap://styles/"+reviewStyle : customDay ? "amap://styles/" + dayStyle : builtinStyle;

  const appliedStyle = useRef("");
  const mapOptions = useRef({ city, mapStyle });
  mapOptions.current = { city, mapStyle };

  // 1) 初始化高德地图
  useEffect(() => {
    setMapReady(false);
    setMapError(false);
    if (!isPublicPreview) setBaseMapStatus("loading");
    if (!isPublicPreview && !localExample && !amapKey) {
      setMapError(true);
      return;
    }
    const markers = markersMapRef.current;
    let instance: AMapInstance | null = null;
    let cancelled = false;
    let expired = false;
    const loadTimeout = window.setTimeout(() => {
      expired = true;
      if (!cancelled) setMapError(true);
    }, 12000);
    (isPublicPreview || localExample ? readPublicMapKey() : Promise.resolve(amapKey))
      .then(key => AMapLoader.load({ key, version: "2.0", plugins: isPublicPreview ? [] : ["AMap.AutoComplete"] }))
      .then((AMap: AMapSdk) => {
        window.clearTimeout(loadTimeout);
        if (cancelled || expired || !containerRef.current) return;
        amapRef.current = AMap;
        const { city, mapStyle } = mapOptions.current;
        const map = new AMap.Map(containerRef.current, {
          ...(isPublicPreview && { layers: [], rotateEnable: false }),
          zoom: city.zoom,
          zooms: [2, 18],
          center: [city.lng, city.lat],
          viewMode: perspective ? "3D" : "2D",
          pitch: perspective ? 36 : 0,
          buildingAnimation: false,
          showIndoorMap: false,
          showBuildingBlock: !perspective,
          animateEnable: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          scrollWheel: false, // AMap 原生滚轮缩放不流畅，自行实现
          mapStyle,
          features: ["bg", "point", "road", "building"],
        });
        map.getContainer().dataset.viewMode = perspective ? "3D" : "2D";
        if (perspective && AMap.Buildings) map.add(new AMap.Buildings({zooms:[17,20],heightFactor:1}));
        instance = map;
        mapRef.current = map;
        appliedStyle.current = mapStyle;
        let tileTimeout = 0;
        const onTilesReady = () => {
          window.clearTimeout(tileTimeout);
          if (!cancelled) setBaseMapStatus("ready");
        };
        if (!isPublicPreview) {
          map.on("complete", onTilesReady);
          tileTimeout = window.setTimeout(() => {
            if (!cancelled) setBaseMapStatus("failed");
          }, 12000);
        }

        // ── 触控板手势：捏合/缩放/平移 ──
        // AMap 原生 scrollWheel 缩放卡顿 → 自行实现：RAF 批处理 + 缩放 lerp 动画
        let rafId = 0;
        let pendingPanX = 0;
        let pendingPanY = 0;
        let pendingScale = 1;
        const smoothZoom = createSmoothMapZoom({getZoom:()=>map.getZoom(),setZoom:zoom=>map.setZoom(zoom,true)},2,18,{
          reducedMotion:()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        });
        map.__smoothZoom = smoothZoom;
        const interruptZoom = () => {
          smoothZoom.stop(); pendingScale=1;
          pendingPanX=0; pendingPanY=0;
          if (rafId) cancelAnimationFrame(rafId);
          rafId=0;
        };
        map.getContainer().addEventListener("pointerdown",interruptZoom);

        const flush = () => {
          rafId = 0;
          if (Math.abs(pendingScale - 1) > 0.0001) {
            smoothZoom.step(Math.log2(pendingScale));
            pendingScale = 1;
          }
          if (pendingPanX !== 0 || pendingPanY !== 0) {
            map.panBy(pendingPanX, pendingPanY);
            pendingPanX = 0;
            pendingPanY = 0;
          }
        };

        const onWheel = (e: WheelEvent) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.ctrlKey || Math.abs(e.deltaZ) > 0) {
            const scale = Math.exp(-e.deltaY * 0.016);
            pendingScale *= Math.max(0.72, Math.min(1.38, scale));
          } else {
            pendingPanX += -e.deltaX * 2.0;
            pendingPanY += -e.deltaY * 2.0;
          }
          if (!rafId) rafId = requestAnimationFrame(flush);
        };
        map
          .getContainer()
          .addEventListener("wheel", onWheel, { passive: false });

        map.__wheelCleanup = () => {
          if (!isPublicPreview) map.off("complete", onTilesReady);
          window.clearTimeout(tileTimeout);
          map.getContainer()?.removeEventListener("wheel", onWheel);
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          map.getContainer()?.removeEventListener("pointerdown",interruptZoom);
          smoothZoom.stop();
        };

        setMapReady(true);
      })
      .catch(() => {
        window.clearTimeout(loadTimeout);
        if (!cancelled) setMapError(true);
      });
    return () => {
      window.clearTimeout(loadTimeout);
      cancelled = true;
      instance?.__wheelCleanup?.();
      mapRef.current = null;
      amapRef.current = null;
      // Let that instance's other React effects remove overlays and listeners first.
      const retired = instance;
      if (retired) queueMicrotask(() => retired.destroy());
      satelliteLayerRef.current = null;
      routeLineRef.current = null;
      markers.clear();
      overviewFit.current = "";
    };
  }, [amapKey, mapRetry]);

  useEffect(() => {
    const map = mapRef.current;
    if (!isPublicPreview || !mapReady || !map) return;
    setBaseMapStatus("loading");
    return mountPreviewBaseMap(map, setBaseMapStatus);
  }, [mapReady, baseMapRetry]);

  const retryMap = () => {
    if (isPublicPreview && mapReady && !mapError) {
      setBaseMapRetry(value => value + 1);
    } else {
      // The SDK loader remembers rejected script loads. Reset only the failed
      // bootstrap, never a running map (including a tile-only outage).
      if (mapError && !mapRef.current && !("AMap" in window)) {
        (AMapLoader as typeof AMapLoader & { reset?: () => void }).reset?.();
      }
      setMapRetry(value => value + 1);
    }
  };

  // 2) 同步 places → AMap markers（增量 diff：只增删变化的，不动没变的）
  useEffect(() => {
    if (!mapRef.current || !amapRef.current) return;
    const AMap = amapRef.current;
    const map = mapRef.current;
    const existing = markersMapRef.current;

    const sequence = new Map(routePlaces.map((p,i)=>[p.id,i]));
    const nextIndex = nextPlaceId ? sequence.get(nextPlaceId) : undefined;
    const late = new Set(todayRoutes?.filter(r=>r.late).map(r=>r.id.split(">").at(-1)));
    const focused = todayRoutes?.find(r=>r.id===todayFocus);
    const [startEvent,endEvent] = focused?.id.split(">") ?? [];
    const markerContent = (place: Place, selected: boolean, order:number|undefined, state:string, warning:boolean) => {
      const element = document.createElement("button");
      element.type = "button";
      element.className = "map-marker-button";
      element.setAttribute("aria-label", `地图地点：${place.name}`);
      element.setAttribute("aria-pressed", String(selected));

      element.dataset.state = state;
      element.dataset.kind = pinKind(place);
      element.dataset.side = "icon";
      // Only the fixed local glyph is markup. Imported names and times are text.
      const glyph = document.createElement("span");
      glyph.className = "atlas-glyph";
      glyph.innerHTML = pinGlyph(state==="start" ? state : pinKind(place));
      element.append(glyph);
      if (order !== undefined) element.dataset.sequence=String(order+1);
      if (warning) {
        const alert = document.createElement("span");
        alert.className="atlas-alert";
        alert.textContent="!";
        element.append(alert);
        element.setAttribute("aria-label","地图地点："+place.name+"，时间不足");
      }
      const label = document.createElement("span");
      label.className="atlas-caption";
      if (order !== undefined) label.dataset.order = String(order + 1).padStart(2, "0");
      label.textContent = place.tags.includes("日程助手") ? [place.distanceText,place.name].filter(Boolean).join(" · ") : place.name;
      element.append(label);
      element.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          onSelectPlaceRef.current(existing.get(`${place.type}-${place.id}`)?.__place ?? place);
        }
      });
      return element;
    };

    // 计算新 places 的 key 集合
    const nextKeys = new Set(places.map((p) => `${p.type}-${p.id}`));

    // ① 删除已移除的 marker
    existing.forEach((marker, key) => {
      if (!nextKeys.has(key)) {
        map.remove(marker);
        existing.delete(key);
      }
    });

    // ② 新增或更新 marker（不重建没变的）
    places.forEach((place) => {
      const key = `${place.type}-${place.id}`;
      const isSelected = selectedPlace?.id === place.id;
      const old = existing.get(key);

      const order = sequence.get(place.id);
      const hasEvent = (id:string|undefined)=>!!id && !!place.calendarEventIds?.includes(id);
      const endpoint = hasEvent(endEvent) || focused?.endpoints?.[1].id===place.id;
      const start = hasEvent(startEvent) || focused?.endpoints?.[0].id===place.id;
      const next = place.id===nextPlaceId;
      const warning = !!place.calendarEventIds?.some(id=>late.has(id));
      const state = isSelected ? "selected" : endpoint ? "end" : start ? "start" : next ? "next"
        : order !== undefined && nextIndex !== undefined && order < nextIndex ? "past" : "stop";
      const hub = !focused && todayRoutes?.some(r=>r.intercity && r.endpoints?.some(p=>p.id===place.id));
      const priority = isSelected ? 6 : endpoint ? 5 : start ? 4 : next || hub ? 3 : warning ? 2 : order !== undefined ? 1 : 0;
      const visual = JSON.stringify([state,order,pinKind(place),place.name,warning,place.distanceText,place.tags.includes("日程助手")]);
      const visualIndex = 100+priority*18;
      if (old) {
        const previous = old.__place;
        if (old.__visual !== visual) {
          const button = markerContent(place,isSelected,order,state,warning);
          const restoreFocus = document.activeElement === old.__button;
          old.setContent(button);
          old.setzIndex(visualIndex);
          old.__button = button;
          old.__priority = priority;
          old.__visual = visual;
          if (restoreFocus) button.focus({preventScroll:true});
        }
        if (previous?.lat !== place.lat || previous.lng !== place.lng) old.setPosition([place.lng, place.lat]);
        old.__place = place;
      } else {
        const button = markerContent(place,isSelected,order,state,warning);
        const marker: PlaceMarker = new AMap.Marker({
          position: [place.lng, place.lat],
          content: button,
          offset: new AMap.Pixel(-22, -22),
          zIndex: visualIndex,
        });
        marker.__place = place;
        marker.__visual = visual;
        marker.__button = button;
        marker.__priority = priority;
        marker.on("click", () => {
          pinTapAt.current = performance.now();
          onSelectPlaceRef.current(marker.__place ?? place);
        });
        map.add(marker);
        existing.set(key, marker);
      }
    });
    let pending = 0;
    const widths=new WeakMap<HTMLButtonElement,number>();
    const layout = () => {
      pending = 0;
      const offscreen: HTMLButtonElement[]=[];
      if (!map.lngLatToContainer || mapRef.current!==map) return;
      const {clientWidth:width,clientHeight:height}=map.getContainer();
      const inset=mapPadding(true);
      const visible: (PinAnchor & {button:HTMLButtonElement})[] = [];
      for (const m of existing.values()) {
        const p=m.__place, button=m.__button;
        if (!p || !button) continue;
        const pixel=map.lngLatToContainer([p.lng,p.lat]);
        const {x,y}=pixel;
        if (x < -20 || y < -20 || x > width+20 || y > height+20) {
          offscreen.push(button);continue;
        }
        let labelWidth=widths.get(button);
        if(!labelWidth){
          const width=button.querySelector<HTMLElement>(".atlas-caption")?.offsetWidth;
          labelWidth=Math.max(32,(width||0)+4);
          if(width)widths.set(button,labelWidth);
        }
        visible.push({x,y,button,priority:m.__priority??0,labelWidth});
      }
      const layout = arrangePins(visible,{left:Math.max(6,inset.left-30),top:width<=700 && focused && !direction?144:Math.max(10,inset.top-38),
        right:width-Math.max(8,inset.right-25),bottom:height-Math.max(8,inset.bottom-28)},map.getZoom()<11, Boolean(direction || focused));
      for(const button of offscreen)if(button.dataset.side!=="icon")button.dataset.side="icon";
      for (const item of visible) {
        const side=layout.get(item);
        if(direction || focused)item.button.style.setProperty("--caption-shift",(item.shift??0)+"px");
        if (side && item.button.dataset.side!==side) item.button.dataset.side=side;
      }
    };
    const settle=()=>{if(!pending) pending=requestAnimationFrame(layout);};
    settle();
    // SDK markers already track the camera. Resolve labels on settle; throttle
    // edge checks during a gesture so they do not synchronously measure every frame.
    let movement=0;
    const follow=()=>{if(!movement)movement=window.setTimeout(()=>{movement=0;settle()},112)};
    map.on("mapmove",follow);map.on("zoomchange",follow);
    const events=["moveend","zoomend","rotateend","pitchend","resize"];
    events.forEach(event=>map.on(event,settle));
    window.addEventListener("wayline:sheet-settled",settle);
    return ()=>{
      cancelAnimationFrame(pending);
      clearTimeout(movement);map.off("mapmove",follow);map.off("zoomchange",follow);
      events.forEach(event=>map.off(event,settle));
      window.removeEventListener("wayline:sheet-settled",settle);
    };
  }, [places, selectedPlace, mapReady, routePlaces, nextPlaceId, todayRoutes, todayFocus, direction]);

  const previousFocus = useRef<{
    nonce: number;
    city: string;
    map: unknown;
  } | null>(null);
  // Preserve the camera when closing details; only explicit focus commands reset a city.
  const { id: selectedId, lat: selectedLat, lng: selectedLng } = selectedPlace ?? {};
  const { name: cityName, lat: cityLat, lng: cityLng, zoom: cityZoom } = city;
  const intent=todayRoutes?.find(route=>route.id===todayFocus);
  const cameraCommand = JSON.stringify([reviewPalette?cameraKey:intent?.travelMode,reviewPalette?0:intent?.choice??0,takeover,cameraContext, focusNonce, selectedId, todayFocus, focusedLeg, routeFitCommand,frameCity]);
  const manualCamera = useMapCameraIntent(mapReady ? mapRef.current : null, cameraCommand);
  // Re-entering the same route can also re-enter its last manual command.
  // Restore before any auto-fit starts, otherwise that fit may finish over the saved viewport.
  useEffect(()=>{
    const map=mapRef.current;
    if(!mapReady || !map || !cameraKey)return;
    const saved=cameraMemory?.get(cameraKey);
    if(!saved)return;
    manualCamera.current=cameraCommand;
    map.__smoothZoom?.stop();
    map.setZoomAndCenter(saved.zoom,[saved.lng,saved.lat],true);
  },[reviewPalette,mapReady,cameraKey,cameraMemory,cameraCommand,manualCamera]);
  const previousTakeover=useRef(takeover);
  useEffect(()=>{
    if(previousTakeover.current===takeover)return;
    previousTakeover.current=takeover;
    manualCamera.current=cameraCommand;
    mapRef.current?.__smoothZoom?.stop();
  },[takeover,cameraCommand,manualCamera]);

  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    const firstFocus =
      !previousFocus.current || previousFocus.current.map !== map;
    const animate =
      !firstFocus &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const refocusCity =
      !previousFocus.current ||
      previousFocus.current.nonce !== focusNonce ||
      previousFocus.current.city !== cityName ||
      previousFocus.current.map !== mapRef.current;
    previousFocus.current = {
      nonce: focusNonce,
      city: cityName,
      map: mapRef.current,
    };
    const AMap = amapRef.current;
    if ((todayFocus && !(reviewPalette && selectedId)) || focusedLeg!==undefined || (!selectedId && routePlaces.length)) return;
    if (selectedId && selectedLat !== undefined && selectedLng !== undefined && AMap) {
      const fit = (transition = false) => {
        if (manualCamera.current === cameraCommand) return;
        const padding = mapPadding(true);
        const marker = new AMap.Marker({
          position: [selectedLng, selectedLat],
        });
        const avoid = [
          padding.top,
          padding.bottom,
          padding.left,
          padding.right,
        ];
        map.__smoothZoom?.stop();
        const target = reviewPalette && map.getFitZoomAndCenterByOverlays?.([marker],avoid,15);
        if(target)map.setZoomAndCenter(15,target[1],!transition,260);
        else map.setFitView([marker], !transition, avoid, 15);
      };
      // A touch-end can stop a camera animation started inside the SDK's own tap handler.
      if (reviewPalette && matchMedia("(pointer: coarse)").matches && animate) {
        const timer = window.setTimeout(()=>fit(true),90);
        const dispose = onMapResize(fit,map);
        return ()=>{window.clearTimeout(timer);dispose()};
      }
      fit(animate);
      return onMapResize(fit, map);
    } else if (refocusCity && manualCamera.current !== cameraCommand) {
      map.__smoothZoom?.stop();
      map.setZoomAndCenter(
        cityZoom,
        [cityLng, cityLat],
        !animate,
        animate ? 180 : 0,
      );
    }
  }, [todayFocus, reviewPalette, focusedLeg, routePlaces.length, focusNonce, selectedId, selectedLat, selectedLng, cityName, cityLat, cityLng, cityZoom, mapReady, cameraCommand, manualCamera]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || mapError || !onRotationChange) return;
    return subscribeMapOrientation(map, onRotationChange);
  }, [mapReady, mapError, onRotationChange]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || mapError || previousNorthCommand.current === northCommand) return;
    previousNorthCommand.current = northCommand;
    resetMapNorth(map);
    onRotationChange?.(0);
  }, [northCommand, mapReady, mapError, onRotationChange]);

  // Keep controls synchronized with mouse, keyboard and programmatic zoom changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || mapError) return;
    let last:MapZoomState|undefined;
    const report=()=>{const next=zoomAvailability(map.getZoom(),2,18);if(!last||last.canZoomIn!==next.canZoomIn||last.canZoomOut!==next.canZoomOut){last=next;onZoomStateChange?.(next);}};
    report();
    map.on("zoomend", report);
    return () => { map.off("zoomend", report); };
  }, [mapReady, mapError, onZoomStateChange]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || mapError) return;
    const delta = zoomCommand - previousZoomCommand.current;
    previousZoomCommand.current = zoomCommand;
    if (!delta) return;
    manualCamera.current = cameraCommand;
    map.__smoothZoom?.step(delta);
    onZoomStateChange?.(zoomAvailability(map.getZoom(), 2, 18));
  }, [zoomCommand, mapReady, mapError, onZoomStateChange, cameraCommand, manualCamera]);

  const strokes = useMemo(() => {
    const routes = todayRoutes ?? (roadPoints?.length ? roadPoints.map((points,i)=>({
      id: String(i),points,late:false,source:demo || isPublicPreview ? "estimate" as const : "amap" as const,
    })) : routePlaces.slice(1).map((p,i)=>({
      id: String(i),late:false,points:[routePlaces[i],p].map(q=>({latitude:q.lat,longitude:q.lng})),
    })));
    const result=routeStrokes(routes, todayRoutes ? todayFocus : String(focusedLeg ?? ""));
    const next=!todayFocus && nextPlaceId && todayRoutes?.find(r=>r.endpoints?.[1].id===nextPlaceId);
    if(next)for(const line of result)if(!line.id.startsWith(next.id+":") && line.id!==next.id)line.focus="quiet";
    return result;
  },[todayRoutes,roadPoints,routePlaces,demo,todayFocus,focusedLeg,nextPlaceId]);
  const focusRoute = intent;
  const scene = useRef<ReturnType<typeof createRouteScene> | null>(null);
  useEffect(()=>{
    const map = mapRef.current, sdk = amapRef.current;
    if (!mapReady || !map || !sdk) return;
    const current = createRouteScene(map,sdk,direction);
    scene.current=current;
    return ()=>{current.destroy();scene.current=null;};
  },[mapReady,direction]);
  useEffect(()=>{
    routeLineRef.current=scene.current?.update(strokes,mode==="business",focusRoute?.selectOption) ?? null;
  },[strokes,mode,mapReady,focusRoute?.selectOption]);
  // Fit two bounding coordinates only, without manufacturing a continuous
  // line across disconnected segments or resetting on every ETA update.
  const activeArea = useMemo(()=>{
    if(reviewPalette && selectedId)return "";
    if(reviewPalette&&todayFocus&&!focusRoute&&routePlaces.length===2)
      return activeBounds([{id:"waiting",kind:"relation",focus:"active",path:routePlaces.map(p=>[p.lng,p.lat])}]);
    if(!focusRoute?.endpoints)return activeBounds(strokes);
    const path=focusRoute.endpoints.map<[number,number]>(p=>[p.lng,p.lat]);
    const fitted=direction ? strokes.map(s=>s.focus==="alternative"?{...s,focus:"active" as const}:s):strokes;
    return activeBounds([...fitted,{id:"bounds",kind:"relation",path,focus:"active"}]);
  },[strokes,focusRoute,direction,reviewPalette,selectedId,todayFocus,routePlaces]);
  const useDetailPadding = !todayRoutes;
  useEffect(() => {
    const map = mapRef.current, AMap = amapRef.current;
    if (!map || !AMap || !activeArea) return;
    const [west,south,east,north] = activeArea.split(",").map(Number);
    const corners = [new AMap.Marker({position:[west,south]}),new AMap.Marker({position:[east,north]})];
    const fit = () => {
      if (manualCamera.current === cameraCommand) return;
      const p = mapPadding(useDetailPadding);
      const inset=direction ? 0 : matchMedia("(max-width:700px)").matches ? 9 : 55;
      p.left+=inset;p.right+=inset;
      if(inset>9){p.top+=38;p.bottom+=100;}else if(inset){p.top+=42;p.bottom+=10;}
      map.__smoothZoom?.stop();
      const immediate=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const padding=[p.top,p.bottom,p.left,p.right];
      const target=map.getFitZoomAndCenterByOverlays?.(corners,padding,17);
      if(target)map.setZoomAndCenter(target[0],target[1],immediate,280);
      else map.setFitView(corners,immediate,padding,17);
    };
    // SDK touch-end cancels camera motion begun inside a marker tap.
    // Defer only this camera intent, never the selection or the route layer.
    const delay = matchMedia("(pointer: coarse)").matches
      ? pinTapAt.current + 100 - performance.now() : 0;
    if (delay > 0) {
      const timer = window.setTimeout(fit, delay);
      const dispose = onMapResize(fit,map);
      return () => { window.clearTimeout(timer); dispose(); };
    }
    fit();
    return onMapResize(fit,map);
  }, [direction, reviewPalette, activeArea, useDetailPadding, mapReady, cameraCommand, manualCamera]);

  const routeBoundsKey = JSON.stringify([
    roadPoints?.map(leg=>[leg[0],leg.at(-1)]),routePlaces
      .map((p) => [p.lng, p.lat])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
  ]);
  const routeSceneReady = useRef<AMapInstance | null>(null);
  const envelope=useMemo(()=>!reviewPalette && !todayFocus && !frameCity && todayRoutes ? activeBounds(strokes.map(s=>({...s,focus:"active"}))) : "",[strokes,frameCity,todayFocus,todayRoutes,reviewPalette]);
  const routeFitInput = useRef({ routePlaces, todayRoutes });
  routeFitInput.current = { routePlaces, todayRoutes };
  useEffect(() => {
    const { routePlaces, todayRoutes } = routeFitInput.current;
    const map = mapRef.current,
      AMap = amapRef.current;
    if (!map || !AMap || !routePlaces.length || selectedId || todayFocus || focusedLeg!==undefined) return;
    const targets = !todayRoutes && routeLineRef.current?.length
      ? routeLineRef.current
      : routePlaces.filter(p=>!frameCity || p.city===frameCity).map(
          (p) =>
            markersMapRef.current.get(`${p.type}-${p.id}`) ??
            new AMap.Marker({ position: [p.lng, p.lat] }),
        );
    if(envelope){
      const [w,s,e,n]=envelope.split(",").map(Number);
      targets.push(new AMap.Marker({position:[w,s]}),new AMap.Marker({position:[e,n]}));
    }
    const fit = () => {
      if (manualCamera.current === cameraCommand) return;
      const padding = mapPadding(routeOverview);
      map.__smoothZoom?.stop();
      map.setFitView(
        targets,
        routeSceneReady.current !== map || window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        [padding.top, padding.bottom, padding.left, padding.right],
        todayRoutes ? 16 : 14,
      );
      routeSceneReady.current = map;
    };
    fit();
    return onMapResize(fit, map);
  }, [envelope, focusedLeg, frameCity, routeBoundsKey, mapReady, routeOverview, selectedId, todayFocus, routeFitCommand, cameraCommand, manualCamera]);

  const overviewFit = useRef("");
  const hasSelectedPlace = !!selectedPlace;
  const overviewKey = JSON.stringify(places.map((p) => [p.type, p.id, p.lng, p.lat]));
  useEffect(() => {
    const map = mapRef.current,
      AMap = amapRef.current;
    const points: [Place["type"], string, number, number][] = JSON.parse(overviewKey);
    if (!map || !AMap || hasSelectedPlace || routePlaces.length || !points.length) return;
    const targets = points.map(([type, id, lng, lat]) =>
      markersMapRef.current.get(`${type}-${id}`) ?? new AMap.Marker({ position: [lng, lat] }),
    );
    const fit = () => {
      if (manualCamera.current === cameraCommand) return;
      const padding = mapPadding(routeOverview);
      map.__smoothZoom?.stop();
      map.setFitView(
        targets,
        true,
        [padding.top, padding.bottom, padding.left, padding.right],
        14,
      );
    };
    if (overviewFit.current !== `${overviewKey}:${routeOverview}`) {
      overviewFit.current = `${overviewKey}:${routeOverview}`;
      fit();
    }
    return onMapResize(fit, map);
  }, [
    overviewKey,
    mapReady,
    hasSelectedPlace,
    routePlaces.length,
    routeOverview, cameraCommand, manualCamera,
  ]);

  const scopeCitiesKey = JSON.stringify(scopeCities?.map(city => [city.lat, city.lng]) ?? []);
  useEffect(() => {
    const map = mapRef.current, AMap = amapRef.current;
    const points: [number, number][] = JSON.parse(scopeCitiesKey);
    if (!map || !AMap || hasSelectedPlace || points.length < 2) return;
    const fit = () => {
      if (manualCamera.current === cameraCommand) return;
      const padding = mapPadding(true);
      map.__smoothZoom?.stop();
      map.setFitView(points.map(([lat, lng]) => new AMap.Marker({ position: [lng, lat] })), true,
        [padding.top, padding.bottom, padding.left, padding.right], 12);
    };
    fit();
    return onMapResize(fit, map);
  }, [scopeCitiesKey, focusNonce, mapReady, hasSelectedPlace, cameraCommand, manualCamera]);

  // 5) mapMode 变化 → 切换图层
  useEffect(() => {
    if (!mapRef.current || !amapRef.current) return;
    const AMap = amapRef.current;
    const map = mapRef.current;
    if (isPublicPreview) map.getContainer().dataset.previewLayer = mapMode;
    if (mapMode === "satellite" && !satelliteLayerRef.current) {
      satelliteLayerRef.current = new AMap.TileLayer.Satellite();
      map.add(satelliteLayerRef.current);
    } else if (mapMode !== "satellite" && satelliteLayerRef.current) {
      map.remove(satelliteLayerRef.current);
      satelliteLayerRef.current = null;
    }
  }, [mapMode, mapReady]);

  // 6) mode 变化 → 切换 mapStyle（young / business 暗色）
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!isPublicPreview && appliedStyle.current !== mapStyle) {
      appliedStyle.current = mapStyle;
      map.setMapStyle(mapStyle);
    }
    map.getContainer().dataset.mapStyle = mode;
  }, [mapStyle, mode, mapReady]);

  // ── MiniMap 跳转 ──
  const { points: footprintPoints, label: footprintLabel, focusKey: footprintFocus } = footprint ?? {};
  const footprintOverlays = useRef<AMapOverlay[]>([]);
  useEffect(() => {
    const map = mapRef.current,
      AMap = amapRef.current;
    if (!map || !AMap) return;
    if (footprintOverlays.current.length) map.remove(footprintOverlays.current);
    const overlays: AMapOverlay[] = [];
    if (footprintPoints && footprintLabel !== undefined) {
      for (const segment of trackSegments(footprintPoints)) {
        if (segment.length === 1) overlays.push(new AMap.CircleMarker({ center:wgsToGcj(segment[0].lng,segment[0].lat),radius:5,strokeColor:"#fff",strokeWeight:2,fillColor:"#155bd0",fillOpacity:1,zIndex:150 }));
        if (segment.length > 1)
          overlays.push(
            new AMap.Polyline({
              path: segment.map((p) => wgsToGcj(p.lng, p.lat)),
              strokeColor: "#155bd0",
              strokeWeight: 4,
              strokeOpacity: 0.9,
              zIndex: 120,
            }),
          );
      }
      const last = footprintPoints.at(-1);
      if (last) {
        const center = wgsToGcj(last.lng, last.lat);
        if (last.accuracy > 0)
          overlays.push(
            new AMap.Circle({
              center,
              radius: last.accuracy,
              strokeColor: "#155bd0",
              strokeWeight: 1,
              strokeOpacity: 0.3,
              fillColor: "#155bd0",
              fillOpacity: 0.08,
              zIndex: 110,
            }),
          );
        const markerElement = document.createElement("div");
        markerElement.className = "footprint-position";
        markerElement.setAttribute("role", "img");
        markerElement.setAttribute("aria-label", footprintLabel);
        overlays.push(
          new AMap.Marker({
            position: center,
            title: footprintLabel,
            content: markerElement,
            offset: new AMap.Pixel(-9, -9),
            zIndex: 200,
          }),
        );
      }
    }
    if (overlays.length) map.add(overlays);
    footprintOverlays.current = overlays;
    return () => {
      if (overlays.length) map.remove(overlays);
      footprintOverlays.current = [];
    };
  }, [footprintPoints, footprintLabel, mapReady]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || footprintFocus === undefined) return;
    const fit = () => {
      if (!footprintOverlays.current.length) return;
      const p = mapPadding(true);
      map.__smoothZoom?.stop();
      map.setFitView(
        footprintOverlays.current,
        true,
        [p.top, p.bottom, p.left, p.right],
        16,
      );
    };
    fit();
    return onMapResize(fit, map);
  }, [footprintFocus, mapReady]);

  useEffect(() => {
    const map = mapRef.current, AMap = amapRef.current;
    if (!map || !AMap || !stayArea) return;
    const area = new AMap.Circle({ center:[stayArea.lng,stayArea.lat], radius:850, strokeColor:"#367cc7",
      strokeWeight:2, fillColor:"#367cc7", fillOpacity:0.12, bubble:true });
    map.add(area);
    return () => map.remove(area);
  }, [mapReady, stayArea]);

  const currentPositionOverlays = useRef<AMapOverlay[]>([]);
  useEffect(() => {
    const map = mapRef.current,
      AMap = amapRef.current;
    if (!map || !AMap) return;
    const overlays: AMapOverlay[] = [];
    if (myPosition) {
      const center = wgsToGcj(myPosition.lng, myPosition.lat);
      const dot = document.createElement("div");
      const locationLabel =
        "我的位置，定位于" +
        new Date(myPosition.time).toLocaleTimeString("zh-CN", {
          hour: "2-digit",
          minute: "2-digit",
        });
      dot.className = "my-location-position";
      dot.setAttribute("role", "img");
      dot.setAttribute("aria-label", locationLabel);
      overlays.push(
        new AMap.Circle({
          center,
          radius: myPosition.accuracy,
          strokeColor: "#155bd0",
          strokeWeight: 1,
          strokeOpacity: 0.3,
          fillColor: "#155bd0",
          fillOpacity: 0.08,
          zIndex: 220,
        }),
      );
      overlays.push(
        new AMap.Marker({
          position: center,
          content: dot,
          title: locationLabel,
          offset: new AMap.Pixel(-9, -9),
          zIndex: 230,
        }),
      );
      map.add(overlays);
    }
    currentPositionOverlays.current = overlays;
    return () => {
      if (overlays.length) map.remove(overlays);
      currentPositionOverlays.current = [];
    };
  }, [myPosition, mapReady]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !locationFocus) return;
    const fit = () => {
      if (!currentPositionOverlays.current.length) return;
      const p = mapPadding(true);
      map.__smoothZoom?.stop();
      map.setFitView(
        currentPositionOverlays.current,
        true,
        [p.top, p.bottom, p.left, p.right],
        16,
      );
    };
    fit();
    return onMapResize(fit, map);
  }, [locationFocus, mapReady]);
  // Restore the user's framing after re-entering a task with the same stops and selection.
  useEffect(() => {
    const map=mapRef.current;
    if (!mapReady || !map || !cameraMemory || !cameraKey) return;
    const remember = () => {
      // The initial center and late moveend events can still belong to the
      // previous day. Only user gestures should pin the workspace camera.
      if (!reviewPalette && manualCamera.current !== cameraCommand) return;
      const {lng,lat}=map.getCenter();
      cameraMemory.set(cameraKey,{lng,lat,zoom:map.getZoom()});
      if (cameraMemory.size > 60) cameraMemory.delete(cameraMemory.keys().next().value!);
    };
    remember();
    map.on("moveend",remember); map.on("zoomend",remember);
    return () => { map.off("moveend",remember); map.off("zoomend",remember); };
  },[mapReady,cameraKey,cameraMemory,manualCamera,cameraCommand,reviewPalette]);
  const motionInput=useRef(strokes);
  motionInput.current=strokes;
  const selectedShape=focusRoute?.alternatives?.[focusRoute.choice??0];
  useEffect(()=>{
    const map=mapRef.current,sdk=amapRef.current;
    if(map && sdk && mapReady && todayFocus && selectedShape)return scene.current ? traceSelection(map,motionInput.current) : undefined;
  },[mapReady,todayFocus,selectedShape]);
  const hasLinks = strokes.some(s=>s.kind==="relation" && (!focusRoute || s.focus==="active"));
  const transfers=!todayFocus && todayRoutes?.flatMap(r=>{
    const [a,b]=r.endpoints??[];
    return r.intercity && a?.city && b?.city && a.city!==b.city ? [a.city+" → "+b.city] : [];
  });
  const keyText = [
    transfers && transfers.length>0 && transfers.length<=2 && transfers.join("  /  "),
    pendingMode && focusRoute && pendingMode!==focusRoute.travelMode && "正在规划"+modeName(pendingMode)+"，当前显示",
    historyView && "历史计划 · 未保存路线",
    focusRoute?.intercity ? "跨城衔接" : focusRoute?.travelMode && modeName(focusRoute.travelMode),
    !selectedShape && focusRoute?.distance && (focusRoute.distance/1000).toFixed(1)+" 公里",
    !selectedShape && focusRoute?.minutes && "约 "+focusRoute.minutes+" 分",
    focusRoute?.shapeState==="reference" && (focusRoute.source==="synthetic"?"高德路线 · 模拟用时":"高德路线参考"),
    !historyView && hasLinks && (focusRoute?.shapeState==="loading"?"正在规划":focusRoute?"暂无详细路线":"虚线仅表示地点衔接"),
  ].filter(Boolean).join(" · ");
  return (
    <>
      {/* 高德地图容器：高德是唯一地图供应商，加载失败时不换用其他底图。 */}
      <div ref={containerRef} className="amap-container h-full w-full" />

      {mapReady && mapRef.current && focusRoute && selectedShape &&
        <RouteCallouts map={mapRef.current} route={focusRoute}/>}
      {!direction && mapReady && (baseMapStatus==="ready" || baseMapStatus==="partial") && keyText &&
        <span className="atlas-key" data-attached={!!selectedShape} data-relation={hasLinks}>{keyText}</span>}
      {showMiniMap && !demo && mapReady && amapRef.current && <ChinaMiniMap mainMapCenter={viewport.center} mainMapBounds={viewport.bounds} onJumpToLocation={jumpTo} amap={amapRef.current} appearance={mode}/>}

      {!mapError && (!mapReady || baseMapStatus === "loading") && (
        <div className="map-tile-status" role="status">
          <Loader2 className="animate-spin" size={16} aria-hidden="true" />
          {mapReady ? "正在加载高德底图" : "正在打开高德地图"}
        </div>
      )}

      {baseMapStatus==="partial" && <button className="map-tile-status" onClick={retryMap}>底图未载全，点此重试</button>}
      {mapError && !!routePlaces.length && todayRoutes && !direction && !footprint ? (
        <StopDiagram key={JSON.stringify([fullDay, todayFocus, routePlaces.map(p => p.id)])} places={routePlaces} routes={todayRoutes}
          focus={todayFocus} next={fullDay ? undefined : nextPlaceId} selected={selectedPlace?.id} select={onSelectPlace} retry={retryMap} />
      ) : (mapError || baseMapStatus === "failed") && (
        <div className="map-tile-status map-tile-status-error" role="status">
          <strong>{mapError ? "高德地图暂不可用" : "高德底图加载失败"}</strong>
          <span>仍可查看行程和已知地点</span>
          <button type="button" onClick={retryMap}>重新加载地图</button>
        </div>
      )}
    </>
  );
}
