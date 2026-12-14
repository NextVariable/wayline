import {useLayoutEffect,useRef} from "react";
import {CarFront,Footprints,TrainFront,CarTaxiFront} from "lucide-react";
import type {AMapInstance} from "../lib/amapTypes";
import type {MapRoute} from "../lib/spatialMap";
import {modeName} from "../lib/todayMap";
import {mapPadding} from "./mapCamera";
import "./RouteCallouts.css";

type Box={left:number;top:number;right:number;bottom:number};
const hits=(a:Box,b:Box)=>a.left<b.right+5 && a.top<b.bottom+5 && a.right>b.left-5 && a.bottom>b.top-5;
const fractions=[.49,.33,.67,.21,.79,.41,.56,.13,.87];

export function RouteCallouts({map,route}:{map:AMapInstance;route:MapRoute}){
  const host=useRef<HTMLDivElement>(null);
  const {alternatives,choice=0,travelMode}=route;
  useLayoutEffect(()=>{
    const el=host.current;
    if(!el || !alternatives || !map.lngLatToContainer)return;
    const anchor=map.getContainer();
    const nodes=Array.from(el.querySelectorAll<HTMLButtonElement>(".map-callout"));
    // Sample only for label collision checks, never to generate geometry.
    const main=alternatives[choice]?.segments.flatMap(s=>s.path)??[];
    const guard=main.filter((_,i)=>i%Math.max(1,Math.floor(main.length/64))===0);
    const samples=alternatives.map(shape=>{
      const path=shape.segments.flatMap(s=>s.path);
      return fractions.map(f=>path[Math.floor(f*path.length)]);
    });
    let raf=0;
    function layout(){
      raf=0;
      if(!el?.isConnected||!map.lngLatToContainer)return;
      const frame=el.getBoundingClientRect(),padding=mapPadding(false);
      const mobile=frame.width<=700;
      const left=mobile?8:padding.left-16,top=mobile?145:94;
      const bottom=frame.height-padding.bottom+(mobile?36:0);
      const right=frame.width-(mobile?8:76);
      const used:Box[]=[];
      const project=map.lngLatToContainer.bind(map);
      const path=guard.map(p=>project(p));
      for(const pin of anchor.querySelectorAll<HTMLElement>('.map-marker-button:not([data-side=stack]) :is(.atlas-caption,.atlas-glyph)')){
        if(getComputedStyle(pin).visibility==="hidden")continue;
        const r=pin.getBoundingClientRect();
        used.push({left:r.left-frame.left,right:r.right-frame.left,top:r.top-frame.top,bottom:r.bottom-frame.top});
      }
      const entries=nodes.map(n=>({n,w:n.offsetWidth,h:n.offsetHeight,index:Number(n.dataset.choice)}));
      for(const {n,w,h,index} of entries){
        let shown=false;
        const blocked=(box:Box)=>path.some(p=>p.x>box.left-6 && p.x<box.right+6 && p.y>box.top-6 && p.y<box.bottom+6);
        search:for(const pass of (index===choice?[0,1]:[0]))for(const point of samples[index]){
          if(!point)continue;
          const {x,y}=map.lngLatToContainer(point);
          if(x<left||x>right||y<top||y>bottom)continue;
          for(const side of [-1,1]){
            const l=Math.round(x-w/2),t=Math.round(y+(side===1?13:-13-h));
            const box={left:l,top:t,right:l+w,bottom:t+h};
            if(l<left||l+w>right||t<top||t+h>bottom||used.some(b=>hits(b,box)))continue;
            if(!pass && blocked(box))continue;
            used.push(box);
            n.style.transform='translate3d('+l+'px,'+t+'px,0)';
            n.dataset.side=side===1?'below':'above';
            shown=true;break;
          }
          if(shown)break search;
        }
        n.style.visibility=shown?'visible':'hidden';
      }
    }
    function queue(){if(!raf)raf=requestAnimationFrame(layout)}
    const events=["mapmove","zoomchange","zoomend","moveend","resize","pitchend","rotateend"];
    events.forEach(e=>map.on(e,queue));
    const observer=new MutationObserver(queue);
    observer.observe(anchor,{subtree:true,attributes:true,attributeFilter:["data-side"]});
    window.addEventListener("wayline:sheet-settled",queue);
    queue();
    return ()=>{observer.disconnect();cancelAnimationFrame(raf);events.forEach(e=>map.off(e,queue));window.removeEventListener("wayline:sheet-settled",queue)};
  },[map,alternatives,choice,route.minutes]);
  if(!alternatives || !travelMode)return null;
  const Icon=travelMode==="walking"?Footprints:travelMode==="transit"?TrainFront:travelMode==="driving"?CarTaxiFront:CarFront;
  return <div ref={host} className="route-annotations">
    {alternatives.map((shape,i)=>({shape,i})).sort((a,b)=>Number(b.i===choice)-Number(a.i===choice)).map(({shape,i})=>{
      const selected=choice===i;
      const simulated=i===0 && route.exampleMinutes!=null;
      const duration=simulated?route.exampleMinutes:selected?route.minutes:Math.ceil(shape.duration/60);
      const km=(shape.distance/1000).toFixed(1);
      if(!selected && !route.selectOption)return null;
      return <button type="button" key={route.id+travelMode+i} data-choice={i} aria-pressed={selected}
        disabled={selected} className="map-callout" aria-label={modeName(travelMode)+"路线 "+(i+1)+" · "+duration+" 分钟 · "+km+" 公里"}
        onClick={()=>route.selectOption?.(i)}>
        <span><Icon size={selected?18:14}/>{selected && (travelMode==="driving"||travelMode==="selfDrive") && <small>车程</small>}<b>{duration}</b> 分{selected && <small>{km} km</small>}{!selected && <small>{simulated?"示例":"路线 "+(i+1)}</small>}</span>
      </button>;
    })}
  </div>;
}
