import {openVault} from './storage.js';
import {createTravelServices} from '../upstream/server/travel-services.mjs';
import {mapSettings} from './personal-map.js';
import {leaveBy,signal} from '../upstream/src/lib/mobilityV7.ts';
const minute=60000;
const day=n=>new Date(n+8*3600000).toISOString().slice(0,10);
const owner=env=>env.WAYLINE_PRIVATE_SYNC==='1'&&env.WAYLINE_MAP_OWNER?.trim().toLowerCase();
const coord=p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lng)&&p.lat>=18&&p.lat<=54&&p.lng>=73&&p.lng<=136;
const point=p=>({lat:p.lat,lng:p.lng});
const view=d=>({checked:d.checked,summary:d.summary,active:d.watch?{start:d.watch.start,repeat:d.watch.repeat,mode:d.watch.mode}:null,
  report:d.report,skip:d.skip,revision:d.revision||0});
const store=(env,key)=>openVault(env,'v7/'+key);
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export async function configure(req,env,id,json,fail){
  if(!owner(env))return fail(403,'未开启个人同步');
  const vault=await store(env,await hash(owner(env))),d=vault.data;
  if(d.id&&d.id!==id)return fail(403,'当前账号不匹配');
  if(req.method==='GET')return json(view(d));
  if(req.method!=='POST'||Number(req.headers.get('content-length'))>4096)return fail(400,'操作无效');
  const b=await req.json(),now=Date.now();
  if(b.revision!==(d.revision||0))return fail(409,'请刷新后重试');
  if(b.action==='stop'){delete d.watch;delete d.report;delete d.skip;delete d.sent;}
  else if(b.action==='skip'&&d.watch?.repeat){d.skip=day(now);delete d.report;}
  else if(b.action==='start'){
    if(!coord(b.from)||!coord(b.to)||!['transit','driving','walking'].includes(b.mode)||
      !Number.isSafeInteger(b.start)||b.start<=now||b.start>now+7*86400000||
      ![b.early,b.buffer,b.preparation,b.access].every(v=>Number.isInteger(v)&&v>=0&&v<=180)||
      !Number.isInteger(b.travel)||b.travel<=0||b.travel>720)return fail(400,'请核对时间和地点');
    d.watch={from:point(b.from),to:point(b.to),start:b.start,repeat:b.repeat===true,mode:b.mode,
      early:b.early,buffer:b.buffer,access:b.access,preparation:b.preparation,travel:b.travel,
      match:typeof b.match==='string'&&b.match?await hash(b.match):null,expires:b.repeat===true?now+30*86400000:b.start};
    delete d.skip;delete d.report;delete d.sent;
  }else return fail(400,'请检查操作');
  d.id=id;d.revision=(d.revision||0)+1;
  await vault.save();return json(view(d));
}

export function occurrence(w,now,skip){
  if(!w||now>=w.expires||skip===day(now))return null;
  if(!w.repeat)return w.start>now?w.start:null;
  const date=day(now),weekday=new Date(now+8*3600000).getUTCDay();
  if(weekday===0||weekday===6||date<day(w.start))return null;
  const start=Date.parse(date+'T00:00:00+08:00')+(w.start+8*3600000)%86400000;
  return start>now?start:null;
}
export async function pulse(req,env,json,fail){
  if(!owner(env)||req.method!=='POST'||['origin','sec-fetch-site','oai-authenticated-user-id','oai-authenticated-user-email'].some(k=>req.headers.has(k))||
    !(Number(req.headers.get('content-length'))>0&&Number(req.headers.get('content-length'))<1024))return fail(403,'仅限私人后台');
  const b=await req.json();
  if(b.owner!==owner(env))return fail(403,'账号不匹配');
  const key=await hash(owner(env)),v=await store(env,key),d=v.data;
  if(b.action==='receipt')return json({checked:d.checked??null,revision:d.revision||0,active:!!d.watch});
  if(b.action!=='check')return fail(400,'无效操作');
  const now=Date.now(),date=day(now),hour=new Date(now+28800000).getUTCHours();
  if(now-d.checked<60000)return json({checked:d.checked,alerts:[]});
  const snapshot=(await openVault(env,'sync/'+key)).data;
  const feed=snapshot.current;
  const fresh=!!feed&&feed.updated!==snapshot.dismissed&&feed.expires>now&&now-feed.updated<2*3600000;
  const rows=fresh?feed.rows.filter(r=>!r.allDay&&day(Date.parse(r.start))===date&&Date.parse(r.end)>now).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)):[];
  const alerts=[];
  d.checked=now;d.summary={date,fresh,count:rows.length,first:rows[0]?.start};
  if(fresh&&hour>=7&&hour<9&&rows.length&&d.morning!==date){
    d.morning=date;alerts.push('今日还有 '+rows.length+' 项安排，首项 '+rows[0].start.slice(11,16)+'。请核对出发地点与交通。');
  }
  const w=d.watch;
  if(w&&now>=w.expires){delete d.watch;delete d.report;d.revision=(d.revision||0)+1;}
  const start=occurrence(d.watch,now,d.skip);
  if(!start)delete d.report;
  else if(start-now<=(w.travel+w.early+w.buffer+w.preparation+120)*minute){
    let msg='',report={start,at:now};
    const linked=w.match&&day(w.start)===date;
    const matches=linked&&fresh?await Promise.all(rows.map(r=>hash(JSON.stringify([r.title,r.start,r.location])))):[];
    if(linked&&(!fresh||!matches.includes(w.match))){
      msg=fresh?'原安排有变化，已暂停提醒，请重新确认':'来源过期，请先核对安排';
      if(fresh){if(w.repeat)d.skip=date;else delete d.watch;d.revision=(d.revision||0)+1;}
    }else try{
      const map=await mapSettings(env,d.id,true);
      if(!map.route)throw Error('unavailable');
      const service=createTravelServices({amapKey:map.route,minRequestIntervalMs:500});
      const route=await service.route({places:[w.from,w.to],mode:w.mode,...(w.mode==='transit'?{departure:new Date(now).toISOString()}:{})});
      if(route.source!=='amap'||route.mode!==w.mode||!Number.isFinite(route.duration)||route.duration<=0||!Number.isFinite(route.observedAt)||Math.abs(now-route.observedAt)>300000)throw Error('stale');
      const travel=Math.ceil(route.duration/60)+w.access;
      const p=leaveBy({...w,start,now,available:now,travel,delay:0});
      report={...report,travel,prepare:p.prepare,leave:p.leave,arrival:p.arrival};
      msg=signal(p,start-(w.travel+w.early+w.buffer)*minute,now);
      if(!msg&&p.prepare-now<=75*minute)msg='预计 '+new Date(p.prepare+28800000).toISOString().slice(11,16)+' 开始准备';
    }catch{msg='路线暂时无法更新，请核对交通';}
    const code=date+'|'+(msg.startsWith('预计 ')&&msg.endsWith('开始准备')?'prepare':msg);
    d.report={...report,msg};
    if(d.sentDay!==date){d.sentDay=date;d.sent=[];}
    if(msg&&!d.sent?.includes(code)){
      d.sent=[...(d.sent||[]),code];
      alerts.push(msg+(report.leave&&report.leave>now?'，建议 '+new Date(report.leave+28800000).toISOString().slice(11,16)+' 出发':''));
    }
  }
  await v.save();
  return json({checked:now,active:!!d.watch,fresh,alerts});
}

export async function forgetWatch(env,id){
  if(!owner(env))return;
  const v=await store(env,await hash(owner(env)));
  if(v.data.id!==id)return;
  for(const key of Object.keys(v.data))delete v.data[key];
  await v.save();
}
