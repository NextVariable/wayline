import { useEffect, useState } from "react";
import { Play, Pause, X, ChevronRight } from "lucide-react";
import type { Place } from "../types/place";
import { Control } from "./Controls";
import "./JourneyPreview.css";

export type Moment = { id:string;place:Place; title:string; date:string };

// Group nearby events into a few chapters. No timers until explicitly started.
export function JourneyPreview({moments,focus,finish,begin}:{begin:()=>void;moments:Moment[];focus:(p:Place,id:string)=>void;finish:(manual:boolean)=>void}) {
  const [index,setIndex]=useState(-1);
  const [playing,setPlaying]=useState(false);
  const current=moments[index];
  const stop=(manual=false)=>{setIndex(-1); setPlaying(false);finish(manual);};
  const advance=()=>{
    const next=moments[index+1];
    if(!next) return stop();
    setIndex(index+1);focus(next.place,next.id);
  };
  useEffect(()=>{
    if(!current) return;

    const input=(e:Event)=>{if(!(e.target as Element)?.closest?.(".journey-controls"))stop(!!(e.target as Element)?.closest?.(".amap-container"));};
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();stop();}};
    const previous=moments[index-1]?.place;
    const km=previous?Math.hypot(96*(current.place.lng-previous.lng),111*(current.place.lat-previous.lat)):0;
    const timer=playing?setTimeout(advance,2600+Math.min(2000,km*85)):undefined;
    window.addEventListener("keydown",key,true);
    window.addEventListener("pointerdown",input,true);
    window.addEventListener("wheel",input,true);
    return ()=>{clearTimeout(timer);window.removeEventListener("keydown",key,true);window.removeEventListener("pointerdown",input,true);window.removeEventListener("wheel",input,true);};
  },[current,playing,index]); // eslint-disable-line react-hooks/exhaustive-deps
  if(moments.length<2)return null;
  return <div className="journey-controls">
    {!current?<Control onClick={()=>{begin();setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);advance();}}><Play size={15}/>预览行程</Control>:<>
      <Control tone="icon" aria-label={playing?"暂停":"继续播放"} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={16}/>:<Play size={16}/>}</Control>
      <span aria-live="polite"><small>{current.date}　{index+1} / {moments.length}</small>{current.title}</span>
      <Control tone="icon" aria-label="下一段" onClick={advance}><ChevronRight size={17}/></Control>
      <Control tone="icon" aria-label="结束预览" onClick={()=>stop()}><X size={16}/></Control>
    </>}
  </div>;
}
