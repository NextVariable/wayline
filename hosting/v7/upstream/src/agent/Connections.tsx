import {useEffect,useRef,useState} from "react";
import {clock,queryLive,type Visit} from "../r3/personalAgenda";
import {offsetLabel} from "../r3/decisions";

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
    {report.map((line,i)=><p key={i}>{line}</p>)}
  </details>;
}
