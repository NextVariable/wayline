import {useEffect,useState} from "react";
import {calendarAlarm,leaveBy} from "../lib/mobilityV7";
import "./watch.css";
type Point={lat:number;lng:number};
export type Input={from:Point;to:Point;start:number;travel:number;mode:"driving"|"transit"|"walking";early:number;match?:string;available:number};
type Pref={early:number;buffer:number;preparation:number;access:number;paused?:boolean;basis?:string;at?:number;count?:number};
type Leg=Pref&{id:string;start:number;repeat:boolean;mode:Input["mode"];linked:boolean;skip?:string;done?:string;departed?:string;changed?:boolean;
  report?:{at:number;msg:string;travel?:number;leave?:number}};
type Snapshot={revision:number;checked?:number;legs:Leg[];prefs:Record<string,Pref>;candidates:Record<string,Pref>;learning:boolean;brief:boolean};
const local=(n:number)=>new Date(n+28800000).toISOString();
const time=(n:number)=>local(n).slice(11,16);
const point=({lat,lng}:Point)=>({lat,lng});
const labels={driving:"驾车",transit:"公交地铁",walking:"步行"};
const desc=(p:Pref)=>"准备 "+p.preparation+" 分 · 早到 "+p.early+" 分 · 缓冲 "+p.buffer+" 分"+(p.access?" · 接驳 "+p.access+" 分":"");
export function Watch({input,now,count,owner}:{owner:string;input?:Input;now:number;count:number}){
  const [snapshot,set]=useState<Snapshot>();
  const [busy,wait]=useState(false);
  const [error,warn]=useState("");
  const [delay,later]=useState(15);
  const [repeat,weekdays]=useState(false);
  const [version,bump]=useState(0);
  const [edit,change]=useState<{key:string;values:Partial<Pref>}>({key:"",values:{}});
  const [localPrep]=useState(()=>{try{const v=Number(localStorage.getItem("wayline.v7.prep."+owner)??15);return [0,5,10,15,20,30,45,60,90].includes(v)?v:15}catch{return 15}});
  useEffect(()=>{
    const c=new AbortController();
    const read=async()=>{
      try{
        const res=await fetch("/api/v7/watch",{cache:"no-store",signal:c.signal});
        if(!res.ok)throw Error();
        const data:Snapshot=await res.json();
        if(!c.signal.aborted)set(prev=>prev&&prev.revision>data.revision?prev:data);
      }catch{if(!c.signal.aborted)warn("暂时无法读取跟踪状态")}
    };
    void read();
    const timer=setInterval(()=>{if(!document.hidden)void read()},60000);
    window.addEventListener("wayline-watch",read);
    return ()=>{clearInterval(timer);c.abort();window.removeEventListener("wayline-watch",read)};
  },[version]);
  const scope=input?.mode+(repeat?":weekday":":single"),pref=snapshot?.prefs[scope];
  const key=scope+input?.start+":"+input?.early;
  const values={preparation:localPrep,buffer:0,access:0,early:input?.early??10,
    ...(!pref?.paused?pref:{}),...(edit.key===key?edit.values:{})};
  const params={early:values.early,preparation:values.preparation,buffer:values.buffer,access:input?.mode==="driving"?values.access:0};
  const plan=input?leaveBy({...input,...params,travel:input.travel+params.access,now,delay}):null;
  const save=async(action:string,extra:Record<string,unknown>={})=>{
    if(!snapshot||busy)return;
    wait(true);warn("");
    try{
      const res=await fetch("/api/v7/watch",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,...extra,revision:snapshot.revision})});
      if(!res.ok)throw Error(res.status===409?"规则已变化或到场时间重复，请核对":"保存失败，请核对时间和地点");
      set(await res.json());change({key:"",values:{}});
    }catch(e){warn(e instanceof Error?e.message:"未保存");bump(v=>v+1)}
    finally{wait(false)}
  };
  const legs=snapshot?.legs??[],today=local(now).slice(0,10);
  const select=(name:string,n:number,fn:(x:number)=>void)=><label>{name}<select value={n} onChange={e=>fn(+e.target.value)}>
    {[0,5,10,15,20,30,45,60,90].map(m=><option key={m} value={m}>{m} 分</option>)}</select></label>;
  const field=(name:string,k:keyof typeof params)=>select(name,params[k],n=>change({key,values:{...(edit.key===key?edit.values:{}),[k]:n}}));
  const alarm=plan&&typeof crypto.randomUUID==="function"?calendarAlarm(plan.leave,plan.prepare,now):"";
  const button=(name:string,action:string,data:Record<string,unknown>={})=><button disabled={busy||!snapshot} onClick={()=>save(action,data)}>{name}</button>;
  return <details className="v7-watch">
    <summary>出行提醒<span>{legs.length?legs.length+" 条规则":count?count+" 项待出发":"暂无待出发的行程"}</span></summary>
    {snapshot?.checked&&<small>上次检查 {local(snapshot.checked).slice(5,10)} {time(snapshot.checked)} · 北京时间</small>}
    {error&&<p role="status">{error} <button onClick={()=>{warn("");bump(v=>v+1)}}>刷新</button></p>}
    {legs.length>1&&<>{button("全部暂停","pauseAll")}{button("恢复有效规则","resumeAll")}</>}
    {legs.map(w=>{
      const id={id:w.id},r=w.report,done=w.done===today,moving=w.departed===today,skip=w.skip===today;
      return <div key={w.id} className="v7-rule">
        <b>{w.repeat?"工作日":local(w.start).slice(5,10)} {time(w.start)} 到场 · {labels[w.mode]}</b>
        <small>{w.changed?"日程变动，请删除后重设":w.paused?"已暂停":done?"已到达":moving?"已出发":skip?"今日跳过":"跟踪中"} · {w.linked?"核对同步安排":"固定计划"} · {desc(w)}</small>
        {r&&<p>{time(r.at)} 复核 · {r.msg||"暂无变化"} {r.leave&&r.leave>now&&"预计 "+time(r.leave)+" 出发"}</p>}
        {!w.changed&&<>{button(w.paused?"恢复":"暂停",w.paused?"resume":"pause",id)}
          {!w.paused&&!skip&&(w.repeat||local(w.start).startsWith(today))&&<>
            {!moving&&!done&&button("已出发","depart",id)}
            {!done&&button("已到达","arrive",id)}
            {(moving||done)&&button("撤销标记","undo",id)}
            {w.repeat&&button("跳过今天","skip",id)}
          </>}</>}
        {button("删除本程","stop",id)}
      </div>
    })}
    {plan&&input?<div className="v7-rule">
      <b>本程提醒 · {labels[input.mode]}</b>
      <label>工作日重复 30 天<input type="checkbox" checked={repeat} onChange={e=>weekdays(e.target.checked)}/></label>
      <small>{pref&&!pref.paused?"已套用个人规则，可临时调整":"使用本次设置"} · 仅用于提醒，地图保留原试算</small>
      {field("准备","preparation")}{field("提前到达","early")}{field("额外缓冲","buffer")}
      {input.mode==="driving"&&field("接驳","access")}
      <p>准备 {time(plan.prepare)}　出发 {time(plan.leave)}　到达 {time(plan.arrival)}</p>
      {select("假设晚走",delay,later)}
      <p>晚走 {delay} 分钟预计 {time(plan.scenario)} 到，{plan.scenarioSlack<0?"比早到目标晚 "+(-plan.scenarioSlack):"还余 "+plan.scenarioSlack} 分钟。</p>
      <small>加密保存固定起终点、时间和方式。高德首选路线定时复查，非实时定位。{input.match?"核对首日同步安排。":"独立计划，变更后请手动停止。"}工作日不自动排除节假日。提醒可能延迟，赶车请另设闹铃。</small>
      <button disabled={!snapshot||busy||plan.leave<=now||legs.some(w=>w.start===input.start)} onClick={()=>save("start",{...params,start:input.start,mode:input.mode,match:input.match,from:point(input.from),to:point(input.to),travel:input.travel+params.access,repeat})}>确认跟踪这条路线</button>
      {button((pref?"更新":"记住")+(repeat?"工作日":"单程")+labels[input.mode]+"偏好","remember",{...params,mode:input.mode,repeat})}
      {alarm&&<a download="Wayline.ics" href={"data:text/calendar;charset=utf-8,"+encodeURIComponent(alarm)}>导出一次性闹铃</a>}
    </div>:<p>选择未来行程，查询可用的首选路线后添加跟踪。</p>}
    {snapshot&&<details><summary>个人偏好与晨报</summary>
      <label>有安排时发送晨报<input type="checkbox" disabled={busy} checked={snapshot.brief} onChange={e=>save("brief",{enabled:e.target.checked})}/></label>
      <label>从确认跟踪中发现规律<input type="checkbox" disabled={busy} checked={snapshot.learning} onChange={e=>save("learning",{enabled:e.target.checked})}/></label>
      <small>开启后，只统计相同方式和范围下的时间设置，30 天未更新即失效。不同日期累计三次后提议，确认后才长期使用。关闭清除候选。账号偏好只应用于新提醒，不改已确认行程。</small>
      {Object.entries({...snapshot.prefs,...snapshot.candidates}).map(([k,x])=>{
        const [mode,kind]=k.split(":"),args={mode,repeat:kind==="weekday"};
        return <div key={k} className="v7-rule">
          <b>{labels[mode as Input["mode"]]} · {args.repeat?"工作日":"单程"}{x.paused?" · 已暂停":""}</b>
          <p>{desc(x)}</p><small>{x.basis||x.count+" 天使用相同设置，是否记住？"} {x.at&&local(x.at).slice(0,10)}</small>
          {x.count?<>{button("确认记住","confirm",args)}{button("忽略并清除","reject",args)}</>:<>
            {button(x.paused?"启用":"暂停使用",x.paused?"enable":"suspend",args)}{button("删除偏好","forget",args)}
          </>}
        </div>
      })}
    </details>}
  </details>
}
