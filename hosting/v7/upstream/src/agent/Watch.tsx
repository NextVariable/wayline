import {useEffect,useState} from "react";
import {calendarAlarm,leaveBy} from "../lib/mobilityV7";
import "./watch.css";
type Point={lat:number;lng:number};
export type Input={from:Point;to:Point;start:number;travel:number;mode:"driving"|"transit"|"walking";early:number;match?:string;available:number};
interface Snapshot {
  revision:number; checked?:number; skip?:string;
  active?:{start:number;repeat:boolean;mode:string};
  report?:{at:number;msg:string;travel?:number;leave?:number};
}
const local=(n:number)=>new Date(n+28800000).toISOString();
const time=(n:number)=>local(n).slice(11,16);
const point=({lat,lng}:Point)=>({lat,lng});
export function Watch({input,now,count,owner}:{owner:string;input?:Input;now:number;count:number}){
  const [snapshot,set]=useState<Snapshot>();
  const [busy,wait]=useState(false);
  const [error,warn]=useState("");
  const [prep,adjust]=useState(()=>{
    try{const saved=Number(localStorage.getItem("wayline.v7.prep."+owner)??15);return [0,5,10,15,20,30,45,60,90].includes(saved)?saved:15}catch{return 15}
  });
  const [buffer,pad]=useState(0);
  const [delay,later]=useState(15);
  const [pickup,extra]=useState(0);
  const [repeat,weekdays]=useState(false);
  const [version,bump]=useState(0);
  useEffect(()=>{
    const c=new AbortController();
    const read=async()=>{
      try{
        const res=await fetch("/api/v7/watch",{cache:"no-store",signal:c.signal});
        if(!res.ok)throw Error();
        const data:Snapshot=await res.json();
        if(!c.signal.aborted)set(prev=>prev&&prev.revision>data.revision?prev:data);
      }catch{if(!c.signal.aborted)warn("暂时无法读取跟踪状态");}
    };
    void read();
    const timer=setInterval(()=>{if(!document.hidden)void read()},60000);
    return ()=>{clearInterval(timer);c.abort()};
  },[version]);
  const access=input?.mode==="driving"?pickup:0;
  const plan=input?leaveBy({...input,travel:input.travel+access,now,buffer,preparation:prep,delay}):null;
  const save=async(action:string)=>{
    if(!snapshot||busy)return;
    wait(true);warn("");
    const params=action==="start"&&input?{...input,from:point(input.from),to:point(input.to),access,
      travel:input.travel+access,preparation:prep,buffer,repeat}:{};
    try{
      const res=await fetch("/api/v7/watch",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,...params,revision:snapshot.revision})});
      if(!res.ok)throw Error();
      set(await res.json());
    }catch{warn("未保存，请刷新检查后重试");bump(v=>v+1);}
    finally{wait(false)}
  };
  const active=snapshot?.active, report=snapshot?.report;
  const select=(name:string,n:number,fn:(x:number)=>void)=><label>{name}<select value={n} onChange={e=>fn(+e.target.value)}>
    {[0,5,10,15,20,30,45,60,90].map(m=><option key={m} value={m}>{m} 分</option>)}</select></label>;
  const alarm=plan&&typeof crypto!=="undefined"&&typeof crypto.randomUUID==="function"?calendarAlarm(plan.leave,plan.prepare,now):"";
  return <details className={active?"v7-watch tracking":"v7-watch"}>
    <summary>出行提醒<span>{active?"正在跟踪":count?count+" 项待出发":"暂无待出发的行程"}</span></summary>
    {snapshot?.checked&&<small>上次检查 {local(snapshot.checked).slice(5,10)} {time(snapshot.checked)} · 北京时间</small>}
    {error&&<p role="status">{error} <button onClick={()=>{warn("");bump(v=>v+1)}}>重试</button></p>}
    {active&&<div>
      <p>{active.repeat?"工作日 · 30 天内":local(active.start).slice(5,10)} {time(active.start)} 到场 · {active.mode==="driving"?"驾车":active.mode==="walking"?"步行":"公交地铁"}</p>
      {report&&<p>上次复核 {time(report.at)} · {report.msg||"暂无变化"} {report.leave&&"建议 "+time(report.leave)+" 出发"}</p>}
      {active.repeat&&<button disabled={busy||snapshot?.skip===local(now).slice(0,10)} onClick={()=>save("skip")}>{snapshot?.skip===local(now).slice(0,10)?"今日已跳过":"跳过今天"}</button>}
      <button disabled={busy} onClick={()=>save("stop")}>结束并删除跟踪</button>
    </div>}
    {plan&&input?<><p>准备 {time(plan.prepare)}　出发 {time(plan.leave)}　到达 {time(plan.arrival)}</p>
      {select("准备",prep,adjust)}
      <button onClick={()=>{try{localStorage.setItem("wayline.v7.prep."+owner,String(prep));warn("已记住准备时间，仅此设备")}catch{warn("仅本次使用")}}}>记住准备时间</button>
      <button onClick={()=>{try{localStorage.removeItem("wayline.v7.prep."+owner);adjust(15);warn("已删除准备时间偏好")}catch{warn("无法删除，请检查浏览器存储")}}}>忘记偏好</button>{select("额外缓冲",buffer,pad)}
      {input.mode==="driving"&&select("接驳",pickup,extra)}
      {select("假设晚走",delay,later)}
      <p>按当前耗时，晚走 {delay} 分钟预计 {time(plan.scenario)} 到，{plan.scenarioSlack<0?"比早到目标晚 "+(-plan.scenarioSlack):"还余 "+plan.scenarioSlack} 分钟。</p>
      {alarm&&<a download="Wayline.ics" href={"data:text/calendar;charset=utf-8,"+encodeURIComponent(alarm)}>导出一次性日历闹铃</a>}
      <small>导入后按系统日历提醒，改期需手动删除旧闹铃。</small>
      {!active&&<>
        <label>同一起终点与到场时间，每周一至五重复 30 天<input type="checkbox" checked={repeat} onChange={e=>weekdays(e.target.checked)}/></label>
        <small>开启后加密保存本程起终点坐标与时间，按固定起点复查高德首选路线。{input.match?"首日核对同步日程。":"独立计划，改期请手动结束。"}重复规则不自动跳过节假日。北京时间 06–23 点每整点检查，通过 ChatGPT 提醒，可能延迟，赶车请另设闹铃。</small>
        <button disabled={!snapshot||busy||plan.leave<=now} onClick={()=>save("start")}>{busy?"正在保存…":"确认跟踪这条路线"}</button>
      </>}
    </>:<p>选择还未开始的线下行程，查好路线后即可设置提醒。</p>}
  </details>;
}
