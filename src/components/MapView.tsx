import "./MapView.css";
import { mountPreviewBaseMap } from "../lib/previewBaseMap";
import { isPublicPreview, readPublicMapKey } from "../lib/publicPreview";
import { mapPadding, onMapResize, useMapCameraIntent } from "../experience/mapCamera";

import AMapLoader from "@amap/amap-jsapi-loader";
import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChinaMiniMap, type MapViewport } from './ChinaMiniMap';
import { installMapLongPress } from '../lib/mapLongPress';
import type { City, MapMode, Place } from "../types/place";
// categoryGlyph / categoryTone 已迁至 PlacePin.tsx 的 renderPlacePinHTML
import { renderPlacePinHTML } from "./PlacePin";
import { trackSegments, type TrackPoint } from "../lib/footprints";
import { wgsToGcj, gcjToWgs } from "../lib/trackCoordinates";
import { resetMapNorth, subscribeMapOrientation } from "../lib/mapOrientation";
import { createSmoothMapZoom, zoomAvailability, type MapZoomState } from "../lib/mapZoom";
import type { AMapInstance, AMapMarker, AMapOverlay, AMapSdk } from "../lib/amapTypes";
import type { CurrentPosition } from "../lib/currentLocation";
type PlaceMarker = AMapMarker & { __place?: Place; __visual?: string };

interface TodayRouteLine {
  id: string;
  points: { latitude: number; longitude: number }[];
  late: boolean;
}

const routeColor = (late: boolean, focused: boolean, dark: boolean) =>
  late ? (dark ? "#ff788a" : "#c82d46") : focused ? (dark ? "#82b6ff" : "#155bd0") : "#527390";

interface FootprintMap {
  points: TrackPoint[];
  focusKey: string;
  label: string;
}

// ── 主组件：高德地图（+ 降级）────────────────────────────────────

export type CameraMemory = Map<string,{lng:number; lat:number; zoom:number}>;
export function MapView({
  cameraMemory, cameraKey, cameraContext,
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
  routePlaces = [],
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
  cameraMemory?:CameraMemory; cameraKey?:string; cameraContext?:string;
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
  todayRoutes?: TodayRouteLine[];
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
  const [viewport,setViewport]=useState<MapViewport>({center:{lat:city.lat,lng:city.lng}});
  const [mapRetry, setMapRetry] = useState(0);
  const jumpTo=useCallback((lat:number,lng:number)=>{
    const map=mapRef.current;
    if(map){map.__smoothZoom?.stop();map.setZoomAndCenter(10,wgsToGcj(lng,lat));}
  },[]);
  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady)return;
    const report=()=>{
      const c=map.getCenter(),b=map.getBounds(),sw=b.getSouthWest(),ne=b.getNorthEast();
      map.getContainer().dataset.mapScale = map.getZoom() < 11 ? "overview" : "local";
      const [lng,lat]=gcjToWgs(c.lng,c.lat),[west,south]=gcjToWgs(sw.lng,sw.lat),[east,north]=gcjToWgs(ne.lng,ne.lat);
      setViewport({center:{lat,lng},bounds:{west,south,east,north}});
    };
    report();map.on('moveend',report);map.on('zoomend',report);
    const container=map.getContainer();
    const stop=installMapLongPress(container,p=>{const r=container.getBoundingClientRect(),c=map.containerToLngLat([p.x-r.left,p.y-r.top]);map.__smoothZoom?.stop();map.setZoomAndCenter(Math.max(10,Math.min(18,map.getZoom()+2)),c);});
    return ()=>{map.off('moveend',report);map.off('zoomend',report);stop();};
  },[mapReady]);

  // ── 稳定化回调引用，避免每次渲染触发 effect ──
  const onSelectPlaceRef = useRef(onSelectPlace);
  onSelectPlaceRef.current = onSelectPlace;

  const amapKey = (import.meta.env.VITE_AMAP_KEY as string) || "";
  const mapStyle =
    mode === "business" ? "amap://styles/dark" : "amap://styles/normal";

  const appliedStyle = useRef("");
  const mapOptions = useRef({ city, mapStyle });
  mapOptions.current = { city, mapStyle };

  // 1) 初始化高德地图
  useEffect(() => {
    setMapReady(false);
    setMapError(false);
    if (!isPublicPreview && !amapKey) {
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
    (isPublicPreview ? readPublicMapKey() : Promise.resolve(amapKey))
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
          viewMode: "2D",
          scrollWheel: false, // AMap 原生滚轮缩放不流畅，自行实现
          mapStyle,
          features: ["bg", "point", "road", "building"],
        });
        instance = map;
        mapRef.current = map;
        appliedStyle.current = mapStyle;
        const removeBaseMap = isPublicPreview ? mountPreviewBaseMap(map) : undefined;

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
        const interruptZoom = () => { smoothZoom.stop(); pendingScale=1; };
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
          removeBaseMap?.();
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

  // 2) 同步 places → AMap markers（增量 diff：只增删变化的，不动没变的）
  useEffect(() => {
    if (!mapRef.current || !amapRef.current) return;
    const AMap = amapRef.current;
    const map = mapRef.current;
    const existing = markersMapRef.current;

    const markerContent = (place: Place, selected: boolean, icon: string) => {
      const element = document.createElement("button");
      element.type = "button";
      element.className = "map-marker-button";
      element.setAttribute("aria-label", `地图地点：${place.name}`);
      element.setAttribute("aria-pressed", String(selected));
      element.title = place.name;
      element.innerHTML = icon;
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

      if (old) {
        const icon = renderPlacePinHTML(place, isSelected, mode, routePlaces.findIndex(p => p.id === place.id));
        const previous = old.__place;
        if (old.__visual !== icon) {
          old.setContent(markerContent(place, isSelected, icon));
          old.setzIndex(isSelected ? 200 : 100);
          old.__visual = icon;
        }
        if (previous?.lat !== place.lat || previous.lng !== place.lng) old.setPosition([place.lng, place.lat]);
        old.__place = place;
      } else {
        const icon = renderPlacePinHTML(place, isSelected, mode, routePlaces.findIndex(p => p.id === place.id));
        const marker: PlaceMarker = new AMap.Marker({
          position: [place.lng, place.lat],
          content: markerContent(place, isSelected, icon),
          offset: new AMap.Pixel(-22, -22),
          zIndex: isSelected ? 200 : 100,
        });
        marker.__place = place;
        marker.__visual = icon;
        marker.on("click", () => onSelectPlaceRef.current(marker.__place ?? place));
        map.add(marker);
        existing.set(key, marker);
      }
    });
  }, [places, selectedPlace, mode, mapReady, routePlaces]);

  const previousFocus = useRef<{
    nonce: number;
    city: string;
    map: unknown;
  } | null>(null);
  // Preserve the camera when closing details; only explicit focus commands reset a city.
  const { id: selectedId, lat: selectedLat, lng: selectedLng } = selectedPlace ?? {};
  const { name: cityName, lat: cityLat, lng: cityLng, zoom: cityZoom } = city;
  const cameraCommand = JSON.stringify([cameraContext, focusNonce, selectedId, todayFocus, focusedLeg, routeFitCommand]);
  const manualCamera = useMapCameraIntent(mapReady ? mapRef.current : null, cameraCommand);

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
        map.setFitView([marker], !transition, avoid, 15);
      };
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
  }, [focusNonce, selectedId, selectedLat, selectedLng, cityName, cityLat, cityLng, cityZoom, mapReady, cameraCommand, manualCamera]);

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

  // Updating order redraws the line but preserves the user's map position.
  useEffect(() => {
    const map = mapRef.current,
      AMap = amapRef.current;
    if (!map || !AMap) return;
    const previous=Array.isArray(routeLineRef.current)?routeLineRef.current:routeLineRef.current?[routeLineRef.current]:[];
    if(previous.length)map.remove(previous);
    const paths=todayRoutes ? todayRoutes.map(leg=>leg.points.map(p=>[p.longitude,p.latitude]))
      : roadPoints?.length ? roadPoints.map(leg=>leg.map(p=>[p.longitude,p.latitude]))
      : routePlaces.length>1 ? [routePlaces.map(p=>[p.lng,p.lat])] : [];
    const layers = paths.flatMap((path,index) => {
      if (path.length < 2) return [];
      const focused = todayRoutes ? todayRoutes[index].id === todayFocus : focusedLeg === index;
      const dimmed = Boolean(todayRoutes ? todayFocus : focusedLeg !== undefined) && !focused;
      const opacity = dimmed ? .3 : focused ? 1 : .85;
      const line = new AMap.Polyline({
        path, strokeColor: routeColor(!!todayRoutes?.[index].late, focused, mode === "business"),
        strokeWeight: focused ? 4.5 : 3, lineJoin:"round", lineCap:"round",
        isOutline: focused, outlineColor: mode === "business" ? "#233445" : "#ffffff",
        borderWeight:1, strokeStyle: !demo && !isPublicPreview && (todayRoutes || roadPoints?.length) ? "solid" : "dashed",
        strokeOpacity:opacity, zIndex:focused ? 95 : 90,
      });
      return [{line, opacity}];
    });
    routeLineRef.current = layers.map(layer => layer.line);
    if (!layers.length) return;
    map.add(routeLineRef.current);
    if (!todayFocus || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    function reveal(now: number) {
      const progress = Math.min(1, Math.max(0, (now - start) / 180));
      for (const {line, opacity} of layers) line.setOptions({strokeOpacity: opacity * (.55 + .45 * progress)});
      if (progress < 1) frame = requestAnimationFrame(reveal);
    }
    reveal(start);
    return () => cancelAnimationFrame(frame);
  }, [routePlaces, roadPoints, todayRoutes, todayFocus, mapReady, focusedLeg, mode, demo]);

  // Frame the focused leg so the timeline and the map point at the same segment.
  useEffect(() => {
    const map = mapRef.current, AMap = amapRef.current;
    const points = todayRoutes?.find(route => route.id === todayFocus)?.points
      ?? (focusedLeg === undefined ? undefined : roadPoints?.[focusedLeg]);
    if (!map || !AMap || !points || points.length < 2) return;
    const line = new AMap.Polyline({ path: points.map(p => [p.longitude, p.latitude]) });
    const fit = () => {
      if (manualCamera.current === cameraCommand) return;
      const p = mapPadding(!todayRoutes);
      map.__smoothZoom?.stop();
      map.setFitView([line], window.matchMedia("(prefers-reduced-motion: reduce)").matches, [p.top,p.bottom,p.left,p.right],17);
    };
    fit();
    return onMapResize(fit,map);
  }, [focusedLeg, roadPoints, todayRoutes, todayFocus, mapReady, cameraCommand, manualCamera]);

  const routeBoundsKey = JSON.stringify([
    roadPoints?.map(leg=>[leg[0],leg.at(-1)]),routePlaces
      .map((p) => [p.lng, p.lat])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
  ]);
  const routeFitInput = useRef({ routePlaces, todayRoutes });
  routeFitInput.current = { routePlaces, todayRoutes };
  useEffect(() => {
    const { routePlaces, todayRoutes } = routeFitInput.current;
    const map = mapRef.current,
      AMap = amapRef.current;
    if (!map || !AMap || !routePlaces.length || selectedId || todayFocus) return;
    const targets = !todayRoutes && routeLineRef.current?.length
      ? routeLineRef.current
      : routePlaces.map(
          (p) =>
            markersMapRef.current.get(`${p.type}-${p.id}`) ??
            new AMap.Marker({ position: [p.lng, p.lat] }),
        );
    const fit = () => {
      if (manualCamera.current === cameraCommand) return;
      const padding = mapPadding(routeOverview);
      map.__smoothZoom?.stop();
      map.setFitView(
        targets,
        true,
        [padding.top, padding.bottom, padding.left, padding.right],
        todayRoutes ? 16 : 14,
      );
    };
    fit();
    return onMapResize(fit, map);
  }, [routeBoundsKey, mapReady, routeOverview, selectedId, todayFocus, routeFitCommand, cameraCommand, manualCamera]);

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
    const previous = cameraMemory.get(cameraKey);
    if (previous) map.setZoomAndCenter(previous.zoom,[previous.lng,previous.lat],true);
    const remember = () => {
      const {lng,lat}=map.getCenter();
      cameraMemory.set(cameraKey,{lng,lat,zoom:map.getZoom()});
      if (cameraMemory.size > 60) cameraMemory.delete(cameraMemory.keys().next().value!);
    };
    remember();
    map.on("moveend",remember); map.on("zoomend",remember);
    return () => { map.off("moveend",remember); map.off("zoomend",remember); };
  },[mapReady,cameraKey,cameraMemory]);
  return (
    <>
      {/* 高德地图容器：高德是唯一地图供应商，加载失败时不换用其他底图。 */}
      {!mapError && (
        <div ref={containerRef} className="amap-container h-full w-full" />
      )}

      {showMiniMap && !demo && mapReady && amapRef.current && <ChinaMiniMap mainMapCenter={viewport.center} mainMapBounds={viewport.bounds} onJumpToLocation={jumpTo} amap={amapRef.current} appearance={mode}/>}

      {/* 加载中 */}
      {!mapReady && !mapError && (
        <div className="map-loading" role="status" aria-label="地图加载中">
          <Loader2 className="animate-spin text-slate-400" size={28} />
        </div>
      )}

      {mapError && (
        <div className="map-unavailable" role="alert">
          <strong>高德地图暂不可用</strong>
          <p>行程、时间线与订单仍可正常查看。</p>
          <button type="button" onClick={() => setMapRetry(value => value + 1)}>重新加载地图</button>
        </div>
      )}
    </>
  );
}
