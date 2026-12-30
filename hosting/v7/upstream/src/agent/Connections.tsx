import {useEffect,useRef,useState} from "react";
import {clock,queryLive,type Visit} from "../r3/personalAgenda";
import {isSite,offsetLabel} from "../r3/decisions";

export function Connections({visits,day,early,now}:{visits:Visit[];day:string;early:number;now:number}){
  const [delay,setDelay]=useState(15);
  const [report,setReport]=useState<string[]>([]);
  const [working,busy]=useState(false);
  const current=useRef<AbortController|undefined>(undefined);
  useEffect(()=>()=>current.current?.abort(),[]);
  const rows=visits.filter(v=>!v.allDay&&Date.parse(v.end)>now);
  if(rows.length<2)return null;
  async function check(){
    const c=new AbortController();
    current.current?.abort();current.current=c;busy(true);setReport([]);
    const lines:string[]=[];
    for(let i=1;i<Math.min(5,rows.length);i++){
      const prev=rows[i-1],dest=rows[i],from=prev.exit?prev.arrival:prev.to,to=dest.to;
      const name=clock(dest.start)+" "+dest.title;
      if(!from||!to||dest.review||prev.review){
        lines.push(name+" · 先核对地址或订单，后续时间待定");break;
      }
      const depart=Math.max(now,Date.parse(prev.end)+(i===1?delay*60000:0));
      const limit=Date.parse(dest.start)-early*60000;
      if(depart>=limit){lines.push(name+" · 已没有足够的转场时间，请调整上一项");break;}
      const options=await Promise.allSettled((["driving","transit"] as const).map(async mode=>{
        const result=await queryLive(from,to,mode,depart,c.signal);
        return {mode,eta:depart+Math.ceil(result.routes[0].duration/60)*60000};
      }));
      if(c.signal.aborted)return;
      const valid=options.flatMap(o=>o.status==="fulfilled"?[o.value]:[]).sort((a,b)=>a.eta-b.eta);
      if(!valid.length){lines.push(name+" · 暂无可验证路线");break;}
      const note=valid.map(v=>(v.mode==="transit"?"公交":"驾车")+offsetLabel(v.eta,day)).join(" / ");
      const gap=Math.floor((limit-valid[0].eta)/60000);
      lines.push(name+" · "+note+"，"+(gap>=0?"较快方案余 "+gap+" 分":"距早到目标差 "+(-gap)+" 分")+
        (dest.terminal?"。另核对检票与安检截止":""));
      if(gap<0){lines.push("后续衔接需先重新确认；已订车次保持不变。");break;}
    }
    if(!c.signal.aborted){setReport(lines);busy(false);}
  }
  return <details className="v7-watch"><summary>连续转场 · 比较接驳方案</summary>
    <small>最多核对后续四段，保留已订班次。按计划地点和当前高德结果推演，不含等车、进出站与安检。</small>
    <label>第一场延长<select disabled={working} value={delay} onChange={e=>{setDelay(Number(e.target.value));setReport([])}}>
      {[0,10,15,30,60].map(n=><option key={n} value={n}>{n} 分</option>)}</select></label>
    <button disabled={working} onClick={check}>{working?"正在核对…":"比较驾车与公交地铁"}</button>
    {isSite&&<DayQueue rows={rows} early={early}/>}
    {report.map((line,i)=><p key={i}>{line}</p>)}
  </details>;
}

type Mode="driving"|"transit";
const names={driving:"驾车",transit:"公交地铁",walking:"步行"};
const match=(v:Visit)=>v.id.startsWith("event:owner-import:feed:")?JSON.stringify([v.title,v.start,v.where]):undefined;
function DayQueue({rows,early}:{rows:Visit[];early:number}){
  const [selected,pick]=useState<Record<string,Mode|"">>({});
  const [status,note]=useState("");
  const [saving,setSaving]=useState(false);
  const [preview,show]=useState<{revision:number;legs:Array<{name:string;mode:Mode;travel:number;ready:number;start:number;early:number;buffer:number;access:number;preparation:number;observed:number}>}>();
  const ctrl=useRef<AbortController|undefined>(undefined);
  useEffect(()=>()=>ctrl.current?.abort(),[]);
  const pairs=rows.slice(1,17).map((v,i)=>({v,prev:rows[i],key:rows[i].id+"|"+v.id}));
  const chosen=pairs.filter(x=>selected[x.key]);
  async function run(commit:boolean){
    const c=new AbortController();ctrl.current=c;setSaving(true);note("");
    try{
      if(commit&&preview){
        if(preview.legs.some(l=>Date.now()-l.observed>300000||Date.now()>=l.start-(l.travel+l.buffer+l.early)*60000))throw Error("路线已过期或已到出发时间，请重新核对");
        const res=await fetch("/api/v7/watch",{method:"POST",headers:{"Content-Type":"application/json"},signal:c.signal,
          body:JSON.stringify({action:"batch",revision:preview.revision,legs:preview.legs.map(({name,observed,...l})=>l)})});
        if(!res.ok)throw Error("未保存，请核对已有规则、重复时间和路线");
        window.dispatchEvent(new Event("wayline-watch"));pick({});show(undefined);note("已保存，打开出行提醒可逐段管理");return;
      }
      const response=await fetch("/api/v7/watch",{cache:"no-store",signal:c.signal});
      if(!response.ok)throw Error("请重新读取个人出行规则");
      const snapshot=await response.json();
      const legs=[];
      for(const {prev,v,key} of chosen){
        const from=prev.exit?prev.arrival:prev.to,to=v.to,mode=selected[key];
        if(!from||!to||!mode||v.review||prev.review)throw Error("请先确认起终点");
        const ready=Date.parse(prev.end),start=Date.parse(v.start);
        const result=await queryLive(from,to,mode,Math.max(Date.now(),ready),c.signal);
        const saved=snapshot.prefs[mode+":single"];
        const prefs=saved&&!saved.paused?saved:{early,buffer:0,preparation:15,access:0};
        const travel=Math.ceil(result.routes[0].duration/60)+prefs.access;
        if(ready>=start||start-(travel+prefs.early+prefs.buffer)*60000<=Date.now())throw Error(clock(v.start)+" 这一程时间不足，请单独核对");
        legs.push({name:v.title,start,mode,ready,travel,observed:result.observed,match:match(v),previous:match(prev),
          from:{lat:from.lat,lng:from.lng},to:{lat:to.lat,lng:to.lng},early:prefs.early,preparation:prefs.preparation,access:prefs.access,buffer:prefs.buffer});
      }
      show({revision:snapshot.revision,legs});
    }catch(e){if(!c.signal.aborted){show(undefined);note(e instanceof Error?e.message:"请重新核对")}}
    finally{if(!c.signal.aborted)setSaving(false)}
  }
  return <div className="v7-rule"><b>全天跟踪 · 自选转场</b>
    <small>首程在出行提醒中单独选起点。这里只跟踪勾选的后续路段，使用固定地点与高德首选路线。同步来源会核对变更，独立计划须手动更新。最多保存 16 条。</small>
    {pairs.map(({prev,v,key})=><label key={key}>{clock(prev.start)} → {clock(v.start)} {v.title}
      {!(prev.exit?prev.arrival:prev.to)||!v.to||prev.review||v.review||v.terminal||prev.stay||v.stay?<small>需单独核对</small>:
        <select disabled={saving} value={selected[key]||""} onChange={e=>{pick({...selected,[key]:e.target.value as Mode|""});show(undefined);note("")}}>
          <option value="">不跟踪</option><option value="driving">驾车</option><option value="transit">公交地铁</option>
        </select>}
    </label>)}
    {preview?.legs.map((l,i)=><p key={i}>{l.name} · {names[l.mode]}约 {l.travel} 分，早到 {l.early} 分，缓冲 {l.buffer} 分，准备 {l.preparation} 分。
      {l.ready>l.start-(l.travel+l.early+l.buffer)*60000?"上一场可能来不及结束，请先调整。":""}</p>)}
    {chosen.length>0&&<button disabled={saving} onClick={()=>run(!!preview)}>{saving?"正在核对…":preview?"确认加密保存并跟踪 "+chosen.length+" 段":"预览选中路段"}</button>}
    {status&&<p role="status">{status}</p>}
  </div>
}
