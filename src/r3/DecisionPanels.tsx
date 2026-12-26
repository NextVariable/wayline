import {useEffect,useRef,useState} from "react";
import {ArrowRight,ChevronRight,ShieldCheck,Undo2} from "lucide-react";
import {gaps,minute,offsetLabel,readPad,readPref,setPref,isSite} from "./decisions";
import {clock,dayOf,type Visit} from "./personalAgenda";
import type {Props} from "./PersonalLive";

export function Readiness({rows,p,day}:{rows:Visit[];p:Props;day:string}){
 const trip=p.planned.find(t=>t.days.some(d=>d.date===day));
 if(!trip)return null;
 const first=trip.days[0],last=trip.days.at(-1)!;
 const missing=gaps(rows,first.date,last.date);
 if(!missing.length)return null;
 return <details className="journey-check">
   <summary>{trip.cities.join(" · ")}　{missing.join("、")}待核实</summary>
   <p>在当前可见的记录中，没找到对应的已确认订单。已订好可以直接补充。</p>
   {missing.includes("住宿")&&<p>选择住宿区域时，比较 {first.events.at(-1)?.place?.name||"首日晚间活动地点"} 与 {trip.days[1]?.events[0]?.place?.name||"次日首站"} 两端的通勤时间。</p>}
   <div className="decision-actions"><button onClick={p.sources}>核对来源</button><button onClick={p.add}>补充安排</button></div>
 </details>
}

export function Explain({day,now,alerts,latest,target,minutes,reserve,previous}:{day:string;now:number;alerts:boolean;latest:number;target:number;minutes:number;reserve:number;previous?:number}){
 const [prep,setPrep]=useState(40), [sleep,setSleep]=useState(8);
 const left=Math.floor((latest-now)/minute);
 const stamp=(n:number)=>offsetLabel(n,day);
 return <>
   {previous!==undefined&&previous!==minutes&&<p role="status">{minutes>previous?"比上次多用":"比上次少用"} {Math.abs(previous-minutes)} 分钟，建议{minutes>previous?"提前":"推迟"}同样的时间出发。</p>}
   {alerts&&left>=0&&left<=5&&<p className="amber" role="status">{left?"距建议出发还剩 "+left+" 分钟":"现在出发"}</p>}
   <details className="journey-check"><summary>为什么是 {stamp(latest)}？</summary>
     <div className="decision-ledger">
       <span>计划开始<b>{stamp(target)}</b></span>
       <span>提前到达<b>− {reserve} 分钟</b></span>
       <span>高德用时<b>− {minutes} 分钟</b></span>
       <span>最晚出发<b>{stamp(latest)}</b></span>
     </div>
     <p>不含额外候车、安检或进站时间。可在交通方式里调整预留。</p>
   </details>
   {day>dayOf(new Date(now).toISOString())&&<details className="journey-check"><summary>前一晚怎么安排？</summary>
     <label>早晨准备<select value={prep} onChange={e=>setPrep(+e.target.value)}>{[20,30,40,50,60,90].map(n=><option key={n} value={n}>{n} 分钟</option>)}</select></label>
     <label>计划睡眠<select value={sleep} onChange={e=>setSleep(+e.target.value)}>{[7,7.5,8,8.5,9].map(n=><option key={n} value={n}>{n} 小时</option>)}</select></label>
     <div className="r-clock"><div><b>{stamp(latest-(prep+60*sleep)*minute)}</b><small>建议入睡</small></div><ArrowRight/><div><b>{stamp(latest-prep*minute)}</b><small>起床</small></div></div>
     <p>按本次查询倒推，仅供参考，不写入日历或发送通知。</p>
   </details>}
 </>
}

export function Choices({v,clashes,onPick,preview}:{v:Visit;clashes:Visit[];onPick:(id:string)=>void;preview:(keep:string)=>void}){
 const [both,set]=useState(false);
 return <div className="journey-check">
   <h3>这几项安排，是否只参加一场？</h3>
   {[v,...clashes].map(item=><button className="decision-row" key={item.id} onClick={()=>both?onPick(item.id):preview(item.id)}>
    <span>{item.title}<small>{clock(item.start)} – {clock(item.end)}</small></span>{both?"查看":"只看这场"}<ChevronRight/></button>)}
   <button className="r-link" onClick={()=>set(!both)}>{both?"重新选择":"都参加，查看冲突"}</button>
   <p>{both?"时间有重叠，请先确认能否提前离场或晚到。":"仅预览，不修改原日历。"}</p>
 </div>
}

export function Preferences({owner}:{owner:string}){
 const [saved,update]=useState(()=>readPad(owner));
 const [before,undo]=useState<number>();
 const [error,err]=useState(false);
 const [on,set]=useState(()=>readPref(owner,"alerts")!=="off");
 function change(n?:number){
   if(!setPref(owner,"reserve",n?String(n):null)){err(true);return}
   undo(n?undefined:saved);update(n);
 }
 return <div className="atlas-paper atlas-record">
   <h3>个人记忆</h3>
   <p>只保留你确认过的偏好，限当前账号和设备。</p>
   <label className="decision-row">提前到达<select value={saved||0} onChange={e=>change(+e.target.value||undefined)}>
    <option value={0}>未记住</option>{[5,10,15,20,30].map(n=><option key={n} value={n}>{n} 分钟</option>)}</select></label>
   {saved&&<button onClick={()=>change()}>删除这条记忆</button>}
   {before&&<button onClick={()=>change(before)}><Undo2/>撤销删除</button>}
   <h3>行程提醒</h3>
   <label className="decision-row">出发临近与时间变化<input type="checkbox" role="switch" checked={on} onChange={()=>{if(setPref(owner,"alerts",on?"off":"on"))set(!on);else err(true)}}/></label>
   <p>仅在查看行程时提示。用餐和作息建议不会推送。</p>
   {error&&<p role="alert">浏览器无法保存偏好。</p>}
 </div>
}

export function ProviderCheck(){
 const [callbacks,show]=useState<string[]>([]);
 const [found,result]=useState<string>();
 useEffect(()=>{
  if(!isSite)return;
  const controller=new AbortController();
  fetch("/api/r3/providers",{signal:controller.signal,cache:"no-store"}).then(r=>r.json()).then(v=>{if(Array.isArray(v.callbacks))show(v.callbacks)}).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 if(!isSite)return null;
 return <details className="journey-check">
  <summary>检查原有配置</summary>
  <p>选择 Mac 上的 .env.local，仅在此设备检查配置项。不会上传文件、保存密钥或启用服务。</p>
  <input aria-label="检查本机配置" type="file" onChange={async e=>{
    const file=e.target.files?.[0];e.target.value="";if(!file)return;
    if(file.size>65536){result("文件过大，请选择配置文件。");return}
    const names=new Set((await file.text()).split(/\r?\n/).map(l=>l.match(/^\s*(?:export\s+)?([A-Z_0-9]+)\s*=\s*["']?([^\s"'#]+)/)?.[1]));
    result(Object.entries({"高德地图":["VITE_AMAP_KEY","VITE_AMAP_SECURITY_CODE"],"路线":[names.has("AMAP_KEY")?"AMAP_KEY":"AMAP_WEB_SERVICE_KEY"],"Google":["GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET"],"DeepSeek":["DEEPSEEK_API_KEY","AI_DAILY_CALL_LIMIT","AI_DAILY_BUDGET_USD","AI_BUDGET_ACKNOWLEDGED"]}).map(([k,keys])=>k+" "+keys.filter(x=>names.has(x)).length+"/"+keys.length).join(" · "));
  }}/>
  {found&&<p role="status">{found}。只核对字段，未验证有效性。</p>}
  {!!callbacks.length&&<><p>Google 需要登记以下两个本站回调地址</p>{callbacks.map(url=><code key={url}>{url}</code>)}</>}
 </details>
}

export function Recap({owner,city,dates,days,items,tripId}:{owner:string;city:string;dates:string;days:number;items:{id:string;title:string}[];tripId:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [picked,set]=useState(()=>items.filter(i=>readPref(owner,"visit:"+i.id)==="yes").map(i=>i.id));
 const [issue,err]=useState(false);
 const [includeDates,include]=useState(false);
 const save=()=>{
  const canvas=document.createElement("canvas");canvas.width=960;canvas.height=1180;
  const c=canvas.getContext("2d");if(!c)return;
  c.fillStyle="#0c1e35";c.fillRect(0,0,960,1180);
  c.fillStyle="#ffffff";c.font="bold 42px system-ui";c.fillText("Wayline",80,115);
  c.font="600 100px system-ui";c.fillText(city,80,380,800);
  c.font="40px system-ui";c.fillText(includeDates?dates:"出行回顾",80,475);
  c.fillStyle="#f9f7ec";c.fillRect(64,640,832,466);
  c.fillStyle="#102037";c.font="bold 116px system-ui";c.fillText(String(days).padStart(2,"0"),120,830);c.fillText(String(picked.length).padStart(2,"0"),530,830);
  c.font="34px system-ui";c.fillText("行程天数",120,912);c.fillText("确认到访",530,912);
  c.font="26px system-ui";c.fillText("WAYLINE     /     TRIP RECORD",120,1040);
  const a=document.createElement("a");a.href=canvas.toDataURL();a.download="Wayline.png";a.click();
 };
 return <section className="recap" data-trip={!!tripId}>
  <h3>确认到访</h3><p>勾选实际到访的安排。本机记录，仅供自己回顾。</p>
  {items.map(i=><label key={i.id} className="decision-row"><input type="checkbox" checked={picked.includes(i.id)} onChange={e=>{
    if(!setPref(owner,"visit:"+i.id,e.target.checked?"yes":null)){err(true);return}
    set(e.target.checked?[...picked,i.id]:picked.filter(n=>n!==i.id))
  }}/>{i.title}</label>)}
  {issue&&<p role="alert">未能保存到访记录</p>}
  <button className="primary" disabled={!picked.length} onClick={()=>dialog.current?.showModal()}>预览分享卡片</button>
  <dialog ref={dialog} aria-label="分享前预览">
    <div className="ticket"><strong>Wayline</strong><h1>{city}</h1><p>{includeDates?dates:"出行回顾"}</p>
    <div><span>{String(days).padStart(2,"0")}<small>行程天数</small></span><span>{String(picked.length).padStart(2,"0")}<small>确认到访</small></span></div></div>
    <p><ShieldCheck/>已隐藏具体地址、订单和活动名称</p>
    <label className="decision-row"><input type="checkbox" checked={includeDates} onChange={e=>include(e.target.checked)}/>显示日期</label>
    <button className="primary" onClick={save}>保存图片</button><button className="r-link" onClick={()=>dialog.current?.close()}>返回</button>
  </dialog>
 </section>
}

export function BreakPlan({from,to,now,day,reserve}:{from:Visit;to:Visit;now:number;day:string;reserve:number}){
 const [out,go]=useState(10),[back,ret]=useState(10),[stay,wait]=useState(30);
 const earliest=Math.max(Date.parse(from.end),now);
 const deadline=Date.parse(to.start)-reserve*minute;
 const gap=Math.floor((deadline-earliest)/minute);
 if(from.allDay||to.allDay||to.review||from.review||gap<10||gap>210)return null;
 const diff=gap-out-back-stay;
 return <details className="journey-check">
   <summary>中间能休息多久？</summary>
   <p>{offsetLabel(earliest,day)} 可离开，{offsetLabel(deadline,day)} 前到下一站。以下用时由你设定。</p>
   {([{label:"去程",v:out,fn:go},{label:"用餐或休息",v:stay,fn:wait},{label:"到下一站",v:back,fn:ret}]).map(({label,v,fn})=>
     <label key={label}>{label}<select value={v} onChange={e=>fn(+e.target.value)}>{[0,5,10,15,20,25,30,45,60,90].map(n=><option key={n} value={n}>{n} 分钟</option>)}</select></label>)}
   <p role="status">{diff<0?"还差 "+(-diff):"还能留出 "+diff} 分钟 · 试算不会新增安排</p>
 </details>
}

export function Resolve({v,p}:{v:Visit;p:Props}){
 const event=p.entries.find(e=>"event:"+e.id===v.id);
 const r=event?.placeResolution;
 const options=r?.candidates?.length?r.candidates:r?.suggestion?[r.suggestion]:[];
 if(!event||!options.length)return <button className="r-link" onClick={p.sources}>{r?.status==="online"?"线上安排 · 无需路线":"地点待确认 · 核对来源"}</button>;
 return <section className="journey-check">
   <h3>你要去哪个地点？</h3><p>只用于这项安排，原日历保持不变。</p>
   {options.map(place=><button key={place.id} className="decision-row" onClick={()=>p.resolve(event.id,place)}><span>{place.name}<small>{place.city} · {place.address}</small></span><ChevronRight/></button>)}
   <button className="r-link" onClick={p.sources}>都不对，重新核对</button>
 </section>
}
