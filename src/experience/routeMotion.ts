import type {AMapInstance} from "../lib/amapTypes";
import type {createRouteScene, MapStroke} from "../lib/spatialMap";

// Unveil the actual spans in travel order. Never draw across a transfer.
export function traceSelection(map:AMapInstance,scene:ReturnType<typeof createRouteScene>,strokes:MapStroke[]){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  let total=0;
  const spans=strokes.filter(s=>s.focus==="active"&&!s.traffic&&s.kind!=="relation"&&s.path.length>1).map(s=>{
    const ends=s.path.map(([x,y],i)=>{
      if(i)total+=Math.hypot((x-s.path[i-1][0])*Math.cos(y*Math.PI/180),y-s.path[i-1][1]);
      return total;
    });
    return {s,line:scene.line(s.id),ends,n:s.path.length};
  });
  if(!total)return;
  const container=map.getContainer();
  let frame=0;
  function cancel(){
    cancelAnimationFrame(frame);
    container.removeEventListener("pointerdown",cancel,true);
    container.removeEventListener("wheel",cancel,true);
    for(const {s,line,n} of spans)if(n<s.path.length && line && scene.line(s.id)===line)line.setPath(s.path);
  }
  const start=performance.now();
  function advance(now:number){
    const progress=Math.max(0,(now-start)/360);
    if(progress>=1)return cancel();
    const limit=total*(1-(1-progress)**2);
    for(const span of spans){
      if(!span.line||scene.line(span.s.id)!==span.line)continue;
      const i=span.ends.findIndex(x=>x>limit);
      const count=i<0?span.ends.length:Math.max(2,i);
      if(count===span.n)continue;
      span.n=count;
      span.line.setPath(span.s.path.slice(0,count));
    }
    frame=requestAnimationFrame(advance);
  }
  container.addEventListener("pointerdown",cancel,true);
  container.addEventListener("wheel",cancel,{capture:true,passive:true});
  frame=requestAnimationFrame(advance);
  return cancel;
}
