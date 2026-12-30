import { useEffect, useRef, useState } from "react";
import type { TodaySegment } from "./TodayPanel";
import type { Place } from "../types/place";
import { haversineKm, modeName, outsideMainlandStop, type TodayStop, type TravelMode, type TodayLegPair } from "../lib/todayMap";
import { cityKey } from "../lib/citySelection";
import { samePlace } from "../lib/placeIdentity";
import { assessLeg, legClock } from "../lib/smartRoutes";
import { fetchRoute, type LegResult } from "../lib/useTodayLegs";
import { calendarAlarm, leaveBy, signal, readTimeDefaults } from "../lib/mobilityV7";
import "./mobilityBrief.css";

type Props={stops:TodayStop[]; segments:TodaySegment[]; saved:Place[]; now:number; current:boolean; owner:string; demo:boolean};
const dayOf=(n:number)=>Math.floor((n+8*3600000)/86400000);
const time=(n:number)=>legClock(new Date(n).toISOString());
const modes:TravelMode[]=["transit","walking","driving","selfDrive"];

export function MobilityBrief(props:Props) {
  const upcoming=props.stops.filter(s=>!s.event.allDay&&!s.event.google?.deletedAt&&Date.parse(s.event.start)>props.now);
  const stop=upcoming[0];
  if (!stop||outsideMainlandStop(stop.event)) return null;
  const seg=props.segments.find(s=>s.pair.to.event.id===stop.event.id);
  if (props.demo&&!seg) return null;
  const key=JSON.stringify([props.owner,props.demo,stop.event.id,stop.event.start,stop.place.id,stop.place.lat,stop.place.lng,
    seg?.pair.id,seg?.pair.from.place.id,seg?.pair.from.place.lat,seg?.pair.from.place.lng,seg?.pair.from.event.end,seg?.pair.departure,seg?.mode]);
  return <Brief key={key} {...props} stop={stop} segment={seg} count={upcoming.length}/>;
}

function Brief({stop,segment:s,saved,now,current,demo,count,owner,segments}:Props&{stop:TodayStop;segment?:TodaySegment;count:number}) {
  const [originId,originChange]=useState("");
  const [mode,changeMode]=useState<TravelMode>("transit");
  const [route,setRoute]=useState<{key:string;result:LegResult|null}>();
  const [retry,refresh]=useState(0);
  const [access,setAccess]=useState<number>();
  const prefKey="wayline.v7.time."+owner;
  const [defaults]=useState(()=>{
    try{return readTimeDefaults(demo?null:localStorage.getItem(prefKey))}catch{return readTimeDefaults(null)}
  });
  const [memory,reportMemory]=useState("");
  const [prep,setPrep]=useState(defaults.prep);
  const [early,setEarly]=useState(defaults.early);
  function remember(clear:boolean){
    try{
      if(clear){localStorage.removeItem(prefKey);pause();setPrep(0);setEarly(0);}
      else localStorage.setItem(prefKey,JSON.stringify({prep,early}));
      reportMemory(clear?"已清除偏好":"已保存到此账号的本机偏好");
    }catch{reportMemory("浏览器无法更新偏好")}
  }
  const [delay,setDelay]=useState(15);
  const [buffer,setBuffer]=useState<number>();
  const [state,setState]=useState<"idle"|"watch"|"away"|"done">("idle");
  const [baseline,setBaseline]=useState(0);
  const [notice,setNotice]=useState("");
  const seen=useRef(new Set<string>());
  const start=Date.parse(stop.event.start);
  const day=dayOf;
  const clock=(n:number)=>(day(n)<day(start)?"前日 ":day(n)>day(start)?"次日 ":"")+time(n);
  const origin=saved.find(p=>p.id===originId);
  const manual=!!origin&&!s;
  const available=s?Date.parse(s.pair.departure??s.pair.from.event.end):now;
  const pair:TodayLegPair|undefined=s?.pair??(origin?{
    id:"first",from:{place:origin,event:{...stop.event,start:new Date(now).toISOString(),end:new Date(now).toISOString(),place:origin}},
    to:stop,sameSpot:samePlace(origin,stop.place),crossCity:cityKey(origin.city)!==cityKey(stop.place.city),
    directKm:haversineKm(origin,stop.place),gapMinutes:Math.floor((start-now)/60000),defaultMode:mode
  }:undefined);
  const stale=[stop.event,s?.pair.from.event].some(e=>e&&(e.google?.stale||e.google?.deletedAt||
    (e.google&&!current)||e.sourceChange?.length||["ask","ambiguous"].includes(e.placeResolution?.status??"")));
  const enabled=manual&&!stale&&!pair?.sameSpot&&!demo&&state!=="away"&&state!=="done";
  const request=JSON.stringify([origin?.id,origin?.lat,origin?.lng,mode,retry,enabled]);
  const fromRef=useRef({origin,to:stop.place});
  fromRef.current={origin,to:stop.place};
  useEffect(()=>{
    const {origin:from,to}=fromRef.current;
    if (!enabled||!from) return;
    const controller=new AbortController();
    void fetchRoute([from,to],mode,new Date().toISOString(),{signal:controller.signal}).then(result=>{
      if (!controller.signal.aborted) setRoute({key:request,result});
    });
    return ()=>controller.abort();
  },[enabled,mode,request]);
  useEffect(()=>{
    if (!enabled||state!=="watch") return;
    const update=()=>{if (!document.hidden&&navigator.onLine!==false) refresh(v=>v+1);};
    const id=window.setInterval(update,240000);
    window.addEventListener("online",update);
    document.addEventListener("visibilitychange",update);
    return ()=>{window.clearInterval(id);window.removeEventListener("online",update);document.removeEventListener("visibilitychange",update);};
  },[enabled,state]);
  const evidence=s?s.result:route?.key===request?route.result??undefined:undefined;
  // The manual origin is queried for departure now. Keep that instant fixed
  // across clock ticks so a fresh lookup does not become a future estimate.
  const assessedPair=manual&&pair&&evidence?.observedAt?
    {...pair,departure:new Date(evidence.observedAt).toISOString()}:pair;
  const assessment=assessedPair?assessLeg({pair:assessedPair,route:evidence,mode:s?.mode??mode,now,
    bufferOverride:buffer??s?.bufferOverride,accessOverride:s?.accessOverride??access}):undefined;
  const plan=assessment?.latestDeparture&&assessment.doorToDoorMinutes!==null&&!stale?
    leaveBy({start,now,available,travel:assessment.doorToDoorMinutes,early,preparation:prep,buffer:assessment.bufferMinutes,delay}):null;
  const canWatch=dayOf(start)===dayOf(now)&&!!plan&&!demo&&evidence?.source==="amap"&&!assessment?.reference&&!pair?.sameSpot;
  const [visible,setVisible]=useState(()=>typeof document==="undefined"||!document.hidden);
  useEffect(()=>{
    const sync=()=>setVisible(!document.hidden);
    document.addEventListener("visibilitychange",sync);
    return ()=>document.removeEventListener("visibilitychange",sync);
  },[]);
  const message=visible&&state==="watch"&&canWatch?signal(plan,baseline,now):"";
  const leave=plan?.leave;
  useEffect(()=>{
    if (!message||!leave||document.hidden||navigator.onLine===false||seen.current.has(message)||typeof Notification==="undefined"||Notification.permission!=="granted") return;
    try {
      const n=new Notification("Wayline · 下一程",{body:message,tag:"wayline-next"});
      seen.current.add(message);
      n.onclick=()=>{window.focus();n.close();};
      return ()=>n.close();
    } catch {setNotice("此浏览器仅支持页面内提示");}
  },[message,leave]);
  function pause(){setState("idle");seen.current.clear();setNotice("");}
  function watch(){
    if (!plan||!canWatch) return;
    setBaseline(plan.leave);setState("watch");
    if (typeof Notification==="undefined") {setNotice("仅页面内提示");return;}
    if (Notification.permission==="default") void Notification.requestPermission().then(value=>{
      if(value!=="granted") setNotice("通知未授权，仅页面内提示");
    }).catch(()=>setNotice("仅页面内提示"));
    if(Notification.permission==="denied") setNotice("通知未授权，仅页面内提示");
  }
  function download(){
    if (!plan) return;
    const data=calendarAlarm(plan.leave,plan.prepare,Date.now());
    if(!data) return;
    const url=URL.createObjectURL(new Blob([data],{type:"text/calendar;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download="Wayline.ics";link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const field=(label:string,value:number,change:(n:number)=>void)=><label>{label}
    <select value={value} onChange={e=>{if(change!==setDelay) pause();change(Number(e.target.value));}}>
      {[...new Set([0,5,10,15,20,30,45,60,90,120,value])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n} 分</option>)}
    </select></label>;
  const status=state==="done"?"已到达":state==="away"?"已出发":"";
  return <section className="wl-brief" aria-label="下一程出发建议">
    <header><strong>{day(start)>day(now)?"未来安排 · ":"下一程 · "}{clock(start)} · {stop.place.name}</strong><small>{count} 个待到地点</small></header>
    {segments.some(x=>Date.parse(x.pair.to.event.start)>now)&&<details><summary>全天转场与缺口</summary>
      {segments.filter(x=>Date.parse(x.pair.to.event.start)>now).map(({pair,plan,mode})=>
        <p key={pair.id}>{pair.from.place.name} → {pair.to.place.name} · {modeName(mode)} · {
          pair.to.event.google&&!current||pair.from.event.google&&!current?"日历待核对":
          !plan.latestDeparture?plan.advice:
          (plan.reference?"参考 ":"")+legClock(plan.latestDeparture)+" 前出发 · "+plan.doorToDoorMinutes+" 分钟"+((plan.remainingMinutes??0)<0?" · 余量不足":"")
        }</p>)}
    </details>}
    {status?<div>{status} · 已停止出发提醒 <button onClick={pause}>撤销</button></div>:<>
    {!s&&!demo&&<label>从哪里出发
      <select value={originId} onChange={e=>{pause();originChange(e.target.value);setAccess(undefined);setBuffer(undefined);}}>
        <option value="">{saved.length?"选择收藏地点":"请先收藏起点"}</option>
        {saved.filter(p=>!samePlace(p,stop.place)&&!outsideMainlandStop({...stop.event,place:p})).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>}
    {manual&&<label>方式<select value={mode} onChange={e=>{pause();changeMode(e.target.value as TravelMode);setAccess(undefined);}}>
      {modes.map(m=><option key={m} value={m}>{modeName(m)}</option>)}</select></label>}
    {stale?<p>日程需要重新核对，暂停出发建议。</p>:pair?.sameSpot?<p>同一地点，无需转场。</p>:plan&&assessment?<>
      <p>{pair?.from.place.name} · {modeName(assessment.mode)}约 {assessment.doorToDoorMinutes} 分钟
        {assessment.reference||demo?" · 仅供参考":""}{assessment.accessEstimated?" · 接驳为估算":""}</p>
      <div className="wl-times">{[["准备",plan.prepare],["建议出发",plan.leave],["预计到达",plan.arrival]].map(([label,time])=>
        <div key={label}>{label}<b>{clock(Number(time))}</b></div>)}</div>
      <p role="status">{message||(plan.late?"按计划起点估算，可能晚到 "+plan.late+" 分钟":plan.slack<0?"早到目标可能无法满足":plan.leave<now?"建议出发时刻已过，请核对当前位置":plan.phase==="buffer"?"上一场将占用预留时间":"不含缓冲的出发边界 "+clock(plan.edge))}</p>
      <details><summary>调整时间与推演</summary>
        {field("准备",prep,setPrep)}{field("提前到场",early,setEarly)}{field("本次预留",assessment.bufferMinutes,setBuffer)}
        {!demo&&<div className="wl-actions"><button onClick={()=>remember(false)}>记住准备与早到时间</button><button onClick={()=>remember(true)}>清除偏好</button><small>{memory}</small></div>}
        {field("再晚出发",delay,setDelay)}
        <p>按当前耗时推演，约 {clock(plan.scenario)} 到达，{plan.scenarioSlack>=0?"距目标还剩 "+plan.scenarioSlack+" 分钟":"比目标晚 "+(-plan.scenarioSlack)+" 分钟"}。不修改日程或选择。</p>
        <small>依据计划起点，未使用实时位置。{evidence?.observedAt?"路线采集于 "+clock(evidence.observedAt):""}。推演不含班次变化。</small>
      </details>
    </>:<p>{!pair?"确认起点后计算门到门时间":enabled&&route?.key!==request?"正在查询路线…":assessment?.advice}</p>}
    {assessment?.accessEstimated&&!stale&&<button onClick={()=>setAccess(assessment.accessMinutes)}>确认接驳 {assessment.accessMinutes} 分钟</button>}
    {assessment?.bufferPending&&!stale&&<button onClick={()=>setBuffer(assessment.bufferMinutes)}>确认本段预留 {assessment.bufferMinutes} 分钟</button>}
    <div className="wl-actions">
      {enabled&&<button onClick={()=>refresh(n=>n+1)}>刷新路线</button>}
      {state==="watch"?<button onClick={pause}>暂停跟踪</button>:canWatch&&<button onClick={watch}>跟踪本程</button>}
      {plan&&<button onClick={()=>setState("away")}>已出发</button>}
      {plan&&<button onClick={()=>setState("done")}>已到达</button>}
    </div>
    {state==="watch"&&<small>{canWatch?"仅在本页可见时跟踪，切换日期或离开将停止。":"等待有效路线，提醒已暂停。"} {notice}</small>}
    {canWatch&&plan&&plan.leave>now&&<details><summary>关页后提醒</summary><small>导入系统日历后由日历提醒。仅此一次，改期或取消需自行删除旧提醒。</small><button onClick={download}>导出日历提醒</button></details>}
    </>}
    {state==="away"&&<button onClick={()=>setState("done")}>已到达</button>}
  </section>;
}
