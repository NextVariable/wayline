import {openVault} from "./storage.js";

// Only enable behind owner-private Sites dispatch. No access to visitor workspaces.
const keyFor=async owner=>"sync/"+Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(owner))),b=>b.toString(16).padStart(2,"0")).join("");
const day=t=>new Date(t+28800000).toISOString().slice(0,10);
const valid=x=>typeof x==="string"&&x.trim()&&x.length<=240;
const ownerOf=env=>env.WAYLINE_PRIVATE_SYNC==="1"&&env.WAYLINE_MAP_OWNER?.trim().toLowerCase();
const receipt=s=>s?{updated:s.updated,date:s.date,expires:s.expires,calendar:s.rows.filter(r=>r.source==="calendar").length,gmail:s.rows.filter(r=>r.source==="gmail").length,mapped:s.rows.filter(r=>Number.isFinite(r.lng)).length}:{updated:null};
export async function receive(request,env,json,fail){
  const owner=ownerOf(env);
  if(!owner||request.method!=="POST"||["origin","sec-fetch-site","oai-authenticated-user-id","oai-authenticated-user-email"].some(h=>request.headers.has(h))||request.headers.get("content-type")!=="application/json")return fail(403,"仅限私人同步");
  if(!(Number(request.headers.get("content-length"))>0&&Number(request.headers.get("content-length"))<=131072))return fail(413,"无效长度");
  const p=await request.json().catch(()=>null);
  if(p?.owner!==owner)return fail(403,"来源不一致");
  const vault=await openVault(env,await keyFor(owner));
  const prev=vault.data.current;
  if(p.action==="receipt")return json(receipt(prev));
  const now=Date.now(),date=day(now),from=Date.parse(date+"T00:00:00+08:00");
  if(p.action!=="replace"||!p.calendarComplete||!p.gmailComplete||p.date!==date||!Number.isSafeInteger(p.observed)||p.observed<now-900000||p.observed>now+30000||!Array.isArray(p.rows)||p.rows.length>150)return fail(400,"请完整刷新两项来源");
  if(prev?.updated>p.observed)return fail(409,"已有更新版本");
  if(prev?.updated===p.observed)return json(receipt(prev));
  const prior=JSON.parse(env.WAYLINE_OWNER_IMPORT||"null");
  const known=prev?.rows??(prior?.owner===owner&&prior.expires>now?prior.rows:[])??[];
  const seen=new Set(), rows=[];
  for(const r of p.rows){
    if(!r||!["calendar","gmail"].includes(r.source)||!valid(r.title)||typeof r.location!=="string"||r.location.length>360||
      ![r.start,r.end].every(t=>typeof t==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+08:00$/.test(t)&&Number.isFinite(Date.parse(t)))||
      Date.parse(r.start)>=from+7*86400000||Date.parse(r.end)<=from||Date.parse(r.end)<Date.parse(r.start))return fail(400,"行程字段无效");
    const id=JSON.stringify([r.title,r.start,r.location]);
    if(seen.has(id))continue;
    seen.add(id);
    const item={title:r.title,start:r.start,end:r.end,location:r.location,source:r.source,allDay:r.allDay===true};
    const loc=Number.isFinite(r.lng)?r:known.find(k=>r.location&&k.location===r.location&&Number.isFinite(k.lng));
    if(loc&&valid(loc.name)&&valid(loc.city)&&Number.isFinite(loc.lat)&&Math.abs(loc.lat)<=90&&Math.abs(loc.lng)<=180)
      Object.assign(item,{name:loc.name,city:loc.city,lng:loc.lng,lat:loc.lat});
    rows.push(item);
  }
  vault.data.current={rows,date,updated:p.observed,expires:Math.min(from+7*86400000,now+86400000)};
  await vault.save();
  return json(receipt(vault.data.current));
}
export async function readSync(request,env,email,id,json,fail){
  if(email!==ownerOf(env))return;
  const vault=await openVault(env,await keyFor(email));
  const s=vault.data.current;
  if(!s)return;
  if(vault.data.subject&&vault.data.subject!==id)return json({rows:[]});
  if(s.expires<=Date.now()){
    if(vault.data.dismissed===s.updated||request.method!=="GET")return json({rows:[]});
    return json({rows:[],expired:true,updated:s.updated});
  }
  if(request.method==="POST"){
    const cmd=await request.json();
    if(cmd?.dismiss!==true)return fail(400,"请确认操作");
    vault.data.dismissed=s.updated;
  }
  if(!vault.data.subject||request.method==="POST"){vault.data.subject=id;await vault.save()}
  if(vault.data.dismissed===s.updated)return json({rows:[]});
  return json({...receipt(s),rows:s.rows});
}
