import {useEffect,useState} from "react";
import {isCalendarEntry,type CalendarEntry} from "../lib/calendarEvents";
import {groupBusinessTrips} from "../lib/businessTrips";
import {isSite} from "./decisions";
import type {Props} from "./PersonalLive";

interface RecordRow {
  start:string;end:string;title:string;location:string;
  city:string;name:string;lat:number;lng:number;
}
export function toEvents(items:RecordRow[],date:string):CalendarEntry[]{
  return items.map((r,i):CalendarEntry=>{
    const id="owner-import:"+date+":"+i;
    return {id,uid:id,title:r.title,location:r.location,description:"",
      start:r.start,end:r.end,allDay:false,timezone:"Asia/Shanghai",calendar:"Google 日历 · 一次导入",
      place:{id,name:r.name,city:r.city,address:r.location,lng:r.lng,lat:r.lat,
        category:"business",type:"user",source:"imported",openingHours:"",tags:[],description:"",
        reason:"",status:"want_to_go",isSaved:false,distanceText:"",externalLinks:{}}};
  }).filter(isCalendarEntry) as CalendarEntry[];
}
export function useOwnerImport(p:Props){
  const ready=isSite&&p.account==="ready";
  const [view,set]=useState<{date?:string;rows:CalendarEntry[];failed?:boolean}>();
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!ready)return;
    const controller=new AbortController();
    let timer:number;
    fetch("/api/r3/import",{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])})
     .then(async r=>{
       if(!r.ok)throw Error();
       const v=await r.json();
       if(controller.signal.aborted)return;
       if(!v.date||v.expires<=Date.now()){set({rows:[]});return}
       set({rows:toEvents(v.rows,v.date),date:v.date});
       timer=window.setTimeout(()=>set({rows:[]}),Math.min(2147483647,v.expires-Date.now()));
     }).catch(()=>{if(!controller.signal.aborted)set({rows:[],failed:true})});
    return ()=>{controller.abort();clearTimeout(timer)};
  },[ready,attempt]);
  const rows=ready&&view&&!p.calendar?.connected?view.rows.filter(r=>!p.entries.some(e=>e.title===r.title&&Date.parse(e.start)===Date.parse(r.start))):[];
  const entries=rows.length?[...p.entries,...rows]:p.entries;
  const planned=rows.length?p.home?groupBusinessTrips(entries,{home:p.home,boundaries:{}},p.today):
    [...p.planned,...[...new Set(rows.map(r=>r.place!.city))].map(city=>{
      const local=rows.filter(r=>r.place?.city===city);
      return {id:"import:"+city,cities:[city],days:[...new Set(local.map(r=>r.start.slice(0,10)))].sort().map(date=>({date,events:local.filter(r=>r.start.slice(0,10)===date)}))};
    })]:p.planned;
  async function hide(){
    if(!window.confirm("隐藏本次导入的全部安排？原 Google 日历不受影响。"))return;
    try{
      const r=await fetch("/api/r3/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dismiss:true})});
      if(!r.ok)throw Error();
      set({rows:[]});
    }catch{window.alert("隐藏失败，请重试。")}
  }
  return {waiting:ready&&!view,failed:ready&&view?.failed,refresh:()=>retry(n=>n+1),entries,planned,hide,date:rows.length?view?.date:undefined};
}
