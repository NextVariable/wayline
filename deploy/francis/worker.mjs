// GCJ-02 as returned by AMap. Never infer a link between separate step geometries.
function pathOf(polyline) {
  const text=typeof polyline==='string'?polyline:polyline?.polyline;
  if(!text)return [];
  const path=text.split(';').filter(Boolean).map(pair=>pair.split(',').map(x=>x.trim()?Number(x):NaN));
  return path.every(p=>p.length===2 && Math.abs(p[0])<=180 && Math.abs(p[1])<=90) ? path : [];
}

export function routeShapes(paths,mode) {
  return (paths??[]).slice(0,3).flatMap((p,index)=>{
    const duration=Number(p.cost?.duration??p.duration),distance=Number(p.distance);
    if(!(duration>0 && distance>0 && Number.isFinite(duration+distance)))return [];
    const segments=[],traffic=[];
    let missing=0;
    function add(step,kind) {
      const path=pathOf(step.polyline);
      if(path.length<2){missing++;return;}
      const item={path,kind};
      if(kind==='transit'){
        item.line=String(step.name??'').slice(0,100);
        item.stops=[step.departure_stop?.name,step.arrival_stop?.name].filter(Boolean);
      }
      if(step.instruction)item.instruction=String(step.instruction).slice(0,240);
      segments.push(item);
      for(const t of step.tmcs??[]){
        const state=t.tmc_status??t.status,part=pathOf(t.tmc_polyline??t.polyline);
        if(part.length>1 && ['畅通','缓行','拥堵','严重拥堵'].includes(state))traffic.push({path:part,traffic:state,kind:'road'});
      }
    }
    for(const s of p.steps??[])add(s,mode==='walking'?'walk':'road');
    for(const s of p.segments??[]){
      for(const step of s.walking?.steps??[])add(step,'walk');
      if(s.bus?.buslines?.length)add(s.bus.buslines[0],'transit');
      if(s.railway?.name || s.taxi?.distance || s.walking?.distance>0 && !s.walking?.steps?.length)missing++;
    }
    if(!segments.length)return [];
    return [{index,distance,duration,segments,traffic,missing}];
  });
}

const stops={"campus": [120.740448, 31.272138, "苏州"], "sip": [120.711549, 31.341215, "苏州"], "station": [121.455768, 31.24965, "上海"], "hku": [121.492742, 31.230157, "上海"], "west": [121.463315, 31.162193, "上海"], "zhangjiang": [121.617523, 31.186512, "上海"], "hotel": [121.381313, 31.179244, "上海"], "ckgsb": [121.315171, 31.196102, "上海"], "hongqiao": [121.320081, 31.193964, "上海"]};
const legs=["station-hku", "hku-west", "west-zhangjiang", "zhangjiang-hotel", "hotel-ckgsb", "ckgsb-hongqiao", "campus-sip", "sip-campus"];
const CONFIG_PATH = "/_AMapService/config";
const STYLE_PATH = "/_AMapService/v4/map/styles";
const STYLE_PARAMETERS = new Set(["key", "styleid", "style", "v", "version", "sdkversion", "platform", "logversion", "output", "callback"]);
const BROWSER_KEY = /^[a-f0-9]{32}$/i;
const PUBLIC_STYLE_RESPONSE = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};
const unavailable = status => Response.json({ error: "地图暂不可用" }, { status, headers: PUBLIC_STYLE_RESPONSE });

// Keep the Workers global receiver and use a string URL across compatibility dates.
async function requestAMap(target, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    return await globalThis.fetch(target.href, { ...options, signal: controller.signal, redirect: "manual" });
  } finally {
    clearTimeout(timer);
  }
}

const routeFailure = stage => Response.json({error:"route", code:stage}, {status:502,headers:PUBLIC_STYLE_RESPONSE});

let nextWindow=0,used=0;
async function reserveStyleRequest(db, cap) {
  if(!db){
    const now=Date.now();
    if(now>=nextWindow){nextWindow=now+60000;used=0}
    return ++used<=36;
  }
  const day = new Date().toISOString().slice(0, 10);
  const row = await db.prepare(
    "INSERT INTO amap_daily (day, used) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET used = used + 1 WHERE used < ? RETURNING used",
  ).bind(day, cap).first();
  return row !== null;
}

export async function handlePublicMap(request, env, upstreamFetch = requestAMap) {
  const url = new URL(request.url);
  const route=/^\/_AMapService\/route\/([a-z]+-[a-z]+)\/(driving|transit)$/.exec(url.pathname);
  const sdkPath=/^\/_AMapService(\/v[35]\/direction\/(?:driving|transit\/integrated))$/.exec(url.pathname);
  if (!sdkPath && !route && url.pathname !== CONFIG_PATH && url.pathname !== STYLE_PATH) return unavailable(404);
  if (request.method !== "GET") return unavailable(405);
  if (url.protocol !== "https:" || url.hostname !== (env.AMAP_PUBLIC_HOSTNAME || 'francis-site.pages.dev')) return unavailable(403);
  const origin = request.headers.get("Origin");
  const referrer = request.headers.get("Referer");
  if (origin && origin !== url.origin) return unavailable(403);
  if (referrer && !referrer.startsWith(url.origin + "/")) return unavailable(403);
  if (request.headers.has("Sec-Fetch-Site") && request.headers.get("Sec-Fetch-Site") !== "same-origin") return unavailable(403);
  if (!origin && !referrer) return unavailable(403);

  const key = env.AMAP_JS_KEY;
  const secret = env.AMAP_JS_SECURITY_CODE;
  const cap = Number(env.AMAP_STYLE_DAILY_LIMIT||2000);
  if (!BROWSER_KEY.test(key ?? "") || !BROWSER_KEY.test(secret ?? "") ||
      !Number.isSafeInteger(cap) || cap < 1 || cap > 10000) return unavailable(503);
  const style=(env.VITE_AMAP_DAY_STYLE?.trim() || env.WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE?.trim() || env.WAYLINE_PUBLIC_STYLE_ID?.trim())?.replace(/^amap:\/\/styles\//i,"")||"normal";
  if (style!=="normal" && (!BROWSER_KEY.test(style)||[key,secret,env.AMAP_WEB_SERVICE_KEY].includes(style))) return unavailable(503);
  if (sdkPath) {
    const q=url.searchParams;
    const bad=reason=>Response.json({error:"route",code:reason},{status:400,headers:{...PUBLIC_STYLE_RESPONSE,"Server-Timing":"wl-"+reason}});
    // SDK versions round GCJ-02 values differently. Match the approved pair,
    // then reconstruct both coordinates exclusively from our fixed catalogue.
    const close=(v,p)=>{
      const pair=v?.trim().replace(/^\[|\]$/g,"").split(",");
      return pair?.length===2&&pair.every((x,i)=>Math.abs(Number(x)-p[i])<0.0001);
    };
    if(url.search.length>3072||q.get("waypoints"))return bad("parameters");
    if(q.get("key")!==key)return bad("browser-key");
    const approved=legs.find(leg=>{
      const [a,b]=leg.split("-");
      return close(q.get("origin"),stops[a])&&close(q.get("destination"),stops[b]);
    });
    if(!approved)return bad("pair");
    const [origin,destination]=approved.split("-").map(k=>stops[k]);
    const callback=q.get("callback");
    if(callback&&!/^[a-z_$][a-z0-9_$]*(?:\.[a-z_$][a-z0-9_$]*)*$/i.test(callback))return bad("callback");
    try {
      if(!env.AMAP_QUOTA||!await reserveStyleRequest(env.AMAP_QUOTA,cap))return unavailable(429);
      const target=new URL("https://restapi.amap.com"+sdkPath[1]);
      target.searchParams.set("origin",origin.slice(0,2).join(","));
      target.searchParams.set("destination",destination.slice(0,2).join(","));
      if(sdkPath[1].includes("transit")){
        target.searchParams.set("city",origin[2]);
        target.searchParams.set("cityd",destination[2]);
      }
      for(const k of ["strategy","extensions","s","platform","sdkversion","logversion","show_fields","version","nightflag","date","time"]){
        if(q.has(k))target.searchParams.set(k,q.get(k));
      }
      // Ask for driving alternatives in the existing request, including JS-only deployments.
      if(sdkPath[1]==="/v3/direction/driving")target.searchParams.set("strategy","10");
      if(sdkPath[1]==="/v5/direction/driving")target.searchParams.set("strategy","32");
      target.searchParams.set("key",key);
      target.searchParams.set("jscode",secret);
      target.searchParams.set("output","json");
      const upstream=await upstreamFetch(target,{headers:{Referer:url.origin+"/"},redirect:"error"});
      if(!upstream.ok)return unavailable(502);
      const payload=await upstream.json();
      const provider=/^\d{5}$/.test(payload.infocode)?payload.infocode:"response";
      const body=JSON.stringify(payload).replace(/</g,"\\u003c");
      if(body.toLowerCase().includes(secret.toLowerCase()))return unavailable(502);
      return new Response(callback?"/*AMap*/ "+callback+"("+body+");":body,{headers:{...PUBLIC_STYLE_RESPONSE,"Server-Timing":"wl-"+provider,...(callback?{"Content-Type":"text/javascript; charset=utf-8"}:{})}});
    }catch{return unavailable(502)}
  }
  if (route) {
    const [,id,mode]=route;
    if(url.search||!legs.includes(id))return unavailable(400);
    if(!env.AMAP_WEB_SERVICE_KEY)return Response.json({source:"sdk",id,mode},{headers:PUBLIC_STYLE_RESPONSE});
    if(!BROWSER_KEY.test(env.AMAP_WEB_SERVICE_KEY))return unavailable(503);
    const [a,b]=id.split("-").map(k=>stops[k]);
    const keyUrl=new Request(url.href);
    const cache=globalThis.caches?.default;
    const found=await cache?.match(keyUrl);
    if(found)return found;
    let stage='quota';
    try {
      if(!await reserveStyleRequest(env.AMAP_QUOTA,cap)) return unavailable(429);
      const transit=mode==="transit";
      const target=new URL("https://restapi.amap.com/v3/direction/"+(transit?"transit/integrated":"driving"));
      target.search=new URLSearchParams({key:env.AMAP_WEB_SERVICE_KEY,origin:a.slice(0,2).join(","),destination:b.slice(0,2).join(","),extensions:"all",...(transit?{city:a[2],cityd:b[2]}:{strategy:"10"})});
      stage="transport";
      const res=await upstreamFetch(target,{headers:{Accept:"application/json"},redirect:"manual"});
      if(!res.ok)return routeFailure("upstream_"+res.status);
      stage="decode";
      const data=await res.json();
      const paths=transit?data.route?.transits:data.route?.paths;
      if(data.status!=="1"||!Array.isArray(paths))return Response.json({error:"route",code:/^\d{5}$/.test(data.infocode)?data.infocode:"unavailable"},{status:502,headers:PUBLIC_STYLE_RESPONSE});
      stage="geometry";
      const alternatives=routeShapes(paths,mode);
      if(!alternatives.length)return routeFailure("empty");
      const body=JSON.stringify({id,mode,source:"amap",observedAt:Date.now(),alternatives,walk:paths.slice(0,3).map(p=>Number(p.walking_distance)||0)});
      if([secret,env.AMAP_WEB_SERVICE_KEY].some(s=>body.includes(s)))return unavailable(502);
      const result=new Response(body,{headers:{...PUBLIC_STYLE_RESPONSE,"Cache-Control":"public, max-age=600"}});
      try { await cache?.put(keyUrl,result.clone()); } catch { /* A failed cache write must not lose the route. */ }
      return result;
    }catch{return routeFailure(stage)}
  }
  if (url.pathname === CONFIG_PATH) {
    if (url.search) return unavailable(400);
    return Response.json({ key,style }, { headers: PUBLIC_STYLE_RESPONSE });
  }

  if (url.search.length > 700) return unavailable(400);
  const params = url.searchParams;
  for (const [name, value] of params) {
    if (!STYLE_PARAMETERS.has(name) || params.getAll(name).length !== 1 ||
        !/^[a-z0-9_$.,:/-]{1,160}$/i.test(value)) return unavailable(400);
  }
  if (params.has("key") && params.get("key") !== key) return unavailable(403);
  if(params.has("styleid") && ![style,"dark","normal"].includes(params.get("styleid")))return unavailable(403);
  const callback = params.get("callback");
  if (callback && !/^[a-z_$][a-z0-9_$]*(?:\.[a-z_$][a-z0-9_$]*)*$/i.test(callback)) return unavailable(400);

  try {
    if (!await reserveStyleRequest(env.AMAP_QUOTA, cap)) return unavailable(429);
    const target = new URL("https://webapi.amap.com/v4/map/styles");
    target.search = params.toString();
    target.searchParams.delete("callback");
    target.searchParams.set("key", key);
    target.searchParams.set("jscode", secret);
    const upstream = await upstreamFetch(target, {
      method: "GET",
      headers: { Accept: "application/json", Referer: url.origin + "/" },
      redirect: "error",

    });
    if (!upstream.ok) return unavailable(502);
    const data = await upstream.json();
    const body = JSON.stringify(data).replace(/[\u2028\u2029]/g, ch => ch === "\u2028" ? "\\u2028" : "\\u2029");
    if ([secret,env.AMAP_WEB_SERVICE_KEY].some(k=>k&&body.toLowerCase().includes(k.toLowerCase()))) return unavailable(502);
    return new Response(callback ? `/**/ ${callback}(${body});` : body, {
      headers: { ...PUBLIC_STYLE_RESPONSE, ...(callback && { "Content-Type": "text/javascript; charset=utf-8" }) },
    });
  } catch {
    return unavailable(502);
  }
}

const aiPath = '/api/wayline/ask';
const aiReply = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'}});
const SAMPLE = '12月5日 06:30西浦出发，07:36苏州园区站→08:06上海站，08:50–11:50港大经管学院比赛，12:00–12:30午餐，13:15–16:15西岸展览，17:20–18:20张江参访，18:40–19:40聚餐，20:45入住虹桥中心酒店。6日08:30–08:45退房，10:00–15:35长江商学院课程，16:36上海虹桥站→17:00苏州园区站，18:00到西浦。';
const routeNames = {campus:'西浦',sip:'苏州园区站',station:'上海站',hku:'港大经管学院',west:'西岸会展中心',zhangjiang:'张江科学之门',hotel:'虹桥中心酒店',ckgsb:'长江商学院',hongqiao:'上海虹桥站'};
const reserveSQL = 'INSERT INTO wayline_ai_day (day, used) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<40 RETURNING used';
async function handleAsk(req,env){
  const url=new URL(req.url);
  const fail=(code,status)=>aiReply({code},status);
  if(url.origin!=='https://'+(env.AMAP_PUBLIC_HOSTNAME||'francis-site.pages.dev')||req.headers.get('Origin')!==url.origin||req.headers.get('Sec-Fetch-Site')!=='same-origin')return fail('origin',403);
  if(req.method!=='POST'||url.search||!/^application\/json\b/i.test(req.headers.get('Content-Type')||''))return fail('request',400);
  const size=Number(req.headers.get('Content-Length'));
  if(!size||size>1800)return fail('size',413);
  const data=await req.json().catch(()=>null);
  if(!data||typeof data.q!=='string'||!data.q.trim()||data.q.length>180||!legs.includes(data.leg))return fail('question',400);
  const {q,leg,drive,metro,reserve,mode,jam,live}=data;
  if(![drive,metro,reserve,jam].every(v=>Number.isInteger(v)&&v>=0&&v<=720)||!['driving','transit'].includes(mode))return fail('context',400);
  if(!env.DEEPSEEK_API_KEY||!env.WAYLINE_USAGE)return fail('offline',503);
  // Minutes after midnight for the selected, fixed sample leg. Buffer affects the target only.
  const [start,end]={'campus-sip':[390,456],'station-hku':[486,530],'hku-west':[750,795],'west-zhangjiang':[975,1040],'zhangjiang-hotel':[1180,1245],'hotel-ckgsb':[525,600],'ckgsb-hongqiao':[935,996],'sip-campus':[1020,1080]}[leg];
  const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const timing=(n)=>n?{预计到达:clock(start+n),距开始分钟:end-start-n,扣除预留后余量分钟:end-start-n-reserve}:null;
  const schedule={计划出发:clock(start),下场开始:clock(end),目标抵达:clock(end-reserve),打车:drive?timing(drive+jam):null,公交:timing(metro)};
  const day=new Date(Date.now()+28800000).toISOString().slice(0,10);
  try{
    const db=env.WAYLINE_USAGE;
    await db.prepare('CREATE TABLE IF NOT EXISTS wayline_ai_day (day TEXT PRIMARY KEY, used INTEGER NOT NULL)').run();
    if(!await db.prepare(reserveSQL).bind(day).first())return fail('daily_limit',429);
  }catch{return fail('counter',503)}
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),22000);
  try{
    const result=await globalThis.fetch('https://api.deepseek.com/chat/completions',{
      method:'POST',redirect:'manual',signal:ctrl.signal,
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.DEEPSEEK_API_KEY},
      body:JSON.stringify({model:'deepseek-flash',max_tokens:400,temperature:0.1,thinking:{type:'disabled'},messages:[
        {role:'system',content:'你是 Wayline 出行助手，只回答苏沪示例行程的出行问题。用中文简短给结论、时间依据和备选，120字内。时间为示例，不编造实时路况、票务、地点或操作。以系统计算的到达和余量为准，提前量已扣除，禁止自行加减。只给行动建议，不重复具体时刻和分钟数。0分钟表示无数据。不要索取个人资料。行程：'+SAMPLE},
        {role:'user',content:JSON.stringify({系统计算:schedule,当前路段:leg.split('-').map(k=>routeNames[k]),出行:mode==='driving'?'打车':'公交',打车分钟:drive,公交分钟:metro,模拟堵车额外分钟:jam,提前到达分钟:reserve,来源:live===true?'高德查询':'参考估时',问题:q})}
      ]})
    });
    if(!result.ok)return fail('provider_'+result.status,502);
    const answer=(await result.json()).choices?.[0]?.message?.content?.trim();
    if(!answer||answer.includes(env.DEEPSEEK_API_KEY))return fail('empty',502);
    return aiReply({answer:answer.slice(0,1200),source:'DeepSeek'});
  }catch{return fail('transport',502)}finally{clearTimeout(timer)}
}

export default {
  fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    if(pathname===aiPath)return handleAsk(request,env);
    return pathname.startsWith("/_AMapService/") ? handlePublicMap(request, env) : env.ASSETS.fetch(request);
  },
};
