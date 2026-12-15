import {useLayoutEffect,useRef} from "react";
import {CarFront,Footprints,TrainFront,CarTaxiFront} from "lucide-react";
import type {AMapInstance} from "../lib/amapTypes";
import type {MapRoute} from "../lib/spatialMap";
import {modeName} from "../lib/todayMap";
import {mapPadding} from "./mapCamera";
import "./RouteCallouts.css";

type Box={left:number;top:number;right:number;bottom:number};
const hits=(a:Box,b:Box)=>a.left<b.right+5 && a.top<b.bottom+5 && a.right>b.left-5 && a.bottom>b.top-5;
// Use distance along the route, not vertex order. A ramp can have more
// vertices than the rest of the expressway combined.
type Parts={path:[number,number][]}[];
const sampleCache=new WeakMap<Parts,[number,number][]>();
export function labelSamples(parts:Parts){
  const cached=sampleCache.get(parts);
  if(cached)return cached;
  const spans:{a:[number,number];b:[number,number];end:number;length:number}[]=[];
  let total=0;
  for(const {path} of parts)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];
    const length=Math.hypot((b[0]-a[0])*Math.cos(a[1]*Math.PI/180),b[1]-a[1]);
    if(length>0)spans.push({a,b,length,end:total+=length});
  }
  const points:[number,number][]=[];
  if(!spans.length)return points;
  let j=0;
  for(let i=0;i<=100;i++){
    const distance=total*i/100;
    while(j<spans.length-1 && spans[j].end<distance)j++;
    const {a,b,end,length}=spans[j],u=Math.min(1,Math.max(0,1-(end-distance)/length));
    points.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]);
  }
  sampleCache.set(parts,points);
  return points;
}

export function RouteCallouts({map,route}:{map:AMapInstance;route:MapRoute}){
  const host=useRef<HTMLDivElement>(null);
  const {alternatives,choice=0,travelMode}=route;
  useLayoutEffect(()=>{
    const el=host.current;
    if(!el || !alternatives || !map.lngLatToContainer)return;
    const anchor=map.getContainer();
    const bearing=el.closest("[data-direction]") ? el.querySelector<HTMLElement>(".course-arrow"):null;
    const nodes=Array.from(el.querySelectorAll<HTMLButtonElement>(".map-callout"));
    // Sample only for label collision checks, never to generate geometry.
    const paths=alternatives.map(shape=>labelSamples(shape.segments));
    const guard=paths[choice]??[];
    const samples=paths.map(path=>[50,42,58,34,66,26,74,18,82,12,88,6,94].map(i=>path[i]));
    const positions=new Map<HTMLElement,{point:[number,number];dx:number;dy:number;w:number;h:number}>();
    let bounds={left:0,right:0,top:0,bottom:0};
    let raf=0, tracking=0;
    function follow(){
      if(raf||tracking)return;
      tracking=requestAnimationFrame(()=>{
        tracking=0;
        if(raf||!el?.isConnected||!map.lngLatToContainer)return;
        const occupied:Box[]=[];
        for(const [n,{point,dx,dy,w,h}] of positions){
          const p=map.lngLatToContainer(point),left=Math.round(p.x+dx),top=Math.round(p.y+dy);
          const box={left,top,right:left+w,bottom:top+h};
          const visible=left>=bounds.left && top>=bounds.top && box.right<=bounds.right && box.bottom<=bounds.bottom&&!occupied.some(b=>hits(box,b));
          n.style.visibility=visible?"visible":"hidden";
          if(visible){
            n.style.transform="translate3d("+left+"px,"+top+"px,0)";
            occupied.push(box);
          }
        }
        if(bearing)bearing.hidden=true;
      });
    }
    function layout(){
      raf=0;
      if(!el?.isConnected||!map.lngLatToContainer)return;
      const frame=el.getBoundingClientRect(),padding=mapPadding(false);
      const mobile=frame.width<=700;
      const review=el.closest("[data-direction]");
      const left=mobile?8:padding.left-(review?60:16),top=review?(mobile?72:98):mobile?145:94;
      const bottom=frame.height-padding.bottom+(mobile?36:0);
      const right=frame.width-(mobile?8:review && frame.width<=970?18:76);
      positions.clear();
      bounds={left,right,top,bottom};
      const used:Box[]=[];
      for(const item of (review??anchor.parentElement)?.querySelectorAll(".passage-tools,.passage-modes,.passage-panel,.map-controls,.atlas-key,.workspace-route-overview")??[]){
        const r=item.getBoundingClientRect();
        if(r.width && r.height)used.push({left:r.left-frame.left,right:r.right-frame.left,top:r.top-frame.top,bottom:r.bottom-frame.top});
      }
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
          for(const side of (review && index===choice?[1,-1]:[-1,1])){
            const l=Math.round(Math.max(left,Math.min(right-w,x-w/2))),t=Math.round(y+(side===1?15:-15-h));
            if(x-l<14 || x-l>w-14)continue;
            const box={left:l,top:t,right:l+w,bottom:t+h};
            if(l<left||l+w>right||t<top||t+h>bottom||used.some(b=>hits(b,box)))continue;
            if(!pass && blocked(box))continue;
            positions.set(n,{point,dx:l-x,dy:t-y,w,h});
            used.push(box);
            n.style.setProperty("--pointer",Math.round(x-l)+"px");
            n.style.transform='translate3d('+l+'px,'+t+'px,0)';
            n.dataset.side=side===1?'below':'above';
            shown=true;break;
          }
          if(shown)break search;
        }
        n.style.visibility=shown?'visible':'hidden';
      }
      if(bearing){
        // Point along one real uninterrupted span, never across a transfer gap.
        let best=0;
        let transform="";
        for(const part of alternatives?.[choice]?.segments??[]){
          if(part.kind==="walk")continue;
          const step=Math.max(1,Math.floor(part.path.length/110));
          for(let i=step;i<part.path.length;i+=step){
            const a=project(part.path[i-step]), b=project(part.path[i]);
            const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
            const length=Math.hypot(b.x-a.x,b.y-a.y);
            if(length<Math.max(15,best) || x<left+14 || x>right-14 || y<top+14 || y>bottom-14 ||
              used.some(r=>hits(r,{left:x-13,right:x+13,top:y-13,bottom:y+13})))continue;
            const mid=project(part.path[i-Math.floor(step/2)]);
            if(step>1 && Math.abs((mid.x-a.x)*(b.y-a.y)-(mid.y-a.y)*(b.x-a.x))/length>1.5)continue;
            best=length;
            transform="translate("+x+"px,"+y+"px) rotate("+Math.atan2(b.y-a.y,b.x-a.x)+"rad)";
          }
        }
        bearing.hidden=!transform;
        if(transform)bearing.style.transform=transform;
      }
    }
    function queue(){if(!raf)raf=requestAnimationFrame(layout)}
    const events=["zoomend","moveend","resize","pitchend","rotateend"];
    map.on("mapmove",follow);map.on("zoomchange",follow);
    events.forEach(e=>map.on(e,queue));
    const observer=new MutationObserver(queue);
    observer.observe(anchor,{subtree:true,attributes:true,attributeFilter:["data-side"]});
    window.addEventListener("wayline:sheet-settled",queue);
    const resize=new ResizeObserver(queue);
    nodes.forEach(n=>resize.observe(n));
    const sheet=el.closest("[data-direction], .workspace")?.querySelector(".passage-panel,.business-trips-panel,.workspace-sidebar");
    if(sheet)resize.observe(sheet);
    queue();
    return ()=>{map.off("mapmove",follow);map.off("zoomchange",follow);cancelAnimationFrame(tracking);resize.disconnect();observer.disconnect();cancelAnimationFrame(raf);events.forEach(e=>map.off(e,queue));window.removeEventListener("wayline:sheet-settled",queue)};
  },[map,alternatives,choice,route.minutes]);
  if(!alternatives || !travelMode)return null;
  const Icon=travelMode==="walking"?Footprints:travelMode==="transit"?TrainFront:travelMode==="driving"?CarTaxiFront:CarFront;
  return <div ref={host} className="route-annotations">
    <i className="course-arrow" aria-hidden="true" hidden/>
    {alternatives.map((shape,i)=>({shape,i})).sort((a,b)=>Number(b.i===choice)-Number(a.i===choice) || a.shape.duration-b.shape.duration).map(({shape,i})=>{
      const selected=choice===i;
      const simulated=i===0 && route.exampleMinutes!=null;
      const duration=simulated?route.exampleMinutes:selected?route.minutes:Math.ceil(shape.duration/60);
      const km=(shape.distance/1000).toFixed(1);
      if(!selected && !route.selectOption)return null;
      return <button type="button" key={route.id+travelMode+i} data-choice={i} aria-pressed={selected}
        disabled={selected} className="map-callout" aria-label={modeName(travelMode)+"路线 "+(i+1)+" · "+duration+" 分钟 · "+km+" 公里"}
        onClick={()=>route.selectOption?.(i)}>
        <span><Icon size={selected?18:14}/>{selected && (travelMode==="driving"||travelMode==="selfDrive") && <small>{simulated?"模拟":"车程"}</small>}<b>{duration}</b> 分{selected && <small>{km} km</small>}{!selected && <small>{simulated?"示例":"路线 "+(i+1)}</small>}</span>
      </button>;
    })}
  </div>;
}
