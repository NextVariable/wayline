import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { RefreshCw } from "lucide-react";
import { arrangePins, type MapRoute, type PinAnchor } from "../lib/spatialMap";
import type { Place } from "../types/place";

interface Props {
  places: Place[];
  routes: MapRoute[];
  focus?: string | null;
  selected?: string;
  next?: string;
  select: (place: Place) => void;
  retry: () => void;
}

// Fit the local coordinate extent at a uniform scale. No road geometry is inferred.
export function projectStops(places: Place[], width: number, height: number) {
  const lat = places.map(p => p.lat), lng = places.map(p => p.lng);
  const north = Math.max(...lat), south = Math.min(...lat);
  const east = Math.max(...lng), west = Math.min(...lng);
  const mid = (north + south) / 2;
  const parallel = Math.cos(mid * Math.PI / 180);
  const margin = width < 500 ? 52 : 95;
  const scale = Math.max(0, Math.min(
    (width - margin * 2) / Math.max(.0001, (east - west) * parallel),
    (height - Math.min(height / 2, 126)) / Math.max(.0001, north - south)
  ));
  return places.map(place => ({
    place, x:width / 2 + (place.lng - (east + west) / 2) * parallel * scale,
    y:height / 2 + (mid - place.lat) * scale,
  }));
}

export function StopDiagram({places, routes, focus, selected, next, select, retry}: Props) {
  const view = useRef<HTMLDivElement>(null);
  const [{width,height}, resize] = useState({width:0,height:0});
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      resize({width,height});
    });
    observer.observe(view.current!);
    return () => observer.disconnect();
  }, []);
  const leg = routes.find(route => route.id === focus);
  const active = selected ?? leg?.endpoints?.[1].id ?? next;
  const current = places.find(p => p.id === active);
  const cities = [...new Set(places.map(p => p.city).filter(Boolean))];
  const [choice, setChoice] = useState<{active?:string; city:string}>();
  const city = choice && choice.active === active && (!choice.city || cities.includes(choice.city))
    ? choice.city : current?.city;
  const visible = cities.length > 1 && city ? places.filter(p => p.city === city) : places;
  const pins = projectStops(visible, width, height).map(p => ({
    ...p, priority:p.place.id === active ? 6 : p.place.id === leg?.endpoints?.[0].id ? 4 : 1,
    labelWidth:Math.min(218, p.place.name.length * 14 + 22),
  }));
  const layout = arrangePins(pins, {left:0,top:0,right:width,bottom:height}, false, true);
  const byId = new Map(pins.map(pin => [pin.place.id,pin]));
  return <section aria-label="行程地点示意" className="stop-diagram">
    <header>
      <span role="status">高德离线 · 仅示意</span>
      <button type="button" onClick={retry} aria-label="重新加载地图"><RefreshCw size={14}/>重试</button>
    </header>
    {cities.length > 1 && <nav aria-label="示意图范围">
      {["", ...cities].map(name => <button type="button" key={name} aria-pressed={(city ?? "") === name}
        onClick={() => setChoice({city:name,active})}>{name || "全程"}</button>)}
    </nav>}
    <div ref={view} className="stop-plot">
      {width > 0 && height > 0 && <>
        <svg width="100%" height="100%" aria-hidden="true">
          {routes.map(route => {
            if (!route.endpoints) return null;
            const [from,to] = route.endpoints.map(p => byId.get(p.id));
            if (!from || !to || from === to) return null;
            return <line key={route.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
              data-current={route.id === focus || (!focus && to.place.id === active)}/>;
          })}
        </svg>
        {pins.map(pin => {
          const {place,x,y,priority} = pin;
          const number = places.indexOf(place) + 1;
          return <button key={place.id} type="button" className="map-marker-button" data-side={layout.get(pin)}
            aria-label={`地点 ${number}，${place.name}`} aria-pressed={active === place.id}
            style={{left:x-22,top:y-22,zIndex:priority,"--caption-shift":((pin as PinAnchor).shift ?? 0)+"px"} as CSSProperties}
            onClick={() => select(place)}>
            <span className="atlas-glyph"><span className="atlas-index">{number}</span></span>
            <span className="atlas-caption">{place.name}</span>
          </button>;
        })}
      </>}
    </div>
    <footer>虚线仅表示地点关系，不能用于导航</footer>
  </section>;
}
