import type { AMapInstance,AMapSdk } from "../lib/amapTypes";
import type { MapStroke } from "../lib/spatialMap";

// A short moving accent above the complete route. Sample only original vertices,
// with independent spans on each side of a transfer or a geometry break.
export function traceSelection(map:AMapInstance,sdk:AMapSdk,strokes:MapStroke[]){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const spans=strokes.filter(s=>s.focus==="active" && !s.traffic && s.kind!=="relation");
  const count=spans.reduce((n,s)=>n+s.path.length-1,0);
  if(count<4)return;
  const line=new sdk.Polyline({path:spans[0].path.slice(0,2),strokeColor:"#fff",strokeWeight:2,
    strokeOpacity:.88,lineCap:"round",lineJoin:"round",bubble:true,zIndex:95});
  map.add([line]);
  const container=map.getContainer();
  let frame=0,done=false,last=-1;
  function cancel(){
    if(done)return;
    done=true;
    cancelAnimationFrame(frame);
    container.removeEventListener("pointerdown",cancel,true);
    container.removeEventListener("wheel",cancel,true);
    map.remove([line]);
  }
  container.addEventListener("pointerdown",cancel,true);
  container.addEventListener("wheel",cancel,{capture:true,passive:true});
  const start=performance.now();
  function advance(now:number){
    const n=Math.floor(count*Math.max(0,now-start)/680);
    if(n>=count)return cancel();
    if(n!==last){
      last=n;
      let end=n+1;
      for(const {path} of spans){
        if(end>=path.length){end-=path.length-1;continue;}
        line.setPath(path.slice(Math.max(0,end-Math.ceil(count*.09)),end+1));
        break;
      }
    }
    frame=requestAnimationFrame(advance);
  }
  frame=requestAnimationFrame(advance);
  return cancel;
}
