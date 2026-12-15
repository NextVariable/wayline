import type { Place } from "../types/place";
import type { TravelMode } from "./todayMap";
import type { AMapInstance, AMapSdk } from "./amapTypes";

type Coord = [number, number];
export interface MapRoute {
  id: string;
  points: { latitude: number; longitude: number }[];
  late: boolean;
  endpoints?: [Place, Place];
  source?: "amap" | "synthetic" | "estimate";
  selectOption?:(index:number)=>void;
  completed?:boolean;
  intercity?:boolean;
  travelMode?: TravelMode;
  alternatives?:import("./routeShapes").RouteShape[];
  /** Display only: the first demo option can use a simulated duration. */
  exampleMinutes?:number;
  choice?:number;
  shapeState?:string;
  shapeAt?:number;
  minutes?:number;
  distance?:number;
  traffic?:import("./routeShapes").ShapePart[];
  segments?: {path: Coord[]; kind?: "walk" | "transit" | "road";
    traffic?: "畅通" | "缓行" | "拥堵" | "严重拥堵"}[];
}

export type MapStroke = {
  id: string; path: Coord[]; kind: "walk" | "road" | "transit" | "relation";
  traffic?: NonNullable<MapRoute["segments"]>[number]["traffic"];
  focus: "active" | "quiet" | "normal" | "alternative" | "past";
  option?: number;
};

const validPoint = ([longitude, latitude]: Coord) =>
  Number.isFinite(longitude) && Number.isFinite(latitude) && Math.abs(longitude)<=180 && Math.abs(latitude)<=90;

/** Never bridge holes in supplier data. Two sample endpoints show a relationship only. */
export function routeStrokes(routes: MapRoute[], focused?: string | null): MapStroke[] {
  return routes.flatMap((route): MapStroke[] => {
    const focus = focused ? (route.id === focused ? "active" : route.completed ? "past" : "quiet") : "normal";
    if (route.segments?.length) {
      const strokes:MapStroke[]=[];
      // Join only exactly shared vertices, never interpolate across a missing step.
      function append(parts:NonNullable<MapRoute["segments"]>,prefix:string,state:MapStroke["focus"],option?:number){
        let last:MapStroke|undefined;
        parts.forEach(({path,kind="road",traffic},i)=>{
          if(path.length<2 || !path.every(validPoint)){last=undefined;return;}
          const tail=last?.path.at(-1);
          if(last && last.kind===kind && last.traffic===traffic && tail?.[0]===path[0][0] && tail[1]===path[0][1]){
            last.path=last.path.concat(path.slice(1));
          }else{
            last={id:prefix+":"+i,path,kind,traffic,focus:state,option};
            strokes.push(last);
          }
        });
      }
      if(focus==="active")route.alternatives?.forEach((opt,i)=>{
        if(i!==(route.choice??0))append(opt.segments,route.id+":alt"+i,"alternative",i);
      });
      // The same alternative keeps its overlay when promoted or demoted.
      // Selection changes paint and hit testing, not geometry or ownership.
      const stable=focus==="active" && route.alternatives?.length;
      append(route.segments,stable?route.id+":alt"+(route.choice??0):route.id,focus);
      if(focus==="active" && route.traffic)append(route.traffic,route.id+":traffic",focus);
      return strokes;
    }
    const path = route.points.map<Coord>(p => [p.longitude,p.latitude]);
    if (path.length < 2 || !path.every(validPoint) || path.every(p=>p[0]===path[0][0] && p[1]===path[0][1])) return [];
    const kind = route.source !== "amap" ? "relation" :
      route.travelMode === "walking" ? "walk" : route.travelMode === "transit" ? "transit" : "road";
    return [{id:route.id,path,kind,focus}];
  });
}

const trafficColors = { "畅通":"#07816e", "缓行":"#d48a13", "拥堵":"#de5041", "严重拥堵":"#a32845" };
export function strokePaint(stroke: MapStroke, dark: boolean, zoom: number, direction?:"A"|"B") {
  const active = stroke.focus === "active", quiet = stroke.focus === "quiet";
  const walk = stroke.kind === "walk", link = stroke.kind === "relation";
  const alt=stroke.focus==="alternative", past=stroke.focus==="past";
  const width=zoom<10?6:zoom<13?9:12;
  const road = direction==="B" ? (dark?"#ff935c":"#de4920") : (stroke.kind==="transit"?(dark?"#77dcfa":"#0078af"):(dark?"#63bdff":"#1468ec"));
  const pigment = stroke.traffic ? trafficColors[stroke.traffic] : walk ? dark?"#b5dcff":"#275296" :
    stroke.kind==="transit" ? dark?"#49caff":"#006bdf" : dark?"#659fff":"#1355ed";
  return {
    strokeColor: direction && !stroke.traffic && !link && !walk && active ? road :
      direction && alt ? dark?"#8293a8":"#8799af" : alt ? dark?"#a8c8ff":"#799dde" : quiet || past || link ? dark?"#aabdd6":"#566982":pigment,
    strokeWeight: link ? active?3:2 : past?2:quiet?3:alt?5:walk?active?6:4:active?direction?Math.max(6, Math.min(11, 8.5+(zoom-12)*1.1)):width:5,
    lineJoin:"round",lineCap:"round",
    isOutline:!past,borderWeight:active&&!link?direction?1.65:2:1,outlineColor:direction && active && !link && !walk ?
      dark?"#102237":direction==="A"?"#083889":"#a03512":dark?"#0e1b35":"#fff",
    strokeStyle: link || walk ? "dashed":"solid",
    strokeDasharray: link?[6,8]:[2,5],
    showDir: !direction && !walk && !link && active && zoom>=11,
    strokeOpacity:past ? .28 : quiet ? .48 : alt ? .78 : active ? 1 : link ? .8 : .92,
    zIndex:stroke.traffic?92:active?90:alt?82:link?55:70,
    bubble: true,
  };
}

/** Keep geometry across zoom, selection, panel changes and theme switches. */
export function createRouteScene(map:AMapInstance, sdk:AMapSdk, direction?:"A"|"B") {
  type StrokeLayer = { shape: InstanceType<AMapSdk["Polyline"]>; stroke: MapStroke; paint: string; click?:()=>void };
  const layers = new Map<string, StrokeLayer>();
  let dark = false;
  let select:MapRoute["selectOption"];
  function paint(layer: StrokeLayer, zoom:number) {
    const style = strokePaint(layer.stroke,dark,zoom,direction);
    const key = JSON.stringify(style);
    if (key !== layer.paint) {
      layer.shape.setOptions(style);
      layer.paint = key;
    }
  }
  // AMap retains removed overlays until map teardown. Keep a bounded,
  // map-local set for the candidate, never a process-wide geometry cache.
  const idle: StrokeLayer[] = [];
  const same = (a: Coord[], b: Coord[]) =>
    a === b || (a.length === b.length && a.every(([x,y],i) => x===b[i][0] && y===b[i][1]));
  function retire(items:StrokeLayer[], closing=false) {
    if (!items.length) return;
    for (const layer of items) if (layer.click) layer.shape.off?.("click",layer.click);
    map.remove(items.map(l=>l.shape));
    for (const layer of items) {
      if (direction && !closing && idle.length < 48) idle.push(layer);
      else layer.shape.destroy?.();
    }
  }
  const zoomEnd = () => {
    const zoom = map.getZoom();
    layers.forEach(layer => paint(layer,zoom));
  };
  map.on("zoomend",zoomEnd);
  return {
    line:(id:string)=>layers.get(id)?.shape,
    update(strokes: MapStroke[], night:boolean, onSelect?:MapRoute["selectOption"]) {
      select=onSelect;
      dark = night;
      const next = new Set(strokes.map(s=>s.id));
      const removed: StrokeLayer[] = [], added: StrokeLayer["shape"][] = [];
      layers.forEach((layer,key)=>{
        if (next.has(key)) return;
        removed.push(layer);
        layers.delete(key);
      });
      const zoom = map.getZoom();
      for (const stroke of strokes) {
        const old = layers.get(stroke.id);
        if (old && same(old.stroke.path, stroke.path)) {
          old.stroke = stroke;
          paint(old,zoom);
          continue;
        }
        if (old) removed.push(old);
        const style = strokePaint(stroke,dark,zoom,direction);
        const match = idle.findIndex(l => same(l.stroke.path, stroke.path));
        const spare = match >= 0 ? idle.splice(match,1)[0] : idle.length >= 48 ? idle.pop() : undefined;
        const shape = spare?.shape ?? new sdk.Polyline({ path: stroke.path,...style });
        if (spare) {
          if (match < 0) shape.setPath(stroke.path);
          shape.setOptions(style);
        }
        const layer:StrokeLayer={shape,stroke,paint:JSON.stringify(style)};
        if(stroke.focus==="alternative"||stroke.focus==="active"){
          layer.click=()=>{
            const index=layer.stroke.option;
            if(index!==undefined && layers.get(stroke.id)===layer)select?.(index);
          };
          shape.on?.("click",layer.click);
        }
        layers.set(stroke.id,layer);
        added.push(shape);
      }
      retire(removed);
      if (added.length) map.add(added);
      return Array.from(layers.values(),l=>l.shape);
    },
    destroy() {
      map.off("zoomend",zoomEnd);
      retire(Array.from(layers.values()), true);
      for (const layer of idle) layer.shape.destroy?.();
      idle.length = 0;
      layers.clear();
    },
  };
}

const glyphs = {
  rail:"M5 16V6Q5 3 8 3H16Q19 3 19 6V16Q19 18 17 18H7Q5 18 5 16ZM5 11H19M8 15H8.2M16 15H16.2M9 18L6 21M15 18L18 21M12 3V11",
  flight:"M10 4Q12 0 14 4V9L21 14V16L14 14V18L16 20V21L12 20L8 21V20L10 18V14L3 16V14L10 9Z",
  stay:"M3 18V6M21 18V13Q21 10 18 10H12V15M3 15H21M8 9A2 2 0 1 0 8 13A2 2 0 1 0 8 9",
  school:"M2 9L12 4L22 9L12 14ZM6 11V17Q12 21 18 17V11M22 9V16",
  work:"M4 8H20Q21 8 21 9V18Q21 19 20 19H4Q3 19 3 18V9Q3 8 4 8ZM8 8V5H16V8M3 12Q12 16 21 12M12 13V15",
  event:"M4 5H20V21H4ZM4 10H20M8 3V7M16 3V7M9 15L11 17L15 13",
  meal:"M4 3V9Q7 13 10 9V3M7 3V21M18 21V3Q13 6 14 14H18",
  saved:"M5 5Q5 3 7 3H17Q19 3 19 5V21L12 16L5 21Z",
  search:"M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21",
};
export function pinKind(p:Place) {
  if (/机场|航站楼/.test(p.name)) return "flight";
  if (/酒店|宾馆|旅馆/.test(p.name)) return "stay";
  if (p.category==="transport" || /火车站|高铁站/.test(p.name)) return "rail";
  if (p.category==="food") return "meal";
  if (p.category==="university" || /大学|学院|校区/.test(p.name)) return "school";
  if (/展览|会展|活动/.test(p.name)) return "event";
  if (p.isSaved) return "saved";
  if (p.category==="business") return "work";
  return p.calendarEventIds?.length ? "event" : "search";
}
export function pinGlyph(kind:keyof typeof glyphs) {
  return '<svg aria-hidden="true" width="17" height="17" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="'+glyphs[kind]+'"/></svg>';
}

export type PinAnchor = { x:number; y:number; priority:number; labelWidth:number; shift?:number };
type Placement = "right" | "left" | "above" | "below" | "icon" | "dot" | "stack";
export function arrangePins(pins: PinAnchor[], bounds: {left:number; top:number; right:number; bottom:number}, overview:boolean, vertical=false) {
  const result = new Map<PinAnchor,Placement>();
  const occupied: {x:number;y:number;w:number;h:number}[]=[];
  const ordered = pins.slice().sort((a,b)=>b.priority-a.priority);
  for (const pin of ordered) {
    const {x,y} = pin;
    const distance = occupied.reduce((min,p)=> Math.min(min,Math.hypot(x-p.x,y-p.y)),Infinity);
    const crowded = distance < 37;
    occupied.push({x,y,w:crowded ? 6 : 18,h:crowded ? 6 : 18});
    result.set(pin,distance < 20 ? "stack" : crowded ? "dot" : "icon");
  }
  for (const p of ordered) {
    if (result.get(p)!=="icon" || (overview && p.priority<3)) continue;
    const w = p.labelWidth/2,h=16;
    const sides=[["right",w+21,0],["left",-w-21,0]] as const;
    const ends=vertical && p.priority===4
      ? [["below",0,42],["above",0,-42]] as const
      : [["above",0,-40],["below",0,40]] as const;
    for (const [side,dx,dy] of vertical?[...ends,...sides]:[...sides,...ends]) {
      const x=vertical && !dx ? Math.max(bounds.left+w,Math.min(bounds.right-w,p.x)) : p.x+dx;
      const y=p.y+dy;
      if(vertical && !dx && Math.abs(x-p.x)>w-12)continue;
      if (x-w<bounds.left || x+w>bounds.right || y-h<bounds.top || y+h>bounds.bottom) continue;
      if (occupied.some(box=>Math.abs(x-box.x)<w+box.w+2 && Math.abs(y-box.y)<h+box.h+2)) continue;
      if(vertical && !dx)p.shift=x-p.x;
      result.set(p,side);
      occupied.push({x,y,w,h});
      break;
    }
  }
  return result;
}

/** Camera identity ignores ETA, route styling and intermediate geometry within
 * the same geographic bounds. Full geometry remains on the render layers. */
export function activeBounds(strokes: MapStroke[]):string {
  let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity;
  for (const s of strokes) {
    if (s.focus!=="active") continue;
    for (const [x,y] of s.path) {
      west=Math.min(west,x); east=Math.max(east,x);
      south=Math.min(south,y); north=Math.max(north,y);
    }
  }
  return Number.isFinite(west) ? [west,south,east,north].join(",") : "";
}
