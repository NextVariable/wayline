import {wgsToGcj} from "../lib/trackCoordinates";
import {parseDayIntent,parseVisitIntent,routeAllowance,type RouteEvidence} from "../lib/mobilityV7";
import {useEffect,useRef,useState} from "react";
import {useBookingPlaces,bookingPlaceKey} from "../lib/useBookingPlaces";
import {coord,dayOf,clock,queryLive,type Visit} from "../r3/personalAgenda";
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

type SegmentVisit=Visit&{hotel?:{original:string;until:number};station?:number;scheduled?:string};
export function Connections({visits,day,early,now,outlook=[],account="",requestText=""}:{requestText?:string;visits:Visit[];day:string;early:number;now:number;outlook?:Visit[];account?:string}){
  const [join,toggle]=useState(false);
  const [arrive,setArrival]=useState("22:00");
  const [leave,setLeave]=useState("07:00");
  const [reserve,setReserve]=useState(60);
  const tomorrow=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
  const hotels=visits.filter(v=>v.stay&&dayOf(v.end)>=tomorrow);
  const hotel=hotels[0];
  const today=visits.filter(v=>!v.allDay&&!v.stay&&Date.parse(v.end)>now).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  const next=outlook.filter(v=>dayOf(v.start)===tomorrow&&!v.stay&&!v.allDay).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  const resolved=useBookingPlaces(join&&account?next.flatMap(v=>v.terminal?[v.terminal]:[]):[],account);
  if(!isSite)return null;
  if(!today.length)return requestText.trim()?<details className="v7-watch" data-journey={day} open>
    <summary>安排整趟行程</summary>
    <p role="status">所选日期没有尚未结束的现场安排。请核对日期、同步状态或添加有时间和地点的日程。</p>
  </details>:null;
  const checkIn=Date.parse(day+"T"+arrive+":00+08:00");
  const checkOut=Date.parse(tomorrow+"T"+leave+":00+08:00");
  const train=next.find(v=>v.terminal||v.exit);
  const morning:SegmentVisit[]=next.map(v=>v.terminal?{...v,station:Date.parse(v.start),scheduled:v.start,
    start:new Date(Date.parse(v.start)-reserve*60000).toISOString(),
    to:coord(v.terminal.place??resolved[bookingPlaceKey(v.terminal)])}:v);
  const linked=!!(join&&hotel&&next.length);
  const issue=!linked?"":hotels.length!==1?"住宿不止一笔，请先核对。":
    !match(hotel)||!hotel.to||hotel.review||!match(today[today.length-1])?"住宿来源或地址尚未核实。":
    !Number.isFinite(checkIn)||!Number.isFinite(checkOut)||checkIn<=now||checkIn<Date.parse(hotel.start)?"请核对到店和离店时间。":
    !hotel.allDay&&Date.parse(hotel.end)>Date.parse(tomorrow+"T00:00:00+08:00")&&checkOut>Date.parse(hotel.end)?"最早离店时间晚于退房时间。":
    checkOut<=checkIn?"离店须晚于到店。":
    checkIn<=Date.parse(today[today.length-1].end)?"最后一场还没结束，请推迟到店目标。":
    train&&train!==next[next.length-1]?"次日班次之后还有安排，请分段核对。":
    morning.some(v=>!match(v)||v.review||!v.to||(v.exit&&!v.terminal))?"次日地点、班次或同步来源尚未核实。":
    checkOut>=Date.parse(morning[0].start)?"离店时间已赶不上次日首个目标，请调整。":
    today.length+morning.length>16?"转场超过 16 段，请分日安排。":"";
  const rows:SegmentVisit[]=linked&&!issue?[...today,{...hotel,hotel:{original:hotel.start,until:Date.parse(hotel.end)},
    start:new Date(checkIn).toISOString(),end:new Date(checkOut).toISOString()},...morning]:today;
  const dual=!!(hotels.length&&next.length);
  return <details className="v7-watch" data-journey={day} open={requestText.trim()?true:undefined}><summary>安排整趟行程<span>{linked?"两天一晚":today.length+" 项日程"}</span></summary>
    {dual&&<label>连同住宿和次日安排一起规划<input type="checkbox" checked={join} onChange={e=>toggle(e.target.checked)}/></label>}
    {!dual&&!!next.length&&<small>次日有安排，未找到关联住宿，按当天规划。</small>}
    {linked&&<>
      <b>{hotel.where} · {tomorrow.slice(5)} 从这里出发</b>
      <label>希望几点前到店<input type="time" value={arrive} onChange={e=>setArrival(e.target.value)}/></label>
      <label>次日最早离店<input type="time" value={leave} onChange={e=>setLeave(e.target.value)}/></label>
      {train&&<label>{clock(train.start)} 班次 · 提前到站<select value={reserve} onChange={e=>setReserve(+e.target.value)}>
        {[30,45,60,90,120,150,180].map(n=><option key={n} value={n}>{n} 分钟</option>)}</select></label>}
      <small>到店时间是最晚目标。请确认酒店、离店时间和班次预留。次日按当前查询估算，临行再核对。到站预留之外仍保留个人早到和缓冲。</small>
      {!train&&<small>未识别到次日交通订单，只安排到最后一场。</small>}
    </>}
    {issue?<p role="status">{issue} 未生成两日计划。</p>:<DayQueue requestText={requestText} key={JSON.stringify([day,early,rows,Date.parse(rows[0].start)>now])} rows={rows} early={early} day={day} now={now}/>}
  </details>;
}

type Mode="driving"|"transit";
const names={driving:"驾车",transit:"公交地铁",walking:"步行"};
const match=(v:SegmentVisit)=>v.id.startsWith("event:owner-import:feed:")?JSON.stringify([v.title,v.hotel?.original??v.scheduled??v.start,v.where]):undefined;
type Choice={allowance:number;days:number;mode:Mode;travel:number;early:number;buffer:number;access:number;preparation:number;observed:number};
type StopPlan={
  key:string;name:string;target:number;from:string;earlier?:number;release?:number;issue?:string;important?:boolean;minimum?:number;
  result?:{leave:number;arrival:number;choice:Choice;alternative?:Choice;why:string;available:number};
};
function chooseRoute(options:Choice[],available:number,start:number,preferTransit:boolean){
  const fits=(o:Choice)=>available+(o.travel+o.early+o.buffer+(o.allowance||0))*60000<=start;
  const rank=(o:Choice)=>fits(o)?0:available+o.travel*60000<=start?1:2;
  return [...options].sort((a,b)=>rank(a)-rank(b)||
    (preferTransit&&fits(a)&&fits(b)?Number(a.mode==="driving")-Number(b.mode==="driving"):0)||a.travel-b.travel)[0];
}
function DayQueue({rows,early,day,now,requestText}:{requestText:string;rows:SegmentVisit[];early:number;day:string;now:number}){
  const [includeFirst,setFirst]=useState(false);
  const first=rows[0];
  const overnight=rows.some(v=>v.hotel);
  const canStart=rows.length<=16&&Date.parse(first.start)>now&&!!first.to&&!first.review&&!first.stay&&!first.terminal&&!first.exit;
  const startHere=includeFirst&&canStart;
  const departure:SegmentVisit={id:"origin",title:"本次定位",where:"",source:"",start:first.start,end:first.start};
  const initial={prev:departure,v:first,key:"origin|"+first.id};
  const [important,prioritize]=useState<Record<string,boolean>>({});
  const [request,write]=useState(requestText);
  const [goals,setGoals]=useState<Record<string,VisitGoal|undefined>>({});
  const [prefer,preferPublic]=useState(true);
  const [protect,setProtect]=useState<Record<string,number>>({});
  const [delay,setDelay]=useState(0);
  const [lateAt,setLateAt]=useState(()=>Math.max(0,rows.slice(0,16).findIndex(v=>!v.terminal&&!v.stay)));
  const [lines,display]=useState<StopPlan[]>([]);
  const [exits,setExits]=useState<Record<string,number>>({});
  const [overrides,override]=useState<Record<string,Mode>>({});
  const [manualPlan,setManualPlan]=useState(false);
  const stamp=(n:number)=>offsetLabel(n,day);

  const [selected,pick]=useState<Record<string,Mode|"">>({});
  const [status,note]=useState("");
  const [saving,setSaving]=useState(false);
  const [preview,show]=useState<{revision:number;locatedAt:number;legs:Array<{allowance:number;days:number;important?:boolean;goal?:VisitGoal;name:string;minimum:number;mode:Mode;travel:number;ready:number;start:number;early:number;buffer:number;access:number;preparation:number;observed:number}>}>();
  const ctrl=useRef<AbortController|undefined>(undefined);
  useEffect(()=>()=>ctrl.current?.abort(),[]);
  const pairs=rows.slice(1,17).map((v,i)=>({v,prev:rows[i],key:rows[i].id+"|"+v.id}));
  const routePairs=startHere?[initial,...pairs.slice(0,15)]:pairs;
  const inboundKey=(i:number)=>i===0?initial.key:pairs[i-1].key;
  const chosen=routePairs.filter(x=>selected[x.key]);
  const eligible=(prev:SegmentVisit,v:SegmentVisit)=>!!((prev===departure|| (prev.exit?prev.arrival:prev.to))&&v.to&&!v.review&&!prev.review&&(!v.terminal||v.station||v.hotel)&&(!prev.stay||prev.hotel)&&(!v.stay||v.hotel));
  function reset(){show(undefined);note("");display([]);override({});setExits({});setManualPlan(false)}
  const pending=!!request.trim();
  const intent=pending?parseDayIntent(request,rows.slice(0,18).map((v,i)=>({
    title:v.title,opening:Date.parse(v.start),end:Date.parse(v.end),
    canArrive:!!(i<routePairs.length+Number(!startHere)&&match(v)&&!v.stay&&!v.terminal&&!v.exit&&(i?eligible(rows[i-1],v):startHere)),
    canCarry:!!(!v.stay&&i<16-Number(startHere)&&pairs[i]&&eligible(v,pairs[i].v))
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
  async function propose(goalsOverride=goals,stayOverride=protect,transitFirst=prefer,extra=delay,priority=important,manual=false,changes:Record<string,Mode>={},releases:Record<string,number>={}){
    reset();setSaving(true);override(changes);setExits(releases);setManualPlan(manual);
    const c=new AbortController();ctrl.current=c;
    const plan:Record<string,Mode|"">={},summary:StopPlan[]=[];
    try{
      const response=await fetch("/api/v7/watch",{signal:c.signal,cache:"no-store"});
      if(!response.ok)throw Error("无法读取出行偏好，请稍后重试");
      const snapshot=await response.json();
      const draft=[];
      if(manual&&overnight&&chosen.length!==routePairs.length)throw Error("请为两日计划的每段选择交通方式，或改用自动规划");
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
      // Match an entire day in one revision-checked read. Never send titles or order details.
      const profiles=new Map<string,Record<Mode,RouteEvidence|null>>();
      if(snapshot.calibration&&snapshot.routeMemory&&snapshot.routeCount){
        const coords=({lat,lng}:{lat:number;lng:number})=>({lat,lng});
        const requests=routePairs.flatMap(({key,prev,v})=>{
          const from=prev.exit?prev.arrival:prev.to;
          return (!manual||selected[key])&&eligible(prev,v)&&from&&v.to?
            [{key,pair:{from:coords(from),to:coords(v.to)}}]:[];
        });
        if(requests.length){
          const res=await fetch("/api/v7/watch",{method:"POST",cache:"no-store",signal:c.signal,
            headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"routeProfiles",
              revision:snapshot.revision,pairs:requests.map(x=>x.pair)})});
          const data=res.ok?await res.json():null;
          if(!Array.isArray(data?.profiles)||data.profiles.length!==requests.length)
            throw Error("未能核对常走路线，请重新规划");
          requests.forEach(({key},i)=>profiles.set(key,data.profiles[i]));
        }
      }
      const occupied=new Set(snapshot.legs.map((l:{start:number})=>l.start));
      let cursor=0;
      for(const [step,{prev,v,key}] of routePairs.entries()){
        const index=step-Number(startHere);
        if(manual&&!selected[key]){cursor=0;continue}
        if(c.signal.aborted)return;
        const name=v.hotel?"入住 "+v.where:v.station?"到站 · "+v.terminal?.name+"（"+clock(v.scheduled??v.start)+" 班次）":v.title;
        const start=goalsOverride[key]?.target??Date.parse(v.start);
        const scheduledEnd=prev===departure?0:Date.parse(prev.end);
        const release=releases[key];
        const ready=release??scheduledEnd;
        const from=prev.exit?prev.arrival:prev.to;
        const line:StopPlan={key,name,target:start,from:prev.exit?.name||prev.title,important:!!(priority[key]||v.station)};
        summary.push(line);
        if(!eligible(prev,v)||!from||!v.to){
          line.issue=v.terminal?"请核对班次和进站时间":v.stay||prev.stay?"请核对入住或离店地点":
            !from?"请先确认「"+line.from+"」的地点":!v.to?"请先确认这场的地点":"请核对订单状态";
          cursor=0;continue;
        }
        const minimum=stayOverride[key]||0;
        const available=Math.max(Date.now(),ready+(index===lateAt?extra:0)*60000,cursor+minimum*60000);
        const origin=from,dest=v.to;
        if(Math.hypot(origin.lat-dest.lat,origin.lng-dest.lng)<0.0001){
          line.issue="同一地点，请预留楼内移动时间";cursor=available;continue;
        }
        note("正在比较第 "+(step+1)+" 段，共 "+routePairs.length+" 段");
        const modes:Mode[]=manual?[selected[key] as Mode]:["driving","transit"];
        const quotes=await Promise.allSettled(modes.map(async mode=>{
          const result=await queryLive(origin,dest,mode,available,c.signal);
          const pref=snapshot.prefs[mode+":single"];
          const settings=pref&&!pref.paused?pref:{early,buffer:0,preparation:15,access:0};
          const history=profiles.get(key)?.[mode];
          return {mode,days:history?.days??0,allowance:routeAllowance(history,settings.buffer),travel:Math.ceil(result.routes[0].duration/60)+settings.access,early:settings.early,buffer:settings.buffer,
            access:settings.access,preparation:settings.preparation,observed:result.observed};
        }));
        if(c.signal.aborted)return;
        const options=quotes.flatMap(o=>o.status==="fulfilled"&&Math.abs(Date.now()-o.value.observed)<=300000&&o.value.travel>0&&o.value.travel<=720?[o.value]:[]);
        const best=changes[key]?options.find(o=>o.mode===changes[key]):chooseRoute(options,available,start,transitFirst);
        if(!best){line.issue=(changes[key]?names[changes[key]]:"")+"路线未核实，请重试";cursor=0;continue}
        const leave=start-(best.travel+best.early+best.buffer+best.allowance)*60000;
        const priorArrival=cursor;
        cursor=Math.max(available,leave)+best.travel*60000;
        const late=Math.ceil((cursor-start)/60000);
        const transit=options.find(o=>o.mode==="transit");
        const why=manual||changes[key]?"按你的选择":options.length===1?"仅此方式查到新路线":best.mode==="driving"&&transit&&available+(transit.travel+transit.early+transit.buffer+transit.allowance)*60000>start?
          "公交地铁留不够时间":best.mode==="transit"&&transitFirst&&leave>=available?"公交地铁能留够时间":"按到达余量和耗时选择";
        const issue=occupied.has(start)||occupied.has(Date.parse(v.start))||snapshot.legs.some((l:{goal?:VisitGoal})=>l.goal?.opening===Date.parse(v.start))?"已有提醒，未替换":late>0?"晚到 "+late+" 分钟，先协调时间":
          available>leave?"预留不足，需提前 "+Math.ceil((available-leave)/60000)+" 分钟走":leave<=Date.now()?"已到出发时间":
          draft.length+snapshot.legs.length>=16?"已达 16 条上限，本段未加入":"";
        // Never borrow time from an order, protected visit, unresolved inbound leg or simulation.
        const canTrim=!manual&&!extra&&match(prev)&&match(v)&&!prev.stay&&!prev.terminal&&!prev.exit&&
          !v.stay&&!v.terminal&&!v.exit&&!prev.allDay&&!v.allDay&&!minimum&&
          (index===0&&!startHere||index>=0&&!!plan[inboundKey(index)])&&
          !priority[inboundKey(index)]&&!goalsOverride[inboundKey(index)]&&
          !snapshot.legs.some((l:{start:number;goal?:VisitGoal})=>(l.goal?.opening??l.start)===Date.parse(prev.start));
        if(release){
          if(!canTrim||release<=Math.max(Date.now(),Date.parse(prev.start),priorArrival)||release>=scheduledEnd)
            throw Error("上一场条件已变，请重新规划");
          line.release=release;
        }else if(canTrim&&leave<scheduledEnd&&leave>Math.max(Date.now()+best.preparation*60000,Date.parse(prev.start),priorArrival)&&
          (issue.startsWith("晚到")||issue.startsWith("预留不足")))line.earlier=leave;
        line.issue=issue;
        line.minimum=minimum;
        line.result={choice:best,leave:Math.max(available,leave),arrival:cursor,why,available,
          alternative:options.find(o=>o.mode!==best.mode)};
        if(!issue&&!extra&&Object.keys(plan).length+snapshot.legs.length<16){
          plan[key]=best.mode;occupied.add(start);
          draft.push({...best,important:!!(priority[key]||v.station),
            hotelIn:v.hotel?.until,hotelOut:prev.hotel?.until,station:v.station,goal:goalsOverride[key],minimum,name,start,ready,scheduledEnd:release?scheduledEnd:undefined,match:match(v),previous:match(prev),
            from:{lat:origin.lat,lng:origin.lng},to:{lat:dest.lat,lng:dest.lng}});
        }

      }
      if(c.signal.aborted)return;
      const missing=routePairs.find(({key})=>(overnight||priority[key]||goalsOverride[key]||stayOverride[key]||(manual&&selected[key])||(key===initial.key&&!manual))&&!plan[key]);
      if(!extra&&missing){
        if(!manual)pick({});
        display(summary);
        note(overnight?"两日行程有未核实的转场，请调整或分日安排。未保存任何路段。":"有到场或停留要求未纳入方案，请先调整。未保存任何路段。");
        return;
      }
      if(!extra){
        pick(plan);
        if(draft.length)show({revision:snapshot.revision,legs:draft,locatedAt});
      }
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
      if(preview.legs.some(l=>Math.abs(Date.now()-l.observed)>300000||Date.now()>=l.start-(l.travel+l.buffer+l.early+l.allowance)*60000))throw Error("路线已过期或已到出发时间，请重新核对");
        const res=await fetch("/api/v7/watch",{method:"POST",headers:{"Content-Type":"application/json"},signal:c.signal,
          body:JSON.stringify({action:"batch",revision:preview.revision,legs:preview.legs.map(({name,observed,days,...l})=>l)})});
        if(!res.ok)throw Error(res.status===409?"未保存，日程或提醒可能已变化，请重新安排转场":"未保存，请核对已有规则、重复时间和路线");
        window.dispatchEvent(new Event("wayline-watch"));pick({});reset();note("已保存，打开出行提醒可逐段管理");return;
    }catch(e){if(!c.signal.aborted){show(undefined);note(e instanceof Error?e.message:"请重新核对")}}
    finally{if(!c.signal.aborted)setSaving(false)}
  }
  return <div className="v7-rule wl-plan">
    {canStart?<label>用本次定位安排首程<input type="checkbox" disabled={saving} checked={startHere} onChange={e=>{setFirst(e.target.checked);reset();pick({});setGoals({});setProtect({});prioritize({})}}/></label>:null}
    <small>{startHere?"规划时定位一次并查询路线。确认后以该位置为固定起点，后续移动不会更新它。切换起点会重置草案。":"默认从第一场结束后开始。"} </small>
    {!canStart&&rows.length===1&&<p role="status">{Date.parse(first.start)<=now?"这场已经开始，暂无下一场可规划。":"请先核对首程地点或订单，确认后再安排出发。"}</p>}
    <label style={{display:"block"}}>这趟有什么要求？<input data-trip-intent style={{display:"block",boxSizing:"border-box",width:"100%",maxWidth:"100%",font:"inherit"}} maxLength={160} disabled={saving} autoComplete="off" placeholder="例如，第二场至少待20分钟" value={request}
      onChange={e=>{write(e.target.value);reset()}}/></label>
    {pending&&<small>{rows.slice(0,17).map((v,i)=>(i+1)+" · "+stamp(Date.parse(v.start))+" "+v.title).join(" / ")}</small>}
    {intent&&"error" in intent&&<small role="status">{intent.error} 整句尚未应用。</small>}
    {valid&&(!startHere&&rows.length===1?(canStart?<small>请先选择首程起点。</small>:null):<>
      <small>{(valid.prefer??prefer)?"留够时间时优先公交地铁":"优先用时较短的可行路线"}。本次重新拟定，替换未保存的重要安排、到场和停留设置，退出延长模拟。</small>
      {valid.important.map(i=><small key={i}>重要安排 · {rows[i].title}，优先提示时间冲突</small>)}
      {valid.constraints.map(({index,goal,minimum})=><small key={index}>{rows[index].title} · 最晚 {stamp(goal.target)} 到{minimum?"，至少待 "+minimum+" 分钟":""}</small>)}
      <button type="button" className="wl-plan-action" disabled={saving} onClick={applyRequest}>按这些要求安排转场</button>
    </>)}
    {!pending&&<button data-plan-trip className="wl-plan-action" disabled={saving||(!startHere&&rows.length===1)} onClick={()=>propose()}>{delay?"推演对后面几场的影响":"帮我安排这趟行程"}</button>}
    {saving&&<small role="status">{status}</small>}
    {!!lines.length&&<>
      <p role="status"><b>{delay?"延长 "+delay+" 分钟后":preview?"待确认 · "+preview.legs.length+" 段":"待调整"}</b>
        {lines.some(l=>l.issue)?" · "+lines.filter(l=>l.issue).length+" 段未加入":""}</p>
      {lines.some(l=>!l.result)&&<small>缺少路线的路段不计入后续用时，下一程按原计划重新估算。</small>}
      <ol className="wl-timeline" aria-label="逐程出发与到达时间">
        {lines.map(({key,name,target,from,important:urgent,issue,result,minimum,earlier,release})=>{
          const choice=result?.choice,alt=result?.alternative;
          const altLeave=alt?target-(alt.travel+alt.early+alt.buffer+alt.allowance)*60000:0;
          return <li className="wl-step" key={key} data-risk={!!issue}>
            <time>{stamp(result?.leave??target)}<small>{result?"出发":"目标到达"}</small></time>
            <div>
              <strong>{urgent?"重要 · ":""}{name}</strong>
              {choice&&result&&<p>{names[choice.mode]}约 {choice.travel} 分钟 · {stamp(result.arrival)} 到</p>}
              {!!choice?.allowance&&<small>参考同向{names[choice.mode]}的 {choice.days} 天记录，已多留 {choice.allowance} 分钟。</small>}
              {issue&&<p className="wl-issue">{issue}</p>}
              {earlier&&<button type="button" disabled={saving} onClick={()=>propose(goals,protect,prefer,0,important,false,{...overrides,[key]:choice!.mode},{...exits,[key]:earlier})}>试算 {stamp(earlier)} 提前离场</button>}
              {release&&<>
                <small>按 {stamp(release)} 离开「{from}」试算。确认后按这个时间提醒，不改日历。</small>
                <button type="button" disabled={saving} onClick={()=>{const rest={...exits};delete rest[key];void propose(goals,protect,prefer,0,important,false,overrides,rest)}}>恢复原定结束时间</button>
              </>}
              {choice&&result&&<details>
                <summary>{stamp(target)} 前到{alt?" · 比较方式":" · 查看依据"}</summary>
                <small>从{from}出发。{result.why}。{minimum?"上一场至少留 "+minimum+" 分钟。":""}</small>
                <small>{stamp(result.leave-choice.preparation*60000)} 准备 · 早到 {choice.early} 分钟 · 总缓冲 {choice.buffer+choice.allowance} 分钟{choice.access?" · 含接驳 "+choice.access+" 分钟":""}</small>
                {alt&&<>
                  <p>{names[alt.mode]}约 {alt.travel} 分钟 · {stamp(Math.max(result.available,altLeave)+alt.travel*60000)} 到</p>
                  {!!alt.allowance&&<small>参考同向 {alt.days} 天记录，多留 {alt.allowance} 分钟。</small>}
                  {altLeave<result.available?<small>要留够时间，需比可出发时间早 {Math.ceil((result.available-altLeave)/60000)} 分钟走。</small>
                    :!manualPlan&&!delay&&<button type="button" disabled={saving} onClick={()=>propose(goals,protect,prefer,0,important,false,{...overrides,[key]:alt.mode},exits)}>
                      改用{names[alt.mode]}，重算整趟
                    </button>}
                </>}
              </details>}
            </div>
          </li>
        })}
      </ol>
    </>}
    <details><summary>{delay?"推演中 · 延长 "+delay+" 分钟，调回 0 可保存":"调整交通、到场目标或模拟延长"}</summary>
    <label>能留够时间时优先公交地铁<input type="checkbox" disabled={saving} checked={prefer} onChange={e=>{preferPublic(e.target.checked);reset()}}/></label>
    <label>假设哪一场延长<select disabled={saving} style={{maxWidth:"55%"}} value={lateAt} onChange={e=>{setLateAt(+e.target.value);reset()}}>
      {pairs.map(({prev,key},i)=><option key={key} value={i} disabled={!!prev.terminal||!!prev.stay}>{clock(prev.start)} {prev.title}</option>)}</select></label>
    <label>延长 {delay} 分钟<input type="range" min="0" max="90" disabled={saving||!!pairs[lateAt]?.prev.terminal||!!pairs[lateAt]?.prev.stay} value={delay} onChange={e=>{setDelay(+e.target.value);reset()}}/></label>
    <small>按当前路线估算，未单列安检或等车时间。默认各场按时结束。可在下方指定迟到后也要留够的时间。</small>
    <small>{overnight?"两日计划须完整核对后一起保存。":"可以只预览选中的路段。"}</small>
    {routePairs.map(({prev,v,key})=><div key={key}><label>{prev===departure?"本次定位":stamp(Date.parse(prev.start))} → {stamp(Date.parse(v.start))} {v.title}
      {!eligible(prev,v)?<small>需单独核对</small>:
        <select disabled={saving||!!delay} value={selected[key]||""} onChange={e=>{pick({...selected,[key]:e.target.value as Mode|""});reset()}}>
          <option value="">不跟踪</option><option value="driving">驾车</option><option value="transit">公交地铁</option>
        </select>}
    </label>
    {eligible(prev,v)&&match(v)&&!v.stay&&!v.terminal&&!v.exit&&<label>重要安排，优先提示冲突<input type="checkbox" disabled={saving} checked={!!important[key]} onChange={e=>{prioritize({...important,[key]:e.target.checked});reset()}}/></label>}
    {eligible(prev,v)&&match(v)&&!v.stay&&!v.terminal&&!v.exit&&<GoalPicker key={key} opening={Date.parse(v.start)} end={Date.parse(v.end)} goal={goals[key]} disabled={saving} change={g=>{setGoals({...goals,[key]:g});reset()}}/>}
    {eligible(prev,v)&&match(prev)&&!prev.terminal&&Date.parse(prev.end)>Date.parse(prev.start)&&<label>
      {clock(prev.start)} 这场至少留
      <select disabled={saving} value={protect[key]||0} onChange={e=>{setProtect({...protect,[key]:+e.target.value});reset()}}>
        <option value={0}>按时结束</option>
        {Array.from(new Set([10,15,20,30,45,60,90,protect[key]])).sort((a,b)=>a-b).filter(n=>n>0&&n*60000<=Date.parse(prev.end)-Date.parse(prev.start)).map(n=><option key={n} value={n}>{n} 分钟</option>)}
      </select></label>}
    </div>)}
    </details>
    {preview&&<small>仅保存已核实且时间可行的路段。未关联日历的路段需手动更新。</small>}
    {preview?.locatedAt?<small>包含首程 · 以本次定位为固定起点</small>:null}
    {!pending&&!delay&&chosen.length>0&&<button className="wl-confirm" disabled={saving} onClick={()=>run(!!preview)}>{saving?"正在核对…":preview?"确认加密保存并跟踪 "+chosen.length+" 段":"预览选中路段"}</button>}
    {status&&!saving&&<p role="status">{status}</p>}
    {!!delay&&!!lines.length&&<button type="button" disabled={saving} onClick={()=>{setDelay(0);void propose(goals,protect,prefer,0)}}>恢复原定时间并重新规划</button>}
  </div>
}
