import {openVault} from './storage.js';
import {createTravelServices} from '../upstream/server/travel-services.mjs';
import {mapSettings} from './personal-map.js';
import {leaveBy,signal,routeAllowance} from '../upstream/src/lib/mobilityV7.ts';
const minute=60000;
const day=n=>new Date(n+8*3600000).toISOString().slice(0,10);
const owner=env=>env.WAYLINE_PRIVATE_SYNC==='1'&&env.WAYLINE_MAP_OWNER?.trim().toLowerCase();
const coord=p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lng)&&p.lat>=18&&p.lat<=54&&p.lng>=73&&p.lng<=136;
const point=p=>({lat:p.lat,lng:p.lng});
const store=(env,key)=>openVault(env,'v7/'+key);
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const modes=['driving','transit','walking'];
const modeName={driving:'驾车',transit:'公交地铁',walking:'步行'};
const clock=n=>new Date(n+28800000).toISOString().slice(11,16);
const settings=b=>({early:b.early,preparation:b.preparation,buffer:b.buffer,access:b.access});
const valid=b=>modes.includes(b.mode)&&Object.values(settings(b)).every(x=>Number.isInteger(x)&&x>=0&&x<=180);
const scope=b=>b.mode+(b.repeat?':weekday':':single');
const maxLegs=16;
// Compare only confirmed door-to-door trips in the same duration band.
const band=w=>scope(w)+':'+(w.travel<=30?'short':w.travel<=60?'medium':'long');
function insights(samples){
  const result={};
  for(const key of new Set(samples.map(s=>s.key))){
    const recent=samples.filter(s=>s.key===key).slice(-5);
    const gaps=recent.map(s=>s.gap).sort((a,b)=>a-b);
    const median=gaps[Math.floor((gaps.length-1)/2)];
    result[key]={days:gaps.length,extra:gaps.length>=3&&median>=5?
      Math.min(30,Math.ceil(median/5)*5):0};
  }
  return result;
}
// Only confirmed anchors. No GPS fixes, location names or route traces in samples.
async function corridor(d,w){
  if(!d.routeSalt||!coord(w.from)||!coord(w.to))return null;
  const grid=p=>[Math.round(p.lat*1000),Math.round(p.lng*1000)];
  return hash(JSON.stringify([d.routeSalt,scope(w),grid(w.from),grid(w.to)]));
}
async function routeHistory(d,w){
  if(!d.paths?.length)return null;
  const key=await corridor(d,w);
  return key?insights(d.paths.filter(x=>x.key===key))[key]:null;
}
function forgetPaths(d){
  delete d.routeSalt;d.paths=[];
  for(const w of d.legs)if(w.report?.personal)delete w.report;
}
function state(d,now){
  // Migrate existing encrypted one-leg subscriptions without changing their scope.
  if(d.reviewDay!==day(now)){d.reviewDay=day(now);d.ignored=[];d.notified=[]}
  if(!d.legs){
    d.legs=d.watch?[{...d.watch,id:'original',skip:d.skip,report:d.report,sent:d.sent,sentDay:d.sentDay}]:[];
    for(const k of ['watch','skip','report','sent','sentDay'])delete d[k];
  }
  d.legs=d.legs.filter(w=>now<w.expires+(w.repeat?0:90*minute));
  d.paths=d.calibration&&d.routeSalt?(d.paths||[]).filter(x=>now-x.at<30*86400000):[];
  d.samples=d.calibration?(d.samples||[]).filter(x=>now-x.at<30*86400000):[];
  for(const w of d.legs){
    if(w.handoff&&day(w.handoff.at)!==day(now))delete w.handoff;
    if(!d.calibration||w.departed!==day(now))delete w.leftAt;
    if(!d.calibration||w.done!==day(now))delete w.elapsed;
  }
  d.prefs??={};d.patterns??={};
  for(const k of Object.keys(d.patterns))if(now-d.patterns[k].at>30*86400000)delete d.patterns[k];
  return d;
}
// On-demand, owner-only. Never persist event labels or assume the user is at a venue.
async function review(d,snapshot,now){
  const feed=snapshot.current;
  if(!feed||feed.updated===snapshot.dismissed||!(feed.expires>now&&feed.updated<=now&&now-feed.updated<120*minute))return null;
  const rows=feed.rows.filter(r=>!r.allDay&&day(Date.parse(r.start))===day(now)&&Date.parse(r.end)>now)
    .sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  const clean=s=>s.normalize("NFKC").toLowerCase().replace(/\s/g,"");
  const physical=r=>r.source==="calendar"&&clean(r.location)&&Date.parse(r.end)>Date.parse(r.start)&&
    !/https?:|线上|在线会议|远程|视频会议|电话会议|腾讯会议|飞书会议|zoom|teams\b|google meet|待定|取消|酒店入住|退房|航班|火车票|高铁票|\bvirtual\b|\bonline\b/i.test(r.title+" "+r.location);
  const reserve=d.reserve||30;
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],opening=Date.parse(a.start),end=Date.parse(a.end),start=Date.parse(b.start);
    if(!physical(a)||!physical(b)||start<=now||clean(a.location)===clean(b.location)||
      (coord(a)&&coord(b)&&a.lng===b.lng&&a.lat===b.lat)||start-end>=reserve*minute)continue;
    if(d.legs.some(w=>(w.station??w.goal?.opening??w.start)===start||
      (w.repeat&&occurrence(w,now,null)===start)))continue;
    const id=await hash(JSON.stringify([a.title,a.start,a.end,a.location,b.title,b.start,b.location]));
    if(d.ignored.includes(id))continue;
    const gap=Math.floor((start-end)/minute),leave=start-reserve*minute;
    const advice=leave<=opening?'按预留时间，两场无法兼顾':leave<=now?'已过预留时间，请核对下一场':clock(leave)+' 前离开上一场';
    return {id,opening,end,start,gap,reserve,leave,advice,from:a.location,to:b.location,
      until:Math.min(feed.expires,feed.updated+120*minute,end,start)};
  }
  return null;
}
async function view(d,cue=null){
  const legs=d.legs.map(({scheduledEnd,ready,autoRescue,switched,id,start,goal,important,hotelIn,hotelOut,station,handoff,repeat,mode,report,skip,paused,done,departed,changed,elapsed,travel,minimum,match,expires,early,buffer,access,preparation})=>
    ({notBefore:!repeat&&ready?ready:undefined,earlyExit:scheduledEnd?ready:undefined,autoRescue,switched,id,start,goal,important,hotelIn,hotelOut,station,stayUntil:handoff?handoff.at+minimum*minute:undefined,repeat,mode,report,skip,paused,done,departed,changed,elapsed,travel,minimum,linked:!!match,expires,early,buffer,access,preparation}));
  if(d.paths.length)await Promise.all(legs.map(async (leg,i)=>{
    const history=await routeHistory(d,d.legs[i]);
    if(history)leg.history=history;
  }));
  return {deadline:d.deadline?.hint,cue,ignored:d.ignored.length,reserve:d.reserve||0,revision:d.revision||0,checked:d.checked,summary:d.summary,active:legs[0]||null,legs,
    report:legs[0]?.report,skip:legs[0]?.skip,learning:!!d.learning,brief:d.brief!==false,
    routeMemory:!!d.routeSalt,routeCount:d.paths.length,calibration:!!d.calibration,insights:insights(d.samples),
    prefs:d.prefs,candidates:Object.fromEntries(Object.entries(d.patterns).filter(([,x])=>x.count>=3))};
}
function learn(d,w,now){
  if(!d.learning)return;
  const k=scope(w),x=settings(w),prev=d.patterns[k];
  if(d.prefs[k])return;
  const same=prev&&Object.keys(x).every(f=>prev[f]===x[f]);
  d.patterns[k]={...x,count:same?prev.count+Number(prev.date!==day(now)):1,date:day(now),at:now};
}
// Resolve only an unambiguous, time-only update. Keep the confirmed anchor intact.
async function indexFeed(rows){
  const index=new Map();
  for(const [key,row] of await Promise.all(rows.map(async r=>[await hash(JSON.stringify([r.title,r.start,r.location])),r]))){
    index.set(key,index.has(key)?null:row);
  }
  return index;
}
// Keep the original calendar identity separate from the chosen arrival deadline.
function currentGoal(w,row){
  const g=w.goal;
  return row?.source==='calendar'&&!row.allDay&&Date.parse(row.start)===g.opening&&Date.parse(row.end)===g.end;
}
function goalLabel(w){
  if(w.hotelIn)return ' 到店';
  if(w.station)return ' 到站（'+clock(w.station)+' 班次）';
  if(w.important)return w.goal?.kind==='duration'?' 重要到场，至少参加 '+Math.floor((w.goal.end-w.start)/minute)+' 分钟':w.goal?' 重要环节':' 重要到场';
  return !w.goal?' 到场':w.goal.kind==='moment'?' 关键环节':' 到场，至少参加 '+Math.floor((w.goal.end-w.start)/minute)+' 分钟';
}
function resolveReady(w,date,index){
  if(w.repeat&&day(w.start)!==date)return 0;
  if(w.match&&!index.get(w.match))return null;
  const dest=index.get(w.match);
  if(w.station&&(dest?.allDay||Date.parse(dest?.start)!==w.station))return null;
  if(w.hotelIn&&(Date.parse(dest?.end)!==w.hotelIn||day(Date.parse(dest.start))!==day(w.start)||Date.parse(dest.start)>w.start))return null;
  if(w.goal&&!currentGoal(w,index.get(w.match)))return null;
  if(!w.previous)return w.ready||0;
  const prior=index.get(w.previous);
  const end=Date.parse(prior?.end);
  if(w.scheduledEnd)return prior?.source==='calendar'&&!prior.allDay&&dest?.source==='calendar'&&
    end===w.scheduledEnd&&Date.parse(prior.start)<w.ready&&w.ready<end?w.ready:null;
  if(w.hotelOut)return end===w.hotelOut&&day(w.ready)===day(w.start)&&
    day(Date.parse(prior.start)+86400000)===day(w.ready)?w.ready:null;
  return prior&&!prior.allDay&&Number.isFinite(end)&&end>=Date.parse(prior.start)?end:null;
}
async function estimate(service,w,mode,departure,now){
  const route=await service.route({places:[w.from,w.to],mode,
    ...(mode==='transit'?{departure:new Date(departure).toISOString()}:{})});
  if(route.source!=='amap'||route.mode!==mode||!Number.isFinite(route.duration)||route.duration<=0||
    !Number.isFinite(route.observedAt)||Math.abs(now-route.observedAt)>300000)throw Error('stale');
  return {travel:Math.ceil(route.duration/60)+w.access,observed:route.observedAt};
}
// Single-use delegation. Switch reminder calculations only, never book transport.
async function tryRescue(d,w,service,mode,alt,available,now,late){
  const pref=d.prefs[mode+':single'];
  const original={mode:w.mode,travel:w.travel,...settings(w)};
  const candidate={...original,mode};
  if(pref&&!pref.paused){
    for(const k of ['access','early','buffer','preparation'])candidate[k]=Math.max(candidate[k],pref[k]||0);
  }
  candidate.travel=alt.travel+candidate.access-w.access;
  const history=await routeHistory(d,{...w,...candidate});
  const personal=routeAllowance(history,candidate.buffer);
  const plan=leaveBy({...candidate,buffer:candidate.buffer+personal,start:w.start,available,now,delay:0});
  if(!plan||candidate.travel>720||plan.leave<available||plan.prepare<=Date.now())return;
  let observed=alt.observed;
  if(mode==='transit'){
    // Verify the actual departure slot, not just the earliest possible train.
    let check;
    try{check=await estimate(service,{...w,...candidate},mode,plan.leave,now)}catch{return}
    if(check.travel>candidate.travel)return;
    observed=check.observed;
  }
  if(plan.prepare<=Date.now()||Math.abs(Date.now()-observed)>300000)return;
  const text='原定'+modeName[w.mode]+'预计晚到 '+late+' 分钟，已按授权调整本程提醒。'+
    clock(plan.prepare)+' 准备，预计 '+clock(plan.arrival)+' 到达。未叫车或购票';
  Object.assign(w,candidate,{autoRescue:false,switched:{original,at:now,late},sent:[]});
  delete w.rescue;delete w.lastAlertLeave;delete w.lastTransferArrival;
  return {text,report:{start:w.start,at:now,travel:w.travel,personal,observed,ready:available,
    prepare:plan.prepare,leave:plan.leave,arrival:plan.arrival}};
}
export async function configure(req,env,id,json,fail){
  if(!owner(env))return fail(403,'未开启个人同步');
  const vault=await store(env,await hash(owner(env))),d=vault.data;
  if(d.id&&d.id!==id)return fail(403,'当前账号不匹配');
  state(d,Date.now());
  const currentReview=async()=>{
    const snapshot=(await openVault(env,'sync/'+await hash(owner(env)))).data,now=Date.now();
    if(d.deadline&&(d.deadline.source!==snapshot.current?.updated||snapshot.dismissed===d.deadline.source||
      d.deadline.hint.until<=now||d.deadline.hint.at>now))delete d.deadline;
    return review(d,snapshot,now);
  };
  if(req.method==='GET')return json(await view(d,await currentReview()));
  if(req.method!=='POST'||Number(req.headers.get('content-length'))>32768)return fail(400,'操作无效');
  const b=await req.json(),now=Date.now();
  if(!b||typeof b!=="object")return fail(400,"无效操作");
  if(b.revision!==(d.revision||0))return fail(409,'请刷新后重试');
  const bad=()=>fail(400,'请核对时间、地点或选择的规则');
  if(b.action==='routeHistory'){
    if(!d.calibration||!d.routeSalt||!coord(b.from)||!coord(b.to)||!modes.includes(b.mode)||typeof b.repeat!=='boolean')return bad();
    return json({history:await routeHistory(d,b)??null});
  }
  if(b.action==='routeProfiles'){
    // Return only aggregate evidence for the requested single-trip directions, never route keys.
    if(!d.calibration||!d.routeSalt||!Array.isArray(b.pairs)||!b.pairs.length||b.pairs.length>maxLegs||
      b.pairs.some(x=>!coord(x?.from)||!coord(x?.to)))return bad();
    const profiles=await Promise.all(b.pairs.map(async ({from,to})=>{
      const lookup=mode=>routeHistory(d,{from,to,mode,repeat:false})??null;
      const [transit,driving]=await Promise.all([lookup('transit'),lookup('driving')]);
      return {transit:transit??null,driving:driving??null};
    }));
    return json({profiles});
  }
  if(b.action==='foreground'){
    const date=day(now),legs=[];
    const feedData=(await openVault(env,'sync/'+await hash(owner(env)))).data;
    const feed=feedData.current;
    const fresh=feed&&feed.updated!==feedData.dismissed&&feed.expires>now&&now-feed.updated<2*3600000;
    const matches=await indexFeed(fresh?feed.rows:[]);
    for(const w of d.legs){
      const start=occurrence(w,now-90*minute,w.skip) || occurrence(w,now,w.skip);
      if(!start||day(start)!==date||w.paused||w.done===date||w.skip===date||w.changed||now>=start+90*minute)continue;
      const ready=resolveReady(w,date,matches);
      if(ready===null)
        return fail(409,'日程变更或来源过期，请重新同步');
      legs.push({id:w.id,start,mode:w.mode,from:w.from,to:w.to,history:await routeHistory(d,w),
        ready:w.handoff?Math.max(ready,w.handoff.at+w.minimum*minute):ready,
        minimum:w.minimum||0,inboundId:w.previous?d.legs.find(prev=>!prev.repeat&&prev.match===w.previous)?.id:undefined,moving:w.departed===date,travel:w.travel,...settings(w)});
    }
    return json({legs:legs.sort((a,b)=>a.start-b.start)});
  }
  if(b.action==='start'||b.action==='batch'){
    const list=b.action==='batch'?b.legs:[b];
    if(!Array.isArray(list)||!list.length||list.length+d.legs.length>maxLegs)return bad();
    let sources;
    if(list.some(l=>l?.goal!=null||(b.action==='batch'&&(l?.match||l?.previous)))){
      const data=(await openVault(env,'sync/'+await hash(owner(env)))).data,feed=data.current;
      if(!feed||feed.updated===data.dismissed||feed.expires<=now||now-feed.updated>=2*3600000)return fail(409,'请先同步日历');
      sources=await indexFeed(feed.rows);
    }
    for(const leg of list){
      if(!leg||!valid(leg)||!coord(leg.from)||!coord(leg.to)||!Number.isSafeInteger(leg.start)||leg.start<=now||
        leg.start>now+7*86400000||!Number.isInteger(leg.travel)||leg.travel<1||leg.travel>720||
        (leg.minimum!=null&&(!Number.isInteger(leg.minimum)||leg.minimum<0||leg.minimum>180||
          (leg.minimum>0&&(!leg.previous||leg.repeat))))||
        (leg.match!=null&&(typeof leg.match!=='string'||leg.match.length>1600))||
        (leg.previous!=null&&(typeof leg.previous!=='string'||leg.previous.length>1600))||
        (leg.previous&&!Number.isSafeInteger(leg.ready))||
        (leg.ready!=null&&(!Number.isSafeInteger(leg.ready)||leg.ready>leg.start)))return bad();
      const repeat=leg.repeat===true;
      if(leg.important!==undefined&&(typeof leg.important!=='boolean'||(leg.important&&(b.action!=='batch'||repeat||!leg.match))))return bad();
      const match=leg.match?await hash(leg.match):null;
      let goal;
      if(leg.goal!=null){
        const {kind,opening,end,target}=leg.goal;
        if(repeat||!match||!['duration','moment'].includes(kind)||![opening,end,target].every(Number.isSafeInteger)||
          target!==leg.start||opening>=target||target>=end||day(opening)!==day(end-1)||end-opening>1440*minute)return bad();
        goal={kind,opening,end,target};
        if(!currentGoal({goal},sources.get(match)))return fail(409,'活动时间已变，请重新确认');
      }
      if(match&&d.legs.some(w=>w.match===match&&(goal||w.goal)))return fail(409,'同一活动已有提醒');
      if(d.legs.some(w=>w.start===leg.start||((repeat||w.repeat)&&clock(w.start)===clock(leg.start))))return fail(409,'同一到场时间已有规则，请先核对');
      const w={id:crypto.randomUUID(),from:point(leg.from),to:point(leg.to),start:leg.start,repeat,mode:leg.mode,
        ...settings(leg),travel:leg.travel,match,goal,important:leg.important===true,
        minimum:leg.minimum||0,previous:leg.previous?await hash(leg.previous):null,ready:leg.ready||0,
        expires:repeat?now+30*86400000:leg.start};
      for(const k of ['hotelIn','hotelOut','station']){
        if(leg[k]===undefined)continue;
        if(b.action!=='batch'||repeat||!Number.isSafeInteger(leg[k])||leg[k]<=0||!(k==='hotelOut'?w.previous:w.match))return bad();
        w[k]=leg[k];
      }
      if(b.action==='batch'&&leg.allowance!==undefined){
        const expected=routeAllowance(await routeHistory(d,w),w.buffer);
        if(leg.allowance!==expected||Math.max(now,w.ready)>w.start-(w.travel+w.early+w.buffer+expected)*minute)
          return fail(409,'路线记录或剩余时间已变化，请重新核对');
      }
      if(leg.scheduledEnd!==undefined){
        if(b.action!=='batch'||repeat||!w.previous||!w.match||w.minimum||w.hotelIn||w.hotelOut||w.station||
          !Number.isSafeInteger(leg.scheduledEnd)||w.ready<=now||w.ready>w.start-(w.travel+w.early+w.buffer)*minute||
          d.legs.some(x=>x.match===w.previous&&(x.goal||x.important||x.start>=w.ready)))return bad();
        w.scheduledEnd=leg.scheduledEnd;
      }
      if(w.hotelIn&&(w.goal||w.station||w.hotelOut||w.start>=w.hotelIn))return bad();
      if(w.station&&(w.goal||![30,45,60,90,120,150,180].includes((w.station-w.start)/minute)||day(w.station)!==day(w.start)))return bad();
      if(b.action==='batch'&&(w.match||w.previous)){
        const event=sources.get(w.match);
        if((w.match&&(!event||(!w.hotelIn&&(event.allDay||Date.parse(event.start)!==(w.station??goal?.opening??w.start)))))||
            resolveReady(w,day(w.start),sources)!==w.ready)
          return fail(409,'日程已变化，请重新安排转场');
      }
      d.legs.push(w);learn(d,w,now);
    }
    d.legs.sort((a,b)=>a.start-b.start);
  }else if(['remember','forget','suspend','enable','reject','confirm'].includes(b.action)){
    if(!modes.includes(b.mode)||typeof b.repeat!=='boolean')return bad();
    const k=scope(b),candidate=d.patterns[k],pref=d.prefs[k];
    if(b.action==='remember'||b.action==='confirm'){
      if(b.action==='remember'?!valid(b):!(candidate?.count>=3))return bad();
      d.prefs[k]={...settings(b.action==='remember'?b:candidate),at:now,basis:b.action==='remember'?'本人设置':'本人确认 · '+candidate.count+' 天相同设置'};
    }else if(b.action==='forget')delete d.prefs[k];
    else if(b.action!=='reject'){
      if(!pref)return bad();
      pref.paused=b.action==='suspend';
    }
    delete d.patterns[k];
  }else if(b.action==='reserve'){
    if(![0,15,30,45,60,90].includes(b.minutes))return bad();
    d.reserve=b.minutes;
  }else if(b.action==='ignoreGap'){
    const cue=await currentReview();
    if(!cue||cue.id!==b.id)return fail(409,'日程已变化');
    d.ignored.push(cue.id);
  }else if(b.action==='restoreGaps'){
    d.ignored=[];
  }else if(b.action==='learning'||b.action==='brief'){
    if(typeof b.enabled!=='boolean')return bad();
    d[b.action]=b.enabled;
    if(!d.learning)d.patterns={};
  }else if(b.action==='routeMemory'){
    if(!d.calibration||typeof b.enabled!=='boolean')return bad();
    if(b.enabled)d.routeSalt??=crypto.randomUUID();
    else forgetPaths(d);
  }else if(b.action==='calibration'){
    if(typeof b.enabled!=='boolean')return bad();
    d.calibration=b.enabled;
    if(!b.enabled){
      forgetPaths(d);d.samples=[];
      for(const w of d.legs){delete w.leftAt;delete w.elapsed}
    }
  }else if(b.action==='clearSamples'){
    if(!d.samples.some(x=>x.key===b.key))return bad();
    d.samples=d.samples.filter(x=>x.key!==b.key);
    d.paths=d.paths.filter(x=>x.group!==b.key);
    for(const w of d.legs)if(w.report?.personal)delete w.report;
  }else if(['pauseAll','resumeAll'].includes(b.action)){
    for(const w of d.legs)if(!w.changed){w.paused=b.action==='pauseAll';delete w.report;if(w.paused)delete w.handoff}
  }else{
    const w=b.id?d.legs.find(x=>x.id===b.id):d.legs.length===1?d.legs[0]:null;
    if(!w)return bad();
    if(['stop','pause'].includes(b.action)){
      for(const next of d.legs)if(next.handoff?.id===w.id){delete next.handoff;delete next.report}
    }
    if(b.action==='forgetDirection'){
      const key=await corridor(d,w);
      if(!b.id||!key||!d.paths.some(s=>s.key===key))return bad();
      d.paths=d.paths.filter(s=>s.key!==key);
      for(const leg of d.legs)if(await corridor(d,leg)===key)delete leg.report;
    }else if(b.action==='autoRescue'||b.action==='restoreMode'){
      if(!b.id||w.repeat||w.mode==='walking'||w.changed||w.start<=now||w.done===day(now)||w.departed===day(now))return bad();
      if(b.action==='autoRescue'){
        if(typeof b.enabled!=='boolean'||w.switched||(b.enabled&&w.paused))return bad();
        w.autoRescue=b.enabled;
      }else{
        if(!w.switched)return bad();
        Object.assign(w,w.switched.original);
        delete w.switched;delete w.rescue;
        w.sent=[];delete w.lastTransferArrival;delete w.lastAlertLeave;
        for(const next of d.legs)if(w.match&&next.previous===w.match)delete next.report;
      }
    }else if(b.action==='restoreEnd'){
      if(!w.scheduledEnd||w.changed||w.start<=now||w.departed===day(now)||w.done===day(now))return bad();
      w.ready=w.scheduledEnd;delete w.scheduledEnd;
      w.sent=[];delete w.lastTransferArrival;delete w.lastAlertLeave;delete w.rescue;
      for(const next of d.legs)if(w.match&&next.previous===w.match)delete next.report;
    }else if(b.action==='countTrip'||b.action==='ignoreTrip'){
      if(!d.calibration||w.done!==day(now)||!w.elapsed)return bad();
      if(b.action==='countTrip'){
        const key=band(w),date=day(now);
        d.samples=d.samples.filter(x=>x.key!==key||x.date!==date);
        const route=await corridor(d,w);
        if(route){
          const others=d.paths.filter(x=>x.key!==route);
          const recent=d.paths.filter(x=>x.key===route&&x.date!==date).slice(-4);
          d.paths=[...others,...recent,{key:route,group:key,date,at:Date.parse(date+'T00:00:00+08:00'),id:w.id,gap:w.elapsed-w.travel}].slice(-100);
        }
        d.samples.push({key,date,at:Date.parse(date+'T00:00:00+08:00'),id:w.id,gap:w.elapsed-w.travel});
        d.samples=d.samples.filter(x=>x.key!==key||d.samples.filter(y=>y.key===key).slice(-5).includes(x));
      }
      delete w.elapsed;
    }else if(b.action==='stop')d.legs=d.legs.filter(x=>x!==w);
    else if(b.action==='pause'||b.action==='resume'){if(w.changed)return bad();w.paused=b.action==='pause';}
    else if(b.action==='skip'&&w.repeat)w.skip=day(now);
    else if(['depart','arrive','undo'].includes(b.action)){
      const active=occurrence(w,now,null)||occurrence(w,now-90*minute,null);
      if(!active||day(active)!==day(now)||w.paused||w.skip===day(now))return bad();
      if(b.action!=='undo'&&w.done===day(now))return bad();
      if(b.action==='undo'){
        for(const next of d.legs)if(next.handoff?.id===w.id){delete next.handoff;delete next.report}
        d.paths=d.paths.filter(x=>x.id!==w.id||x.date!==day(now));
        for(const leg of d.legs)if(leg.report?.personal)delete leg.report;
        d.samples=d.samples.filter(x=>x.id!==w.id||x.date!==day(now));
        delete w.elapsed;delete w.leftAt;
      }else if(d.calibration){
        if(b.action==='depart')w.leftAt??=now;
        else if(w.leftAt){
          const elapsed=Math.round((now-w.leftAt)/minute);
          if(elapsed>=2&&elapsed<=720)w.elapsed=elapsed;
          delete w.leftAt;
        }
      }
      if(b.action==='arrive'&&!w.repeat&&w.match){
        for(const next of d.legs){
          if(next.previous!==w.match||!next.minimum||next.start<=now||next.start<=w.start||
            next.repeat||day(next.start)!==day(now)||next.paused||next.changed||next.done===day(now)||next.departed===day(now))continue;
          next.handoff={id:w.id,at:now};
          delete next.report;
        }
      }
      w.done=b.action==='arrive'?day(now):null;w.departed=b.action==='depart'?day(now):null;
    }else return bad();
    if(b.action!=='autoRescue')delete w.report;
  }
  delete d.deadline;
  d.id=id;d.revision=(d.revision||0)+1;
  const cue=await currentReview();
  await vault.save();return json(await view(d,cue));
}
export function occurrence(w,now,skip){
  if(!w||now>=w.expires||skip===day(now))return null;
  if(!w.repeat)return w.start>now?w.start:null;
  const date=day(now),weekday=new Date(now+8*3600000).getUTCDay();
  if(weekday===0||weekday===6||date<day(w.start))return null;
  const start=Date.parse(date+'T00:00:00+08:00')+(w.start+8*3600000)%86400000;
  return start>now?start:null;
}
// Work backwards from the protected arrival. Only fresh, uniquely linked
// calendar transfers can support this conditional suggestion. No route changes.
function journeyDeadline(d,index,now,feed){
  const date=day(now);
  const valid=w=>w&&!w.repeat&&!w.paused&&!w.changed&&!w.handoff&&!w.hotelIn&&!w.hotelOut&&
    w.done!==date&&w.skip!==date&&w.departed!==date&&w.start>now&&day(w.start)===date&&
    w.report?.at===d.checked&&w.report.start===w.start&&w.report.travel>0&&w.report.observed<=now&&
    now-w.report.observed<5*minute&&w.report.leave>now&&!w.report.alternative&&w.switched?.at!==d.checked;
  const roundDown=n=>Math.floor(n/minute)*minute;
  function trace(target){
    if(!valid(target)||!(target.important||target.station||target.goal)||!target.previous||
      target.report.ready<=target.report.leave)return;
    const dest=index.get(target.match);
    if(!dest||dest.allDay||!dest.location?.trim()||Date.parse(dest.start)!==(target.station??target.goal?.opening??target.start))return;
    let next=target,leave=roundDown(target.report.leave);
    const path=[target],stops=[];
    while(next.previous){
      const row=index.get(next.previous);
      if(row?.source!=='calendar'||row.allDay||!row.location?.trim()||
        !Number.isFinite(Date.parse(row.start))||day(Date.parse(row.start))!==date||Date.parse(row.start)>=leave||
        !(Date.parse(row.end)>Date.parse(row.start)))return;
      const incoming=d.legs.filter(w=>w.match===next.previous);
      if(!incoming.length){
        // Without an upstream route we cannot imply an arrival or a minimum stay.
        if(next.minimum)return;
        break;
      }
      const prior=incoming[0];
      if(incoming.length!==1||d.legs.filter(w=>w.previous===next.previous).length!==1||
        !valid(prior)||prior.station||prior.start>=next.start||!coord(prior.to)||!coord(next.from)||
        prior.to.lat!==next.from.lat||prior.to.lng!==next.from.lng||
        (prior.goal?.opening??prior.start)!==Date.parse(row.start))return;
      // An earlier arrival before opening cannot buy extra time at the venue.
      const minimum=Math.max(next.minimum||0,prior.goal?.kind==='duration'?(prior.goal.end-prior.start)/minute:0);
      if(!minimum||leave<Date.parse(row.start)+minimum*minute||
        (prior.goal?.kind==='moment'&&leave<=prior.start))return;
      const latest=roundDown(Math.min(prior.report.leave,leave-(minimum+prior.report.travel+prior.buffer+(prior.report.personal||0))*minute));
      if(latest<=now||day(latest)!==date)return;
      stops.unshift({leave,minimum,opening:Date.parse(row.start)});
      leave=latest;path.unshift(prior);next=prior;
      if(leave>=prior.report.ready)break;
    }
    if(path.length<2||leave-next.preparation*minute<=now)return;
    const shortfall=Math.ceil((Math.max(next.report.ready,next.report.leave)-leave)/minute);
    if(shortfall<=0)return;
    const prepare=leave-next.preparation*minute;
    const until=Math.min(feed.expires,feed.updated+120*minute,prepare,...path.map(w=>w.report.observed+5*minute));
    if(until<=now)return;
    const targetLabel=clock(target.start)+goalLabel(target);
    const action='若能提前 '+shortfall+' 分钟，'+clock(leave)+' 前'+(leave<next.report.ready?'离场':'出发');
    const detail='为赶上 '+targetLabel+'，按本次估算，'+(next.preparation?clock(prepare)+' 开始准备。':'')+
      stops.map(s=>clock(s.opening)+' 这场至少留 '+s.minimum+' 分钟，'+clock(s.leave)+' 前走').join('。')+
      (path.some(w=>w.mode==='transit')?'。提前走需重新核对班次。':'。请核对能否调整。');
    return {path,hint:{id:next.id,targetId:target.id,at:now,until,leave,target:target.start,count:path.length,shortfall,action,detail}};
  }
  return d.legs.map(trace).filter(Boolean).sort((a,b)=>a.hint.leave-b.hint.leave||a.hint.target-b.hint.target)[0];
}
export async function pulse(req,env,json,fail){
  if(!owner(env)||req.method!=='POST'||['origin','sec-fetch-site','oai-authenticated-user-id','oai-authenticated-user-email'].some(k=>req.headers.has(k))||
    !(Number(req.headers.get('content-length'))>0&&Number(req.headers.get('content-length'))<1024))return fail(403,'仅限私人后台');
  const b=await req.json();
  if(b.owner!==owner(env))return fail(403,'账号不匹配');
  const key=await hash(owner(env)),v=await store(env,key),d=v.data;
  const now=Date.now(),date=day(now),hour=new Date(now+28800000).getUTCHours();
  state(d,now);
  const enabled=w=>!w.paused&&w.done!==date&&w.departed!==date&&w.skip!==date;
  const receipt=()=>({checked:d.checked??null,revision:d.revision||0,active:d.legs.some(w=>enabled(w)&&!!occurrence(w,now,w.skip)),
    due:d.legs.some(w=>{const start=occurrence(w,now,w.skip);return enabled(w)&&start&&start-now<=(Math.max(w.travel,w.report?.travel||0)+w.early+w.buffer+w.preparation+120)*minute}),
    brief:d.brief!==false,features:['day-queue','confirmed-memory','brief-control','transfer-recovery','confirmed-trip-feedback','route-aware-check','linked-day-plan','visit-goals','intent-recovery','day-draft','day-intent','protected-handoff','unified-journey','overnight','proactive-review','one-leg-rescue','journey-deadline','route-informed-plan'],tracked:d.legs.length});
  if(b.action==='receipt')return json(receipt());
  if(b.action!=='check')return fail(400,'无效操作');
  if(now-d.checked<60000)return json({...receipt(),alerts:[]});
  const snapshot=(await openVault(env,'sync/'+key)).data;
  const feed=snapshot.current;
  const fresh=!!feed&&feed.updated!==snapshot.dismissed&&feed.expires>now&&now-feed.updated<2*3600000;
  const rows=fresh?feed.rows.filter(r=>!r.allDay&&day(Date.parse(r.start))===date&&Date.parse(r.end)>now).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)):[];
  const matches=await indexFeed(fresh?feed.rows:[]);
  const alerts=[],urgent=[],legAlerts=new Map();
  d.checked=now;d.summary={date,fresh,count:rows.length,first:rows[0]?.start};
  const tasks=d.legs.map(w=>({w,start:occurrence(w,now,w.skip)})).sort((a,b)=>a.start-b.start);
  let service,reviewed=0,alternatives=0;
  const delegated=new Set(tasks.filter(({w,start})=>w.autoRescue&&enabled(w)&&start&&day(start)===date&&
    start-now<=(Math.max(w.travel,w.report?.travel||0)+w.early+w.buffer+w.preparation+120)*minute).map(({w})=>w.id));
  const morning=fresh&&d.brief!==false&&hour>=7&&hour<9&&rows.length>0&&d.morning!==date;
  const arrivals=new Map();
  let tightest;
  for(const {w,start} of tasks){
    if(!start||!enabled(w)){delete w.report;continue}
    delegated.delete(w.id);
    const near=start-now<=(Math.max(w.travel,w.report?.travel||0)+w.early+w.buffer+w.preparation+120)*minute;
    if(day(start)!==date&&!near){delete w.report;continue}
    const linked=(w.match||w.previous)&&(!w.repeat||day(w.start)===date);
    let msg='',report={start,at:now},reason='';
    let rescueNotice;
    const original=resolveReady(w,date,matches);
    // Only chain confirmed legs sharing a unique source event, never adjacent timestamps.
    const inbound=w.handoff?.at??(w.previous&&arrivals.get(w.previous));
    const ready=original!==null&&inbound?Math.max(original,inbound+(w.minimum||0)*minute):original;
    const carried=ready!==null&&ready>original;
    const history=fresh?await routeHistory(d,w):null;
    const learned=history?.extra||0;
    const plannedTravel=w.travel+learned;
    const gap=ready>now?Math.floor((start-ready)/minute):Infinity;
    if(linked&&(!fresh||ready===null)){
      if(!fresh){msg='来源过期，请先核对安排';reason='source'}
      else{
        msg='日程有变，已暂停，请核对后重新添加';reason='change';
        if(w.repeat)w.skip=date;else {w.paused=true;w.changed=true}
        d.revision=(d.revision||0)+1;
      }
    }else if(ready>=start){
      reason='overlap';
      msg='最早 '+clock(ready)+' 才能走，已与下一程冲突，请调整安排';
    }else if(!near&&gap<plannedTravel){
      const shortfall=(gap<w.travel?w.travel:plannedTravel)-gap;
      reason='planned-conflict';
      report={...report,ready,shortfall,personal:learned};
      msg=learned&&gap>=w.travel
        ?'两场相隔 '+gap+' 分钟，原估 '+w.travel+' 分钟。参考同向行程，建议在 '+clock(start-plannedTravel*minute)+' 前离场，比计划早 '+shortfall+' 分钟'
        :'两场之间只有 '+gap+' 分钟，按确认时的 '+w.travel+' 分钟路程，还差 '+shortfall+' 分钟，请提前协调';
    }else if(!near&&!(hour>=7&&hour<9&&day(start)===date&&reviewed===0)){
      // Keep routine slack out of alerts. Surface just the tightest handoff in the briefing.
      if(morning&&day(start)===date&&Number.isFinite(gap)){
        const cushion=Math.max(learned,w.buffer);
        const slack=gap-w.travel-w.early-cushion;
        if(slack<=10&&(!tightest||slack<tightest.slack)){
          const leave=start-(w.travel+w.early+cushion)*minute;
          tightest={slack,text:clock(start)+' 这一程，按计划用时'+(learned>w.buffer?'与同向记录':'')+
            (slack<0?(w.scheduledEnd?'，想留够时间需比原定离场早 ':'，想留够时间需比上一场结束早 ')+(-slack)+' 分钟走':'，两场间只多出 '+slack+' 分钟')+
            '，建议 '+clock(leave)+' 前离场。'};
        }
      }
      if(w.match&&!w.repeat&&matches.get(w.match)&&Date.parse(matches.get(w.match).start)===(w.goal?.opening??start))
        arrivals.set(w.match,Math.max(start,Math.max(now,ready)+plannedTravel*minute));
      delete w.report;continue;
    }else try{
      if(!service){
        const map=await mapSettings(env,d.id,true);
        if(!map.route)throw Error('unavailable');
        service=createTravelServices({amapKey:map.route,minRequestIntervalMs:500});
      }
      reviewed++;
      const available=Math.max(now,ready);
      const {travel,observed}=await estimate(service,w,w.mode,available,now);

      // Never count the same slowdown twice or weaken the confirmed safety margin.
      const personal=routeAllowance(history,w.buffer,travel-w.travel);
      const p=leaveBy({...w,buffer:w.buffer+personal,start,now,available,travel,delay:0});
      report={...report,travel,personal,matchedDays:history?.days||0,prepare:p.prepare,leave:p.leave,arrival:p.arrival,observed,ready};
      const baseline=start-(w.travel+w.early+w.buffer)*minute;
      msg=signal(p,baseline,now);
      if(personal&&p.leave>available&&p.prepare-now>60*minute&&baseline-p.leave===personal*minute)msg='';
      // An hourly check must cover the next hour or a 09:35 preparation can be missed entirely.
      if(!msg&&p.prepare-now<=60*minute)msg='预计 '+clock(p.prepare)+' 开始准备';
      if(msg){
        reason=msg.endsWith('开始准备')||msg==='建议开始准备出发'?'prepare':msg;
        if(p.leave<=now&&!p.late)msg='若还未出发，'+msg;
        else if(p.late)msg='按固定起点估算可能晚到 '+p.late+' 分钟，请核对';
        else if(baseline-p.leave>=5*minute)msg+='（提前 '+Math.round((baseline-p.leave)/minute)+' 分钟）';
      }
      if(w.important&&ready>now&&ready<=p.leave&&p.leave-ready<=5*minute){
        if(!msg)reason='tight-important';
        msg=(w.scheduledEnd?'原定离场后仅有 ':'上一场结束后仅有 ')+Math.floor((p.leave-ready)/minute)+' 分钟余量，'+(msg||'请提前准备');
      }
      if(ready>now&&ready>p.leave){
        reason=p.late?'late-transfer':p.slack<0?'tight-transfer':'buffer-transfer';
        msg=(w.scheduledEnd?'按 '+clock(ready)+' 离场':'上一场 '+clock(ready)+' 结束')+'，按原方式预计 '+clock(p.arrival)+' 到达'+
          (p.late?'，晚到 '+p.late+' 分钟':p.slack<0?'，早到目标差 '+(-p.slack)+' 分钟':'，预留时间缩短');
        if(p.leave>now&&!carried)msg+='。如能提前离场，建议 '+clock(p.leave)+' 出发';
      }
      // Bound optional calls. No alternate changes the confirmed route or preference.
      if((p.late||p.slack<0)&&alternatives<2&&(w.autoRescue||alternatives+delegated.size<2)&&w.mode!=='walking'){
        alternatives++;
        const mode=w.mode==='driving'?'transit':'driving';
        try{
          const alt=await estimate(service,w,mode,available,now);
          if(p.late&&w.autoRescue&&!w.repeat&&!w.switched&&day(start)===date){
            rescueNotice=await tryRescue(d,w,service,mode,alt,available,now,p.late);
          }
          if(!rescueNotice){
            const arrival=available+alt.travel*minute;
            // A one-minute gain matters if it saves the confirmed visit.
            const viable=arrival<=start;
            if((w.goal||w.important)&&p.late){
              const previous=w.rescue?.start===start?w.rescue:undefined;
              const edge=start-alt.travel*minute;
              const moved=previous?.viable&&viable&&previous.edge-edge>=5*minute;
              if((previous&&previous.viable!==viable&&(viable||previous.viable===true))||moved){
                reason=moved?'rescue-earlier':viable?'rescue-open':'rescue-lost';
                if(!viable)msg+='。'+modeName[mode]+'也已赶不上，预计 '+clock(arrival)+' 到达';
                else if(!moved)msg+='。现在有可赶上的备选';
                w.sent=(w.sent||[]).filter(k=>k!==date+'|'+reason);
              }
              if(!previous||previous.viable!==viable||moved)w.rescue={start,viable,edge};
            }
            if(viable&&(p.late&&(w.goal||w.important)||arrival<=p.arrival-5*minute)){
              report.alternative={mode,arrival,edge:start-alt.travel*minute,...alt};
              msg+='。可考虑 '+clock(available)+' 改用'+modeName[mode]+
                '，按相同接驳时间估算 '+clock(arrival)+' 到达';
            }
          }
        }catch{/* Retain the verified original route. */}
      }
      if(rescueNotice||((w.goal||w.important)&&!p.late))delete w.rescue;
      else if((w.goal||w.important)&&p.late&&w.rescue?.start!==start)w.rescue={start,viable:null};
      if(w.goal&&p.late&&msg){
        const left=Math.max(0,Math.floor((w.goal.end-p.arrival)/minute));
        msg+='。按原方式'+(left?'预计还能参加 '+left+' 分钟':'预计赶不上本场');
        if(report.alternative)msg+='，备选可赶上目标，最迟 '+clock(report.alternative.edge)+' 出发（不含早到和缓冲）';
      }
      if(w.important&&!w.goal&&report.alternative&&p.late)msg+='，最迟 '+clock(report.alternative.edge)+' 出发（不含早到和缓冲）';
      if(rescueNotice){
        report={...rescueNotice.report,ready};msg=rescueNotice.text;reason='changed-mode';
        d.revision=(d.revision||0)+1;
      }else if(personal&&msg)msg+='（同向行程记录 '+history.days+' 天，另留 '+personal+' 分钟）';
    }catch{msg='路线暂时无法更新，请核对交通';reason='map'}
    if(Date.now()>=start)continue;
    if(w.match&&fresh&&matches.get(w.match)&&!w.repeat&&enabled(w)&&reason!=='map'&&ready!==null){
      const eta=report.arrival??Math.max(now,ready)+plannedTravel*minute;
      if(Number.isFinite(eta)&&Date.parse(matches.get(w.match).start)===(w.goal?.opening??start))arrivals.set(w.match,eta);
    }
    if(carried){
      report.inbound=inbound;
      if(msg)msg=(w.handoff?'前程标记到达时间 ':'按前程预计 ')+clock(inbound)+(w.handoff?'':' 到')+(w.minimum?'、至少留 '+w.minimum+' 分钟':'')+'推算，'+msg;
    }
    w.report={...report,msg};
    if(w.sentDay!==date){delete w.lastTransferArrival;w.sentDay=date;w.sent=[];delete w.lastAlertLeave}
    const code=date+'|'+reason;
    if(reason.startsWith('rescue-')&&ready>now)w.lastTransferArrival=report.arrival;
    if(reason==='planned-conflict'&&report.shortfall>=w.lastShortfall+5){
      w.sent=(w.sent||[]).filter(k=>k!==code);
    }
    if(reason==='late-transfer'&&report.arrival>=w.lastTransferArrival+5*minute){
      w.sent=(w.sent||[]).filter(k=>k!==code);
    }
    if(w.sent?.includes(code)&&report.leave&&report.leave>now&&w.lastAlertLeave-report.leave>=5*minute){
      w.sent=w.sent.filter(k=>k!==code);
    }
    if(msg&&!w.sent?.includes(code)){
      if(reason==='changed-mode'&&report.prepare-now<=60*minute)w.sent=[...(w.sent||[]),date+'|prepare'];
      if(reason==='planned-conflict')w.lastShortfall=report.shortfall;
      if(reason==='late-transfer')w.lastTransferArrival=report.arrival;
      w.sent=[...(w.sent||[]),code];if(report.leave)w.lastAlertLeave=report.leave;
      legAlerts.set(w,{reason,text:(day(start)===date?'':'次日 ')+clock(start)+goalLabel(w)+' · '+modeName[w.mode]+' · '+msg+
        (report.leave>Date.now()&&report.leave>=ready?'，建议 '+clock(report.leave)+' 出发':'')});
    }
  }
  delete d.deadline;
  const journey=fresh&&feed.updated<=now&&journeyDeadline(d,matches,Date.now(),feed);
  if(journey){
    const {path,hint}=journey;
    d.deadline={source:feed.updated,hint};
    const target=path.at(-1),last=target.sentDeadline;
    if(!last||last.id!==hint.id||last.leave-hint.leave>=5*minute){
      target.sentDeadline={id:hint.id,leave:hint.leave};
      urgent.push(hint.action+'。'+hint.detail);
    }
    for(const w of path){
      if(['tight-transfer','buffer-transfer','late-transfer','prepare','tight-important'].includes(legAlerts.get(w)?.reason))legAlerts.delete(w);
    }
  }
  for(const [w,notice] of legAlerts)(w.important?urgent:alerts).push(notice.text);
  if(d.reserve&&hour>=6&&!urgent.length&&!alerts.length){
    const cue=await review(d,snapshot,now);
    if(cue&&cue.opening-now<=180*minute&&!d.notified.includes(cue.id)){
      const gap=cue.gap<0?'时间重叠':cue.gap?'相隔 '+cue.gap+' 分钟':'前后紧接';
      alerts.push(clock(cue.start)+' 的安排与上一场地点不同，'+gap+'。按预留 '+cue.reserve+' 分钟算，'+cue.advice+'。请核对路线。');
      d.notified.push(cue.id);
    }
  }
  alerts.unshift(...urgent);
  if(morning){
    const first=tasks.find(({w,start})=>start&&day(start)===date&&enabled(w)&&w.report?.leave>now&&w.report.leave>=(w.report.ready||0));
    d.morning=date;
    const history=first&&first.w.report.matchedDays<3&&insights(d.samples)[band(first.w)];
    // Count any live slowdown already included in this morning's estimate.
    const extra=history?history.extra-first.w.buffer-Math.max(0,first.w.report.travel-first.w.travel):0;
    const earlier=first&&first.w.report.leave-extra*minute;
    const hint=first?.w.report.personal?'已按同向行程多留 '+first.w.report.personal+' 分钟。':extra>=5&&earlier>=Math.max(now,first.w.report.ready||0)?
      '你确认过的相近行程常比计划久，想更稳妥可在 '+clock(earlier)+' 出发。':'';
    alerts.unshift('今日还有 '+rows.length+' 项安排，首项 '+rows[0].start.slice(11,16)+'。'+
      (journey?'请优先核对 '+clock(journey.hint.leave)+' 的离场建议。':first?'已跟踪的 '+clock(first.start)+goalLabel(first.w)+'，'+modeName[first.w.mode]+'约 '+first.w.report.travel+' 分钟，建议 '+clock(first.w.report.leave)+' 出发。'+hint:'请核对出发地点与交通。')+(journey?'':tightest?.text||''));
  }
  const latest=(await openVault(env,'sync/'+key)).data;
  if(d.deadline?.hint.until<=Date.now())return fail(409,'时间已变化，请重新复核');
  if(d.legs.some(w=>w.switched?.at===now&&(w.report?.prepare<=Date.now()||(w.match||w.previous)&&feed&&Math.min(feed.expires,feed.updated+120*minute)<=Date.now())))return fail(409,'时间已变化，请重新复核');
  if(latest.current?.updated!==feed?.updated||latest.dismissed!==snapshot.dismissed)return fail(409,'来源已更新，请重新复核');
  await v.save();
  return json({...receipt(),fresh,alerts});
}
export async function forgetWatch(env,id){
  if(!owner(env))return;
  const v=await store(env,await hash(owner(env)));
  if(v.data.id!==id)return;
  for(const key of Object.keys(v.data))delete v.data[key];
  await v.save();
}
