import {GoalPicker,type VisitGoal} from "./Connections";
import {useEffect,useState,useRef} from "react";
import {calendarAlarm,leaveBy,nextDecision} from "../lib/mobilityV7";
import "./watch.css";
import {wgsToGcj} from "../lib/trackCoordinates";
type Point={lat:number;lng:number};
export type Input={eventEnd?:number;from:Point;to:Point;start:number;travel:number;mode:"driving"|"transit"|"walking";early:number;match?:string;available:number};
type Pref={early:number;buffer:number;preparation:number;access:number;paused?:boolean;basis?:string;at?:number;count?:number};
type Leg=Pref&{autoRescue?:boolean;switched?:{original:{mode:Input["mode"]};at:number;late:number};hotelIn?:number;hotelOut?:number;station?:number;important?:boolean;stayUntil?:number;goal?:VisitGoal;minimum?:number;elapsed?:number;travel:number;id:string;start:number;repeat:boolean;mode:Input["mode"];linked:boolean;skip?:string;done?:string;departed?:string;changed?:boolean;
  report?:{alternative?:{mode:Input["mode"];travel:number;edge?:number};personal?:number;start:number;ready?:number;at:number;msg:string;travel?:number;leave?:number}};
type Cue={id:string;from:string;to:string;opening:number;end:number;start:number;until:number;gap:number;reserve:number;advice:string};
type Snapshot={cue?:Cue;reserve:number;ignored:number;routeMemory:boolean;routeCount:number;calibration:boolean;insights:Record<string,{days:number;extra:number}>;revision:number;checked?:number;legs:Leg[];prefs:Record<string,Pref>;candidates:Record<string,Pref>;learning:boolean;brief:boolean};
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
  const duration=(input?.travel??0)+params.access;
  const sampleKey=scope+":"+(duration<=30?"short":duration<=60?"medium":"long");
  const [match,matched]=useState<{key:string;days:number;extra:number}>();
  const lookup=input&&snapshot?.routeMemory?JSON.stringify({action:"routeHistory",revision:snapshot.revision,
    from:point(input.from),to:point(input.to),mode:input.mode,repeat}):"";
  useEffect(()=>{
    matched(undefined);
    if(!lookup)return;
    const controller=new AbortController();
    void fetch("/api/v7/watch",{method:"POST",headers:{"Content-Type":"application/json"},body:lookup,
      signal:controller.signal,cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{
        if(!controller.signal.aborted&&data?.history)matched({key:lookup,...data.history});
      }).catch(()=>{ /* ordinary estimates remain available */ });
    return ()=>controller.abort();
  },[lookup]);
  const sameRoute=match?.key===lookup&&match.days>=3?match:undefined;
  const insight=sameRoute??snapshot?.insights?.[sampleKey];
  const [draft,setDraft]=useState<{source?:string;goal?:VisitGoal}>({});
  const goal=!repeat&&input?.match&&draft.source===input.match&&draft.goal?.end===input.eventEnd&&draft.goal?.opening===input.start?draft.goal:undefined;
  const target=goal?.target??input?.start;
  const plan=input&&target?leaveBy({...input,...params,start:target,travel:input.travel+params.access,now,delay}):null;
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
  const decision=nextDecision(legs,now);
  const cue=snapshot?.cue&&snapshot.cue.until>now?snapshot.cue:null;
  const [missing,note]=useState("");
  const review=()=>{const el=document.querySelector<HTMLDetailsElement>('[data-journey="'+today+'"]');
    if(!el){note(cue?.id||"");return}
    el.open=true;el.querySelector("summary")?.focus();el.scrollIntoView({block:"start"});
  };
  const changedMode=legs.find(w=>w.id===decision?.id)?.switched;
  const ordered=decision?[...legs].sort((a,b)=>Number(b.id===decision.id)-Number(a.id===decision.id)):legs;
  return <>{decision&&<section className="wl-next" data-risk={decision.rank<=1}>
    <small>{decision.target}</small>
    <strong>{decision.action}</strong>
    <span>{decision.detail}</span>
    {changedMode&&<small>已按授权调整本程提醒，原定{labels[changedMode.original.mode]}预计晚 {changedMode.late} 分钟。可在出行提醒里恢复。</small>}
  </section>}
  {cue&&!decision&&<section className="wl-next v7-watch wl-review" data-risk="true">
    <small>今天 · {local(cue.end).slice(11,16)} 结束，{local(cue.start).slice(11,16)} 开始下一场</small>
    <strong>{cue.opening<cue.start-cue.reserve*60000&&now>=cue.start-cue.reserve*60000?"已到预留时间，请核对下一场":cue.advice}</strong>
    <span>{cue.from} → {cue.to}</span>
    <span>{cue.gap<0?"两场时间重叠":cue.gap?"只隔 "+cue.gap+" 分钟":"两场紧接"}。按{snapshot?.reserve?"你的预留时间":"示例"} {cue.reserve} 分钟倒推，尚未查询路况。</span>
    <button onClick={review}>核对整趟行程</button>{button("忽略这次","ignoreGap",{id:cue.id})}
    {missing===cue.id&&<span>请切回今天并核对日历同步状态。</span>}
    {!snapshot?.reserve&&button("以后不足 30 分钟时提醒我","reserve",{minutes:30})}
  </section>}
  <details className="v7-watch">
    <summary>出行提醒<span>{legs.some(w=>w.done===today&&w.elapsed!==undefined)?"核对实际用时":plan&&insight&&insight.extra>params.buffer?"有新的缓冲建议":legs.length?legs.length+" 条规则":count?count+" 项待出发":"暂无待出发的行程"}</span></summary>
    {snapshot?.calibration&&insight&&insight.extra>params.buffer&&plan&&<div className="v7-rule">
      <b>建议这程多预留 {insight.extra-params.buffer} 分钟</b>
      <p>近 {insight.days} 个有记录的日子，{sameRoute?"相同起终点的":"相近时长的"}{labels[input!.mode]}通常比计划慢。建议总缓冲 {insight.extra} 分钟，{plan.leave-(insight.extra-params.buffer)*60000<Math.max(now,input!.available)?"按这个余量，当前时间已偏紧":local(plan.leave-(insight.extra-params.buffer)*60000).slice(5,16).replace("T"," ")+" 前走"}。</p>
      <small>{sameRoute?"按同向起终点和交通方式匹配，实际走法可能不同。":"按同类行程估算，路线可能不同。"}只调整本次预览。</small>
      <button onClick={()=>change({key,values:{...(edit.key===key?edit.values:{}),buffer:insight.extra}})}>试用这个时间</button>
      {!sameRoute&&button("清除此类记录","clearSamples",{key:sampleKey})}
    </div>}
    {snapshot&&<Live key={owner} revision={snapshot.revision} count={legs.length}/>}
    {snapshot?.checked&&<small>上次检查 {local(snapshot.checked).slice(5,10)} {time(snapshot.checked)} · 北京时间</small>}
    {error&&<p role="status">{error} <button onClick={()=>{warn("");bump(v=>v+1)}}>刷新</button></p>}
    {legs.length>1&&<>{button("全部暂停","pauseAll")}{button("恢复有效规则","resumeAll")}</>}
    {ordered.map(w=>{
      const id={id:w.id},r=w.report,done=w.done===today,moving=w.departed===today,skip=w.skip===today;
      return <div key={w.id} className="v7-rule">
        <b>{w.important?"重要 · ":""}{w.repeat?"工作日":local(w.start).slice(5,10)} {time(w.start)} {w.hotelIn?"到店":w.station?"到站 · "+time(w.station)+" 班次":w.hotelOut?"从酒店出发 · 到场":w.goal?.kind==="moment"?"关键环节":w.goal?"到场 · 至少参加 "+Math.floor((w.goal.end-w.start)/60000)+" 分钟":"到场"} · {labels[w.mode]}</b>
        <small>{w.changed?"日程变动，请删除后重设":w.paused?"已暂停":done?"已到达":moving?"已出发":skip?"今日跳过":"跟踪中"} · {w.linked?"核对同步安排":"固定计划"} · {desc(w)}{w.minimum?" · 前一场至少留 "+w.minimum+" 分钟":""}</small>
        {!done&&!moving&&!w.changed&&!w.repeat&&w.mode!=="walking"&&w.start>now&&(w.switched?<div>
          <small>{time(w.switched.at)} 原定{labels[w.switched.original.mode]}预计晚 {w.switched.late} 分钟，本程提醒已调整为{labels[w.mode]}。未叫车或购票。</small>
          {button("恢复原定"+labels[w.switched.original.mode],"restoreMode",id)}
        </div>:<details>
          <summary>{w.autoRescue?"已授权本程自动调整一次":"赶不上时怎么办"}</summary>
          <label>允许本程改用{labels[w.mode==="driving"?"transit":"driving"]}提醒<input type="checkbox" checked={!!w.autoRescue} disabled={busy||!!w.paused&&!w.autoRescue} onChange={e=>save("autoRescue",{...id,enabled:e.target.checked})}/></label>
          <small>当天后台复查发现原方式会迟到，备选仍能留够准备、早到和缓冲时间时，调整一次。只改本程提醒，不叫车、不购票。检查可能延迟。</small>
        </details>)}
        {w.stayUntil&&w.stayUntil>now&&!done&&!moving&&!w.paused&&<p>按前程到达标记，至少留到 {time(w.stayUntil)}。{w.stayUntil+w.travel*60000>w.start?"按确认时路程，留够时间后会晚到，请核对下一程。":""}</p>}
        {done&&w.elapsed!==undefined&&<div>
          <p>从标记出发到到达约 {w.elapsed} 分钟，计划 {w.travel} 分钟。按原方式走完、途中没有额外停留吗？</p>
          {button("是，计入估算","countTrip",id)}{button("这次不计入","ignoreTrip",id)}
        </div>}
        {r&&!w.paused&&!done&&!moving&&!skip&&<Transfer key={r.start} leg={w} report={r} now={now}/>}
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
      <label>工作日重复 30 天<input type="checkbox" checked={repeat} onChange={e=>{setDraft({});weekdays(e.target.checked)}}/></label>
      {!repeat&&input.match&&!!input.eventEnd&&<GoalPicker key={input.match} opening={input.start} end={input.eventEnd} goal={goal} disabled={busy} change={g=>setDraft({source:input.match,goal:g})}/>}
      <small>{pref&&!pref.paused?"已套用个人规则，可临时调整":"使用本次设置"} · 仅用于提醒，地图保留原试算</small>
      {field("准备","preparation")}{field("提前到达","early")}{field("额外缓冲","buffer")}
      {input.mode==="driving"&&field("接驳","access")}
      <p>准备 {time(plan.prepare)}　出发 {time(plan.leave)}　到达 {time(plan.arrival)}</p>
      {goal&&<p>{plan.late?"预计比目标晚 "+plan.late+" 分钟，先换路线或调整目标。":"按原路线最迟 "+time(plan.edge)+" 走可留够早到时间（不含缓冲）。"}按时段估算可参与 {Math.max(0,Math.floor((goal.end-Math.max(plan.arrival,goal.opening))/60000))} 分钟。</p>}
      {select("假设晚走",delay,later)}
      <p>晚走 {delay} 分钟预计 {time(plan.scenario)} 到，{plan.scenarioSlack<0?"比早到目标晚 "+(-plan.scenarioSlack):"还余 "+plan.scenarioSlack} 分钟。</p>
      <small>加密保存固定起终点、时间和方式。高德首选路线定时复查，非实时定位。{input.match?"核对首日同步安排。":"独立计划，变更后请手动停止。"}工作日不自动排除节假日。提醒可能延迟，赶车请另设闹铃。</small>
      <button disabled={!snapshot||busy||plan.leave<=now||!!(goal&&plan.late)||legs.some(w=>w.start===target||(w.goal?.opening??w.start)===input.start)} onClick={()=>save("start",{...params,start:target,goal,mode:input.mode,match:input.match,from:point(input.from),to:point(input.to),travel:input.travel+params.access,repeat})}>确认跟踪这条路线</button>
      {button((pref?"更新":"记住")+(repeat?"工作日":"单程")+labels[input.mode]+"偏好","remember",{...params,mode:input.mode,repeat})}
      {alarm&&<a download="Wayline.ics" href={"data:text/calendar;charset=utf-8,"+encodeURIComponent(alarm)}>导出一次性闹铃</a>}
    </div>:<p>选择未来行程，查询可用的首选路线后添加跟踪。</p>}
    {snapshot&&<details><summary>个人偏好与晨报</summary>
      <label>异地转场不足时提醒<select disabled={busy} value={snapshot.reserve||0} onChange={e=>save("reserve",{minutes:+e.target.value})}>
        <option value={0}>关闭后台提醒</option>{[15,30,45,60,90].map(n=><option key={n} value={n}>预留 {n} 分钟</option>)}
      </select></label>
      <small>仅核对今天日历中地点不同的相邻安排。前一场开始前 3 小时内或进行中，后台检查时提醒一次。不会自动跟踪路线。</small>
      {!!snapshot.ignored&&button("恢复今天忽略的转场","restoreGaps")}
      <label>有安排时发送晨报<input type="checkbox" disabled={busy} checked={snapshot.brief} onChange={e=>save("brief",{enabled:e.target.checked})}/></label>
      <label>用已走完的行程校准路程时间<input type="checkbox" disabled={busy} checked={!!snapshot.calibration} onChange={e=>save("calibration",{enabled:e.target.checked})}/></label>
      <small>开启后按当天出发和到达标记计时。只统计你确认的偏差，按交通方式、时长、工作日规则或单次分组。每组每天保留最后一次，近 30 天最多 5 天，至少 3 天才建议。关闭清空校准记录。</small>
      {snapshot.calibration&&<>
        <label>按常走的起终点提前提醒<input type="checkbox" disabled={busy} checked={!!snapshot.routeMemory} onChange={e=>save("routeMemory",{enabled:e.target.checked})}/></label>
        <small>仅使用开启后你确认的行程。按约百米网格匹配同方向、同方式和相同重复规则，保存带随机盐的起终点标识，不保存轨迹。核对新路线时向私人站发送起终点。满 3 天后，晨报和复查可建议更早出发，不改原规则。关闭清空路线记录，保留普通校准。</small>
        {snapshot.routeMemory&&<small>近 30 天 · {snapshot.routeCount} 条确认记录 · 每条路线最多 5 天</small>}
      </>}
      {Object.entries(snapshot.insights??{}).map(([k,x])=>{
        const [mode,kind,size]=k.split(":");
        return <div className="v7-rule" key={k}>
          <b>{labels[mode as Input["mode"]]} · {kind==="weekday"?"工作日":"单程"} · {size==="short"?"30 分钟内":size==="medium"?"31–60 分钟":"超过 60 分钟"}</b>
          <p>已确认 {x.days} 天 · {x.extra?"建议总缓冲 "+x.extra+" 分钟":x.days<3?"还需 "+(3-x.days)+" 天记录":"暂不建议增加缓冲"}</p>
          {button("清除此类记录","clearSamples",{key:k})}
        </div>
      })}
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
  </details></>
}

type LiveLeg=Input&Pref&{minimum?:number;inboundId?:string;id:string;ready:number;moving:boolean};
const distance=(a:Point,b:Point)=>111195*Math.hypot(a.lat-b.lat,(a.lng-b.lng)*Math.cos(a.lat*Math.PI/180));
// Keep only distances and timestamps for this visible session.
function departureProbe(){
  let at=0,near=0,progress=0,hits=0,previous=0;
  return (time:number,from:number,to:number,accuracy:number)=>{
    if(time-previous>60000||accuracy>50){at=hits=0}
    previous=time;
    if(accuracy>50)return false;
    if(from+accuracy<=150){at=time;near=to;hits=0;return false}
    if(!at||time-at>1800000||from-accuracy<250||near-to<200||to<160){
      hits=0;return false;
    }
    if(!hits)progress=time;
    hits++;
    return hits>=3&&time-progress>=30000;
  }
}
function refreshMs(leave:number,now:number,moving:boolean){
  const remaining=leave-now;
  return moving||remaining<=15*60000?60000:remaining<=3600000?180000:600000;
}
function Live({revision,count}:{revision:number;count:number}){
  const [auto,enableAuto]=useState(false);
  const [on,toggle]=useState(false),[status,show]=useState(""),[lines,list]=useState<string[]>([]);
  const sentRef=useRef(new Set<string>());
  const [notice,notify]=useState("");
  async function test(){
    try{
      if(!("Notification" in window)||await Notification.requestPermission()!=="granted")throw Error();
      const n=new Notification("Wayline · 测试提醒",{body:"点击确认本机已收到",tag:"wl-test"});
      notify("已请求通知，点击系统通知确认");
      n.onclick=()=>{notify("已确认本机收到");n.close()};
      n.onerror=()=>notify("系统未显示通知，请检查权限");
    }catch{notify("本机无法使用系统通知，仍可在页面内查看")}
  }
  useEffect(()=>{
    list([]);show("");
    if(!on)return;
    if(!navigator.geolocation){show("当前设备不支持定位");return}
    const controller=new AbortController(),signal=controller.signal;
    let fix:Point|undefined,stamp=0,inside=0,hits=0,watch:number|undefined,working=false;
    let polled=0;
    let queue:LiveLeg[]=[],last=0,anchor:Point|undefined,arriving=false,epoch=0;
    let probe=departureProbe(),interval=60000;
    const sent=sentRef.current;
    function alertOnce(key:string,msg:string){
      if(sent.has(key))return;
      sent.add(key);show(msg);
      try{if(window.Notification?.permission==="granted")new Notification("Wayline",{tag:key,body:msg})}catch{/* in-page status remains */}
    }
    async function post(body:object){
      const r=await fetch("/api/v7/watch",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),body:JSON.stringify({...body,revision})});
      if(!r.ok)throw Error();
      return r.json();
    }
    async function tick(){
      if(working||document.hidden||signal.aborted||arriving)return;
      polled=Date.now();working=true;
      const turn=epoch,valid=()=>turn===epoch&&!signal.aborted&&!document.hidden&&!arriving;
      try{
        const data=await post({action:"foreground"});
        if(!valid())return;
        const now=Date.now(),rows:LiveLeg[]=data.legs;
        if(rows[0]?.id!==queue[0]?.id){probe=departureProbe();inside=hits=last=0;list([])}
        queue=rows;
        if(!rows.length){show("今天暂无可跟踪路段");list([]);return}
        if(!fix||now-stamp>60000){last=0;show("等待精度 50 米以内的新定位");list([]);return}
        const origin=fix;
        if(last&&now-last<interval&&anchor&&distance(anchor,origin)<300)return;
        let cursor=now;
        const arrivals=new Map<string,number>();
        const result:string[]=[];
        for(const [i,w] of rows.entries()){
          if(!valid())return;
          const from=i?w.from:origin;
          const inbound=w.inboundId?arrivals.get(w.inboundId):undefined;
          const available=Math.max(now,w.moving?0:w.ready||0,!w.moving&&inbound?inbound+(w.minimum||0)*60000:0);
          const options=async(mode:LiveLeg["mode"])=>{
            const res=await fetch("/api/route",{method:"POST",signal:AbortSignal.any([signal,AbortSignal.timeout(16000)]),headers:{"Content-Type":"application/json"},body:JSON.stringify({places:[from,w.to],mode,departure:mode==="transit"?new Date(available).toISOString():undefined})});
            if(!res.ok)throw Error();
            const r=await res.json();
            if(r.source!=="amap"||r.mode!==mode||!Number.isFinite(r.duration)||r.duration<=0||!(Math.abs(Date.now()-r.observedAt)<300000))throw Error();
            return {mode,mins:Math.ceil(r.duration/60)+(mode==="driving"&&!w.moving?w.access:0)};
          };
          let best=await options(w.mode);
          if(!w.moving&&available+(best.mins+w.early+w.buffer)*60000>w.start&&valid()){
            try{const alt=await options(w.mode==="driving"?"transit":"driving");if(alt.mins<best.mins)best=alt}catch{/* retain verified original */}
          }
          if(!valid())return;
          const leave=w.start-(best.mins+w.early+w.buffer)*60000;
          if(!i)interval=refreshMs(leave,now,w.moving);
          cursor=(w.moving?available:Math.max(available,leave))+best.mins*60000;
          arrivals.set(w.id,cursor);
          const late=Math.ceil((cursor-w.start)/60000);
          const action=late>0?"预计晚到 "+late+" 分":w.moving?"途中":now>=leave?"现在出发":now>=leave-w.preparation*60000?"开始准备":"建议 "+time(leave)+" 出发";
          result.push(time(w.start)+" · "+(best.mode!==w.mode?"建议改乘":"")+labels[best.mode]+" "+best.mins+" 分 · "+action+" · 预计 "+time(cursor)+" 到");
          if(late>0||best.mode!==w.mode||(!w.moving&&now>=leave-w.preparation*60000))
            alertOnce(w.id+w.start+(late>0?"late":now>=leave?"go":best.mode),"第 "+(i+1)+" 段 · "+action+" · "+labels[best.mode]);
          list([...result]);
        }
        if(valid()){anchor=origin;last=now;show(time(now)+" 已重算 · 后续按计划起点估算")}
      }catch{if(valid()){queue=[];list([]);last=hits=inside=0;show("暂无法核对路况或日程，请检查登录与同步状态")}}
      finally{working=false}
    }
    function visibility(){
      epoch++;probe=departureProbe();polled=0;fix=undefined;last=stamp=hits=inside=0;queue=[];list([]);
      if(watch!==undefined)navigator.geolocation.clearWatch(watch);
      if(document.hidden||signal.aborted)return;
      show("等待定位");
      const current=epoch;
      watch=navigator.geolocation.watchPosition(({coords,timestamp})=>{
        if(current!==epoch||signal.aborted||timestamp<=stamp||Date.now()-timestamp>30000||timestamp>Date.now()+2000)return;
        if(!(coords.accuracy<=50)){probe=departureProbe();inside=hits=0;return}
        if(timestamp-stamp>60000)inside=hits=0;
        stamp=timestamp;
        const [lng,lat]=wgsToGcj(coords.longitude,coords.latitude);
        fix={lng,lat};
        if(!queue.length){if(Date.now()-polled>25000)void tick();return}
        const w=queue[0];
        const depart=auto&&!w.moving&&timestamp>=w.ready&&w.start>timestamp&&
          w.start-timestamp<=(w.travel+w.buffer+w.early+60)*60000&&
          probe(timestamp,distance(fix,w.from),distance(fix,w.to),coords.accuracy);
        if(!depart){
        if(distance(fix,w.to)+coords.accuracy>150||(!w.moving&&w.start-Date.now()>3600000)||(coords.speed??0)>2.5){hits=inside=0;return}
        inside||=timestamp;
        if(++hits<3||timestamp-inside<45000)return;
        }
        if(arriving)return;
        arriving=true;
        void post({action:"foreground"}).then(data=>{
          if(current!==epoch||data.legs[0]?.id!==w.id||signal.aborted||document.hidden)throw Error();
          if(depart&&(data.legs[0].ready>stamp||data.legs[0].moving))throw Error();
          return post({action:depart?"depart":"arrive",id:w.id});
        }).then(()=>{
          if(signal.aborted)return;
          alertOnce(w.id+w.start+(depart?"depart":"arrived"),(depart?"已识别出发":"已识别到达")+"，可在出行提醒里撤销");
          window.dispatchEvent(new Event("wayline-watch"));
        }).catch(()=>{arriving=false;hits=inside=0;show("随行状态未保存，请核对行程")});
      },e=>{if(current===epoch){probe=departureProbe();fix=undefined;hits=inside=0;show(e.code===1?"定位权限未开启":"定位暂时不可用")}},
      {enableHighAccuracy:true,maximumAge:0,timeout:30000});
    }
    visibility();
    const timer=setInterval(tick,30000);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener("visibilitychange",visibility);if(watch!==undefined)navigator.geolocation.clearWatch(watch)};
  },[on,revision,auto]);
  return <div className="v7-rule">
    <strong>本机随行</strong>
    <small>仅此页面可见时定位。当前位置经私人站交给高德算路，不保存轨迹。接近目的地并停留后自动标记到达。</small>
    <label><input type="checkbox" checked={auto} onChange={e=>enableAuto(e.target.checked)}/> 本次随行自动识别出发</label>
    <small>从起点附近持续向目的地移动后，停止本程出门提醒。页面可见时按出发时间每 1 至 10 分钟复算，途中约每分钟一次。</small>
    <button disabled={!on&&!count} onClick={()=>{if(on)enableAuto(false);toggle(!on)}}>{on?"停止随行":"开启随行"}</button>
    <button onClick={test}>测试本机通知</button>
    <small role="status">{notice}</small><small role="status">{status}</small>
    {lines.map((s,i)=><p key={i}>{s}</p>)}
  </div>
}

function Transfer({leg,report:r,now}:{leg:Leg;report:NonNullable<Leg["report"]>;now:number}){
  const [extra,setExtra]=useState(0);
  const ready=Math.max(now,r.ready||0);
  if(!r.travel||!r.leave||!r.start)return <p>{time(r.at)} 复核 · {r.msg}</p>;
  if(r.start<=now||now-r.at>90*60000)return <p>{time(r.at)} 的路线估算已过期，请重新查路。</p>;
  const departure=ready+extra*60000;
  const arrival=departure+r.travel*60000;
  const margin=Math.floor((r.start-arrival)/60000);
  const stamp=(n:number)=>local(n).slice(0,10)===local(now).slice(0,10)?time(n):local(n).slice(5,10)+" "+time(n);
  return <>
    <p>{time(r.at)} 复核 · {r.travel} 分钟{r.leave>=ready?" · 建议 "+stamp(r.leave)+" 出发":""}</p>
    {!!r.personal&&!r.msg&&<small>按同向行程另留 {r.personal} 分钟</small>}
    {r.msg&&!r.alternative&&<p>{r.msg}</p>}
    {r.msg&&r.alternative&&<details><summary>查看上次复核依据</summary><p>{r.msg}</p></details>}
    <label>从{ready>now?"散会时":"现在"}算起
      <select value={extra} onChange={e=>setExtra(Number(e.target.value))}>
        {[0,5,10,15,30].map(n=><option key={n} value={n}>{n?"再留 "+n+" 分钟":"立即出发"}</option>)}
      </select>
    </label>
    {r.alternative&&<p aria-live="polite">{labels[r.alternative.mode]}约 {r.alternative.travel} 分钟，{stamp(departure+r.alternative.travel*60000)} 到达 · {departure+r.alternative.travel*60000>r.start?"按这个时间出发也赶不上了":"最迟 "+stamp(r.start-r.alternative.travel*60000)+" 出发可准时到（不含早到和缓冲）"}</p>}
    <p aria-live="polite">按上次路程试算，{stamp(arrival)} 到达 · {margin<0?"晚到 "+(-margin)+" 分钟":margin<leg.early?"比早到目标晚 "+(leg.early-margin)+" 分钟":"距开始还有 "+margin+" 分钟"}</p>
  </>;
}
