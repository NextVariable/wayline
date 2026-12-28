import {useEffect,useState} from "react";
import {isCalendarEntry,type CalendarEntry} from "../lib/calendarEvents";
import {groupBusinessTrips} from "../lib/businessTrips";
import {isSite} from "./decisions";
import type {Props} from "./PersonalLive";

interface RecordRow {
  start:string;end:string;title:string;location:string;
  city?:string;name?:string;lat?:number;lng?:number;
  source?:"calendar"|"gmail";allDay?:boolean;
}
export function toEvents(items:RecordRow[],date:string):CalendarEntry[]{
  return items.map((r,i):CalendarEntry=>{
    const identity=JSON.stringify([r.start,r.title,r.location,r.source]);
    const tag=Array.from(identity).reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619),2166136261)>>>0;
    const id="owner-import:"+(r.source?"feed:"+tag:date+":"+i);
    return {id,uid:id,title:r.title,location:r.location,description:"",
      start:r.start,end:r.end,allDay:r.allDay===true,timezone:"Asia/Shanghai",calendar:r.source==="gmail"?"Gmail 订单":r.source==="calendar"?"Google 日历":"Google 日历 · 一次导入",
      place:r.name&&r.city&&r.lat!==undefined&&r.lng!==undefined?{id,name:r.name,city:r.city,address:r.location,lng:r.lng,lat:r.lat,
        category:"business",type:"user",source:"imported",openingHours:"",tags:[],description:"",
        reason:"",status:"want_to_go",isSaved:false,distanceText:"",externalLinks:{}}:undefined};
  }).filter(isCalendarEntry) as CalendarEntry[];
}
export function useOwnerImport(p:Props){
  const ready=isSite&&p.account==="ready"&&!(p.calendar?.connected&&p.mail?.connected);
  const [view,set]=useState<{date?:string;expired?:boolean;updated?:number;calendar?:number;gmail?:number;rows:CalendarEntry[];failed?:boolean}>();
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!ready){set(undefined);return}
    const controller=new AbortController();
    let timer:number;
    fetch("/api/r3/import",{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])})
     .then(async r=>{
       if(!r.ok)throw Error();
       const v=await r.json();
       if(controller.signal.aborted)return;
       if(v.updated&&(v.expired||v.expires<=Date.now())){set({rows:[],updated:v.updated,expired:true});return}
       if(!v.date||v.expires<=Date.now()){set({rows:[]});return}
       set({rows:toEvents(v.rows,v.date),date:v.date,updated:v.updated,calendar:v.calendar,gmail:v.gmail});
       timer=window.setTimeout(()=>set({rows:[],expired:!!v.updated,updated:v.updated}),Math.min(2147483647,v.expires-Date.now()));
     }).catch(()=>{if(!controller.signal.aborted)set({rows:[],failed:true})});
    return ()=>{controller.abort();clearTimeout(timer)};
  },[ready,attempt]);
  useEffect(()=>{
    if(!ready)return;
    const refresh=()=>{if(!document.hidden)retry(n=>n+1)};
    const timer=window.setInterval(refresh,300000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh)};
  },[ready]);
  const visible=ready?view:undefined;
  const rows=ready&&view?view.rows.filter(r=>(r.calendar==="Gmail 订单"?!p.mail?.connected:!p.calendar?.connected)&&!p.entries.some(e=>e.title===r.title&&Date.parse(e.start)===Date.parse(r.start))):[];
  const entries=rows.length?[...p.entries,...rows]:p.entries;
  const planned=rows.length?p.home?groupBusinessTrips(entries,{home:p.home,boundaries:{}},p.today):
    [...p.planned,...[...new Set(rows.map(r=>r.place?.city??"地点待定"))].map(city=>{
      const local=rows.filter(r=>(r.place?.city??"地点待定")===city);
      return {id:"import:"+city,cities:[city],days:[...new Set(local.map(r=>r.start.slice(0,10)))].sort().map(date=>({date,events:local.filter(r=>r.start.slice(0,10)===date)}))};
    })]:p.planned;
  async function hide(){
    if(!window.confirm(view?.updated?"隐藏到下次同步？不会修改你的 Google 数据。":"隐藏本次导入的全部安排？原 Google 日历不受影响。"))return;
    try{
      const r=await fetch("/api/r3/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dismiss:true})});
      if(!r.ok)throw Error();
      set({rows:[]});
    }catch{window.alert("隐藏失败，请重试。")}
  }
  return {waiting:ready&&!view,failed:ready&&view?.failed,refresh:()=>retry(n=>n+1),entries,planned,hide,expired:visible?.expired,date:rows.length||visible?.updated?visible?.date:undefined,updated:visible?.updated,calendar:visible?.calendar,gmail:visible?.gmail};
}
