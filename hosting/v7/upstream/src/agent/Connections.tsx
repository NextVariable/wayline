import {wgsToGcj} from "../lib/trackCoordinates";
import {parseDayIntent,parseVisitIntent} from "../lib/mobilityV7";
import {useEffect,useRef,useState} from "react";
import {clock,queryLive,type Visit} from "../r3/personalAgenda";
import {isSite,offsetLabel} from "../r3/decisions";

export type VisitGoal={kind:"moment"|"duration";opening:number;end:number;target:number};
const hhmm=(n:number)=>new Date(n+28800000).toISOString().slice(11,16);
function IntentInput({opening,end,disabled,change}:Pick<Parameters<typeof GoalPicker>[0],"opening"|"end"|"change"|"disabled">){
  const [sentence,setSentence]=useState("");
  const parsed=parseVisitIntent(sentence,opening,end);
  return <>
    <label>这次想怎么参加？<input disabled={disabled} autoComplete="off" maxLength={48} value={sentence} placeholder="比如，至少待四十分钟" onChange={e=>setSentence(e.target.value)}/></label>
    {sentence.trim()&&(parsed?<button type="button" disabled={disabled} onClick={()=>{change(parsed);setSentence("")}}>
      {parsed.kind==="duration"?"留够 "+(end-parsed.target)/60000+" 分钟 · ":""}按 {hhmm(parsed.target)} 到场试算
    </button>:<small>尚未应用。请写一个场内时间（24 小时制）或参与时长，也可以直接在下方选择。</small>)}
  </>
}

export function GoalPicker({opening,end,goal,change,disabled}:{opening:number;end:number;goal?:VisitGoal;change:(g?:VisitGoal)=>void;disabled:boolean}){
  const total=Math.floor((end-opening)/60000);
  if(!Number.isFinite(total)||total<6||total>1440||Math.floor((opening+28800000)/86400000)!==Math.floor((end-1+28800000)/86400000))return null;
  const slots=Array.from({length:Math.floor((total-1)/5)},(_,i)=>(i+1)*5);
  const at=(kind:VisitGoal["kind"],n:number)=>kind==="duration"?end-n*60000:opening+n*60000;
  if(goal){
    const n=goal.kind==="duration"?(end-goal.target)/60000:(goal.target-opening)/60000;
    if(!slots.includes(n)){slots.push(n);slots.sort((a,b)=>a-b)}
  }
  return <>
    <IntentInput key={opening+"-"+end+"-"+goal?.target} opening={opening} end={end} change={change} disabled={disabled}/>
    <label>这场怎么安排<select disabled={disabled} value={goal?.kind||""} onChange={e=>{
      const kind=e.target.value;
      if(kind==="moment"||kind==="duration")change({kind,opening,end,target:at(kind,slots[Math.floor((slots.length-1)/2)])});
      else change();
    }}><option value="">开场前到</option><option value="moment">赶关键环节</option><option value="duration">留够参与时间</option></select></label>
    {goal&&<><label>{goal.kind==="duration"?"至少参加":"关键环节开始"}<select disabled={disabled} value={goal.target} onChange={e=>change({...goal,target:Number(e.target.value)})}>
      {slots.map(n=><option key={n} value={at(goal.kind,n)}>{goal.kind==="duration"?n+" 分钟":hhmm(at(goal.kind,n))}</option>)}
    </select></label>
    <small>原定 {hhmm(opening)}–{hhmm(end)}，按 {hhmm(goal.target)} 到场倒推，比赶开场可晚走 {Math.floor((goal.target-opening)/60000)} 分钟（相同路况），另留早到和缓冲。仅这次生效，不改日历。</small></>}
  </>
}

export function Connections({visits,day,early,now}:{visits:Visit[];day:string;early:number;now:number}){
  const rows=visits.filter(v=>!v.allDay&&Date.parse(v.end)>now).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  if(!rows.length||!isSite||(rows.length===1&&(!rows[0].to||rows[0].review||rows[0].terminal||rows[0].exit||rows[0].stay||Date.parse(rows[0].start)<=now)))return null;
  return <details className="v7-watch"><summary>安排整趟行程<span>{rows.length} 项日程</span></summary>
    <DayQueue key={JSON.stringify([day,early,rows,Date.parse(rows[0].start)>now])} rows={rows} early={early} day={day} now={now}/>
  </details>;
}

type Mode="driving"|"transit";
const names={driving:"驾车",transit:"公交地铁",walking:"步行"};
const match=(v:Visit)=>v.id.startsWith("event:owner-import:feed:")?JSON.stringify([v.title,v.start,v.where]):undefined;
type Choice={mode:Mode;travel:number;early:number;buffer:number;access:number;preparation:number;observed:number};
function chooseRoute(options:Choice[],available:number,start:number,preferTransit:boolean){
  const fits=(o:Choice)=>available+(o.travel+o.early+o.buffer)*60000<=start;
  const rank=(o:Choice)=>fits(o)?0:available+o.travel*60000<=start?1:2;
  return [...options].sort((a,b)=>rank(a)-rank(b)||
    (preferTransit&&fits(a)&&fits(b)?Number(a.mode==="driving")-Number(b.mode==="driving"):0)||a.travel-b.travel)[0];
}
function DayQueue({rows,early,day,now}:{rows:Visit[];early:number;day:string;now:number}){
  const [includeFirst,setFirst]=useState(false);
  const first=rows[0];
  const canStart=Date.parse(first.start)>now&&!!first.to&&!first.review&&!first.stay&&!first.terminal&&!first.exit;
  const startHere=includeFirst&&canStart;
  const departure:Visit={id:"origin",title:"本次定位",where:"",source:"",start:first.start,end:first.start};
  const initial={prev:departure,v:first,key:"origin|"+first.id};
  const [important,prioritize]=useState<Record<string,boolean>>({});
  const [request,write]=useState("");
  const [goals,setGoals]=useState<Record<string,VisitGoal|undefined>>({});
  const [prefer,preferPublic]=useState(true);
  const [protect,setProtect]=useState<Record<string,number>>({});
  const [delay,setDelay]=useState(0);
  const [lateAt,setLateAt]=useState(()=>Math.max(0,rows.slice(0,16).findIndex(v=>!v.terminal&&!v.stay)));
  const [focus,highlight]=useState("");
  const [lines,display]=useState<string[]>([]);
  const stamp=(n:number)=>offsetLabel(n,day);

  const [selected,pick]=useState<Record<string,Mode|"">>({});
  const [status,note]=useState("");
  const [saving,setSaving]=useState(false);
  const [preview,show]=useState<{revision:number;locatedAt:number;legs:Array<{important?:boolean;goal?:VisitGoal;name:string;minimum:number;mode:Mode;travel:number;ready:number;start:number;early:number;buffer:number;access:number;preparation:number;observed:number}>}>();
  const ctrl=useRef<AbortController|undefined>(undefined);
  useEffect(()=>()=>ctrl.current?.abort(),[]);
  const pairs=rows.slice(1,17).map((v,i)=>({v,prev:rows[i],key:rows[i].id+"|"+v.id}));
  const routePairs=startHere?[initial,...pairs.slice(0,15)]:pairs;
  const inboundKey=(i:number)=>i===0?initial.key:pairs[i-1].key;
  const chosen=routePairs.filter(x=>selected[x.key]);
  const eligible=(prev:Visit,v:Visit)=>!!((prev===departure|| (prev.exit?prev.arrival:prev.to))&&v.to&&!v.review&&!prev.review&&!v.terminal&&!prev.stay&&!v.stay);
  function reset(){show(undefined);note("");display([]);highlight("")}
  const pending=!!request.trim();
  const intent=pending?parseDayIntent(request,rows.slice(0,18).map((v,i)=>({
    title:v.title,opening:Date.parse(v.start),end:Date.parse(v.end),
    canArrive:!!(i<routePairs.length+Number(!startHere)&&match(v)&&!v.exit&&(i?eligible(rows[i-1],v):startHere)),
    canCarry:!!(i<16-Number(startHere)&&pairs[i]&&eligible(v,pairs[i].v))
  }))):undefined;
  const valid=intent&&!("error" in intent)?intent:undefined;
  function applyRequest(){
    if(!valid)return;
    const nextGoals:typeof goals={},nextProtect:typeof protect={};
    for(const {index,goal,minimum} of valid.constraints){
      nextGoals[inboundKey(index)]=goal;
      if(minimum&&pairs[index])nextProtect[pairs[index].key]=minimum;
    }
    const priority=Object.fromEntries(valid.important.map(i=>[inboundKey(i),true]));
    prioritize(priority);
    const byTransit=valid.prefer??prefer;
    setGoals(nextGoals);setProtect(nextProtect);preferPublic(byTransit);
    write("");pick({});setDelay(0);
    void propose(nextGoals,nextProtect,byTransit,0,priority);
  }
  async function propose(goalsOverride=goals,stayOverride=protect,transitFirst=prefer,extra=delay,priority=important,manual=false){
    reset();setSaving(true);
    const c=new AbortController();ctrl.current=c;
    const plan:Record<string,Mode|"">={},summary:string[]=[];
    try{
      const response=await fetch("/api/v7/watch",{signal:c.signal,cache:"no-store"});
      if(!response.ok)throw Error("无法读取出行偏好，请稍后重试");
      const snapshot=await response.json();
      const draft=[];
      if(manual&&routePairs.some(({key})=>priority[key]&&!selected[key]))throw Error("请先为重要安排选择交通方式");
      let locatedAt=0;
      if(startHere&&(!manual||selected[initial.key])){
        note("正在核对出发位置");
        const pos=await new Promise<GeolocationPosition>((resolve,reject)=>{
          if(!navigator.geolocation)return reject(Error("无法定位，请取消首程或改用单程提醒"));
          navigator.geolocation.getCurrentPosition(resolve,()=>reject(Error("未获得位置，请重试或取消首程")),{timeout:12000,maximumAge:0,enableHighAccuracy:true});
        });
        if(c.signal.aborted)return;
        locatedAt=pos.timestamp;
        const {longitude,latitude,accuracy}=pos.coords;
        if(![longitude,latitude,accuracy,locatedAt].every(Number.isFinite)||longitude<73||longitude>136||latitude<18||latitude>54||accuracy<0||accuracy>500||Math.abs(Date.now()-locatedAt)>60000)
          throw Error("定位精度不足或位置已过期，请重新定位");
        const [lng,lat]=wgsToGcj(longitude,latitude);
        departure.to={name:"本次定位",lng,lat};
      }
      let firstIssue="",priorityIssue="";
      function flag(message:string){if(!firstIssue)firstIssue=message}
      const occupied=new Set(snapshot.legs.map((l:{start:number})=>l.start));
      let cursor=0;
      for(const [step,{prev,v,key}] of routePairs.entries()){
        const index=step-Number(startHere);
        if(manual&&!selected[key]){cursor=0;continue}
        if(c.signal.aborted)return;
        const name=clock(v.start)+" "+v.title;
        const start=goalsOverride[key]?.target??Date.parse(v.start);
        const ready=prev===departure?0:Date.parse(prev.end);
        const from=prev.exit?prev.arrival:prev.to;
        if(!eligible(prev,v)||!from||!v.to){
          flag(name+" · 请先核对地点、班次或订单");
          summary.push(name+" · "+(v.terminal?"请核对班次和进站时间":v.stay||prev.stay?"请核对入住或离店地点":"请核对地点或订单")+"，之后从原计划重新估算");
          cursor=0;continue;
        }
        const minimum=stayOverride[key]||0;
        const available=Math.max(Date.now(),ready+(index===lateAt?extra:0)*60000,cursor+minimum*60000);
        const origin=from,dest=v.to;
        if(Math.hypot(origin.lat-dest.lat,origin.lng-dest.lng)<0.0001){
          flag(name+" · 地点相同，请预留楼内移动时间");
          summary.push(name+" · 地点相同，请自行预留楼内移动时间");cursor=available;continue;
        }
        note("正在比较第 "+(step+1)+" 段，共 "+routePairs.length+" 段");
        const modes:Mode[]=manual?[selected[key] as Mode]:["driving","transit"];
        const quotes=await Promise.allSettled(modes.map(async mode=>{
          const result=await queryLive(origin,dest,mode,available,c.signal);
          const pref=snapshot.prefs[mode+":single"];
          const settings=pref&&!pref.paused?pref:{early,buffer:0,preparation:15,access:0};
          return {mode,travel:Math.ceil(result.routes[0].duration/60)+settings.access,early:settings.early,buffer:settings.buffer,
            access:settings.access,preparation:settings.preparation,observed:result.observed};
        }));
        if(c.signal.aborted)return;
        const options=quotes.flatMap(o=>o.status==="fulfilled"&&Math.abs(Date.now()-o.value.observed)<=300000&&o.value.travel>0&&o.value.travel<=720?[o.value]:[]);
        const best=chooseRoute(options,available,start,transitFirst);
        if(!best){flag(name+" · 路线未核实");summary.push(name+" · 路线未核实，之后从原计划重新估算");cursor=0;continue}
        const leave=start-(best.travel+best.early+best.buffer)*60000;
        cursor=Math.max(available,leave)+best.travel*60000;
        const late=Math.ceil((cursor-start)/60000);
        const transit=options.find(o=>o.mode==="transit");
        const why=manual?"按你的选择":options.length===1?"仅此方式查到新路线":best.mode==="driving"&&transit&&available+(transit.travel+transit.early+transit.buffer)*60000>start?
          "公交地铁留不够时间":best.mode==="transit"&&transitFirst&&leave>=available?"公交地铁能留够时间":"按到达余量和耗时选择";
        const issue=occupied.has(start)||occupied.has(Date.parse(v.start))||snapshot.legs.some((l:{goal?:VisitGoal})=>l.goal?.opening===Date.parse(v.start))?"已有提醒，未替换":late>0?"晚到 "+late+" 分钟，先协调时间":
          available>leave?"预留不足，需提前 "+Math.ceil((available-leave)/60000)+" 分钟走":leave<=Date.now()?"已到出发时间":
          draft.length+snapshot.legs.length>=16?"已达 16 条上限，本段未加入":"";
        if(issue)flag(name+" · "+issue);
        if(priority[key]&&issue&&!priorityIssue)priorityIssue="重要安排 · "+name+" · "+issue;
        if(!issue&&!extra&&Object.keys(plan).length+snapshot.legs.length<16){
          plan[key]=best.mode;occupied.add(start);
          draft.push({...best,important:!!priority[key],goal:goalsOverride[key],minimum,name:v.title,start,ready,match:match(v),previous:match(prev),
            from:{lat:origin.lat,lng:origin.lng},to:{lat:dest.lat,lng:dest.lng}});
        }
        summary.push(name+(goalsOverride[key]?"（目标 "+stamp(start)+"）":"")+" · "+stamp(Math.max(available,leave))+" 走，"+names[best.mode]+"约 "+best.travel+" 分钟，"+stamp(cursor)+" 到。"+why+(issue?"。"+issue:""));

      }
      if(c.signal.aborted)return;
      const missing=routePairs.find(({key})=>(priority[key]||goalsOverride[key]||stayOverride[key]||(manual&&selected[key])||(key===initial.key&&!manual))&&!plan[key]);
      if(!extra&&missing){
        if(!manual)pick({});
        display(summary);
        highlight(priorityIssue||firstIssue||missing.v.title+" · 转场未核实");
        note("有到场或停留要求未纳入方案，请先调整。未保存任何路段。");
        return;
      }
      if(!extra){
        pick(plan);
        if(draft.length)show({revision:snapshot.revision,legs:draft,locatedAt});
      }
      const next=draft[0];
      highlight(priorityIssue||firstIssue||(next?stamp(next.start-(next.travel+next.early+next.buffer)*60000)+" 出发 · "+names[next.mode]+"去"+next.name:""));
      display(summary);
      note(extra?"仅作推演，没有改动选择。把延长时间调回 0 可重新拟定方案。":draft.length?"":"没有可新增的转场提醒。");
    }catch(e){if(!c.signal.aborted)note(e instanceof Error?e.message:"暂时无法规划")}
    finally{if(!c.signal.aborted)setSaving(false)}
  }
  async function run(commit:boolean){
    if(!commit||!preview)return propose(goals,protect,prefer,0,important,true);
    const c=new AbortController();ctrl.current=c;setSaving(true);note("");
    try{
      if(preview.locatedAt&&Math.abs(Date.now()-preview.locatedAt)>300000)throw Error("出发位置已过期，请重新规划");
      if(preview.legs.some(l=>Math.abs(Date.now()-l.observed)>300000||Date.now()>=l.start-(l.travel+l.buffer+l.early)*60000))throw Error("路线已过期或已到出发时间，请重新核对");
        const res=await fetch("/api/v7/watch",{method:"POST",headers:{"Content-Type":"application/json"},signal:c.signal,
          body:JSON.stringify({action:"batch",revision:preview.revision,legs:preview.legs.map(({name,observed,...l})=>l)})});
        if(!res.ok)throw Error(res.status===409?"未保存，日程或提醒可能已变化，请重新安排转场":"未保存，请核对已有规则、重复时间和路线");
        window.dispatchEvent(new Event("wayline-watch"));pick({});reset();note("已保存，打开出行提醒可逐段管理");return;
    }catch(e){if(!c.signal.aborted){show(undefined);note(e instanceof Error?e.message:"请重新核对")}}
    finally{if(!c.signal.aborted)setSaving(false)}
  }
  return <div className="v7-rule wl-plan">
    {canStart?<label>用本次定位安排首程<input type="checkbox" disabled={saving} checked={startHere} onChange={e=>{setFirst(e.target.checked);reset();pick({});setGoals({});setProtect({});prioritize({})}}/></label>:null}
    <small>{startHere?"规划时定位一次并查询路线。确认后以该位置为固定起点，后续移动不会更新它。切换起点会重置草案。":"从第一场结束后开始。首程可在出行提醒里单独设置。"}最多安排 16 段。</small>
    <label>这趟有什么要求？<input style={{minWidth:0,width:"60%",font:"inherit"}} maxLength={160} disabled={saving} autoComplete="off" placeholder="第二场至少待20分钟，第三场必须准时" value={request}
      onChange={e=>{write(e.target.value);reset()}}/></label>
    {pending&&<small>{rows.slice(0,17).map((v,i)=>(i+1)+" · "+clock(v.start)+" "+v.title).join(" / ")}</small>}
    {intent&&"error" in intent&&<small role="status">{intent.error} 整句尚未应用。</small>}
    {valid&&(!startHere&&rows.length===1?<small>请先选择首程起点。</small>:<>
      <small>{(valid.prefer??prefer)?"留够时间时优先公交地铁":"优先用时较短的可行路线"}。本次重新拟定，替换未保存的重要安排、到场和停留设置，退出延长模拟。</small>
      {valid.important.map(i=><small key={i}>重要安排 · {rows[i].title}，优先提示时间冲突</small>)}
      {valid.constraints.map(({index,goal,minimum})=><small key={index}>{rows[index].title} · 最晚 {stamp(goal.target)} 到{minimum?"，至少待 "+minimum+" 分钟":""}</small>)}
      <button type="button" disabled={saving} onClick={applyRequest}>按这些要求安排转场</button>
    </>)}
    {!pending&&<button className="wl-plan-action" disabled={saving||(!startHere&&rows.length===1)} onClick={()=>propose()}>{delay?"推演对后面几场的影响":"帮我安排这趟行程"}</button>}
    {saving&&<small role="status">{status}</small>}
    {focus&&<p role="status"><b>{focus}</b></p>}
    {!!lines.length&&<details><summary>查看 {lines.length} 段路线和未加入原因</summary>
      {lines.map((line,i)=><p key={i}>{line}</p>)}
    </details>}
    <details><summary>{delay?"推演中 · 延长 "+delay+" 分钟，调回 0 可保存":"调整交通、到场目标或模拟延长"}</summary>
    <label>能留够时间时优先公交地铁<input type="checkbox" disabled={saving} checked={prefer} onChange={e=>{preferPublic(e.target.checked);reset()}}/></label>
    <label>假设哪一场延长<select disabled={saving} style={{maxWidth:"55%"}} value={lateAt} onChange={e=>{setLateAt(+e.target.value);reset()}}>
      {pairs.map(({prev,key},i)=><option key={key} value={i} disabled={!!prev.terminal||!!prev.stay}>{clock(prev.start)} {prev.title}</option>)}</select></label>
    <label>延长 {delay} 分钟<input type="range" min="0" max="90" disabled={saving||!!pairs[lateAt]?.prev.terminal||!!pairs[lateAt]?.prev.stay} value={delay} onChange={e=>{setDelay(+e.target.value);reset()}}/></label>
    <small>按当前路线估算，未单列安检或等车时间。默认各场按时结束。可在下方指定迟到后也要留够的时间。</small>
    <small>可以只预览选中的路段。</small>
    {routePairs.map(({prev,v,key})=><div key={key}><label>{prev===departure?"本次定位":clock(prev.start)} → {clock(v.start)} {v.title}
      {!eligible(prev,v)?<small>需单独核对</small>:
        <select disabled={saving||!!delay} value={selected[key]||""} onChange={e=>{pick({...selected,[key]:e.target.value as Mode|""});reset()}}>
          <option value="">不跟踪</option><option value="driving">驾车</option><option value="transit">公交地铁</option>
        </select>}
    </label>
    {eligible(prev,v)&&match(v)&&!v.exit&&<label>重要安排，优先提示冲突<input type="checkbox" disabled={saving} checked={!!important[key]} onChange={e=>{prioritize({...important,[key]:e.target.checked});reset()}}/></label>}
    {eligible(prev,v)&&match(v)&&!v.exit&&<GoalPicker key={key} opening={Date.parse(v.start)} end={Date.parse(v.end)} goal={goals[key]} disabled={saving} change={g=>{setGoals({...goals,[key]:g});reset()}}/>}
    {eligible(prev,v)&&match(prev)&&!prev.terminal&&Date.parse(prev.end)>Date.parse(prev.start)&&<label>
      {clock(prev.start)} 这场至少留
      <select disabled={saving} value={protect[key]||0} onChange={e=>{setProtect({...protect,[key]:+e.target.value});reset()}}>
        <option value={0}>按时结束</option>
        {Array.from(new Set([10,15,20,30,45,60,90,protect[key]])).sort((a,b)=>a-b).filter(n=>n>0&&n*60000<=Date.parse(prev.end)-Date.parse(prev.start)).map(n=><option key={n} value={n}>{n} 分钟</option>)}
      </select></label>}
    </div>)}
    </details>
    {preview&&<small>以下 {preview.legs.length} 段待确认，仅跟踪列出的转场。未关联同步日程的路段需手动更新。</small>}
    {preview?.locatedAt?<small>包含首程 · 以本次定位为固定起点</small>:null}
    {preview?.legs.map((l,i)=><p className="wl-step" key={i}>{stamp(l.start-(l.travel+l.early+l.buffer)*60000)} 走 → {l.important?"重要 · ":""}{l.name} · {stamp(l.start)} {l.goal?"目标到场":"开场"} · {names[l.mode]}约 {l.travel} 分，早到 {l.early} 分，缓冲 {l.buffer} 分，准备 {l.preparation} 分。{l.minimum?"前一场至少留 "+l.minimum+" 分钟。":""}
      {l.ready>l.start-(l.travel+l.early+l.buffer)*60000?"上一场可能来不及结束，请先调整。":""}</p>)}
    {!pending&&!delay&&chosen.length>0&&<button disabled={saving} onClick={()=>run(!!preview)}>{saving?"正在核对…":preview?"确认加密保存并跟踪 "+chosen.length+" 段":"预览选中路段"}</button>}
    {status&&!saving&&<p role="status">{status}</p>}
  </div>
}
