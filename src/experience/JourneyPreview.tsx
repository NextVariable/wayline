import { useEffect, useState } from "react";
import { Play, Pause, X, ChevronRight } from "lucide-react";
import type { Place } from "../types/place";
import { Control } from "./Controls";
import "./JourneyPreview.css";

export type Moment = { place:Place; title:string; date:string };

// Group nearby events into a few chapters. No timers until explicitly started.
export function JourneyPreview({moments,focus,finish}:{moments:Moment[];focus:(p:Place)=>void;finish:()=>void}) {
  const [index,setIndex]=useState(-1);
  const [playing,setPlaying]=useState(false);
  const current=moments[index];
  const stop=()=>{setIndex(-1); setPlaying(false);finish();};
  const advance=()=>{
    const next=moments[index+1];
    if(!next) return stop();
    setIndex(index+1);focus(next.place);
  };
  useEffect(()=>{
    if(!current) return;
    const cancel=()=>{setIndex(-1);setPlaying(false);};
    const input=(e:Event)=>{if(!(e.target as Element)?.closest?.(".journey-controls"))cancel();};
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();stop();}};
    const timer=playing?setTimeout(advance,3200):undefined;
    window.addEventListener("keydown",key,true);
    window.addEventListener("pointerdown",input,true);
    window.addEventListener("wheel",input,true);
    return ()=>{clearTimeout(timer);window.removeEventListener("keydown",key,true);window.removeEventListener("pointerdown",input,true);window.removeEventListener("wheel",input,true);};
  },[current,playing,index]); // eslint-disable-line react-hooks/exhaustive-deps
  if(moments.length<2)return null;
  return <div className="journey-controls">
    {!current?<Control onClick={()=>{setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);advance();}}><Play size={15}/>预览行程</Control>:<>
      <Control tone="icon" aria-label={playing?"暂停":"继续播放"} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={16}/>:<Play size={16}/>}</Control>
      <span aria-live="polite"><small>{current.date}　{index+1} / {moments.length}</small>{current.title}</span>
      <Control tone="icon" aria-label="下一段" onClick={advance}><ChevronRight size={17}/></Control>
      <Control tone="icon" aria-label="结束预览" onClick={stop}><X size={16}/></Control>
    </>}
  </div>;
}
