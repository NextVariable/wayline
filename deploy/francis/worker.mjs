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

async function reserveStyleRequest(db, cap) {
  const day = new Date().toISOString().slice(0, 10);
  const row = await db.prepare(
    "INSERT INTO amap_daily (day, used) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET used = used + 1 WHERE used < ? RETURNING used",
  ).bind(day, cap).first();
  return row !== null;
}

export async function handlePublicMap(request, env, upstreamFetch = fetch) {
  const url = new URL(request.url);
  const route=/^\/_AMapService\/route\/([a-z]+-[a-z]+)\/(driving|transit)$/.exec(url.pathname);
  if (!route && url.pathname !== CONFIG_PATH && url.pathname !== STYLE_PATH) return unavailable(404);
  if (request.method !== "GET") return unavailable(405);
  if (url.protocol !== "https:" || url.hostname !== env.AMAP_PUBLIC_HOSTNAME) return unavailable(403);
  const origin = request.headers.get("Origin");
  const referrer = request.headers.get("Referer");
  if (origin && origin !== url.origin) return unavailable(403);
  if (referrer && !referrer.startsWith(url.origin + "/")) return unavailable(403);
  if (request.headers.has("Sec-Fetch-Site") && request.headers.get("Sec-Fetch-Site") !== "same-origin") return unavailable(403);
  if (!origin && !referrer) return unavailable(403);

  const key = env.AMAP_JS_KEY;
  const secret = env.AMAP_JS_SECURITY_CODE;
  const cap = Number(env.AMAP_STYLE_DAILY_LIMIT);
  if (!BROWSER_KEY.test(key ?? "") || !BROWSER_KEY.test(secret ?? "") ||
      !env.AMAP_QUOTA || !Number.isSafeInteger(cap) || cap < 1 || cap > 10000) return unavailable(503);
  const style=env.VITE_AMAP_DAY_STYLE;
  if (!BROWSER_KEY.test(style??"")) return unavailable(503);
  if (route) {
    const [,id,mode]=route;
    if(url.search||!legs.includes(id))return unavailable(400);
    if(!BROWSER_KEY.test(env.AMAP_WEB_SERVICE_KEY??""))return unavailable(503);
    const [a,b]=id.split("-").map(k=>stops[k]);
    const keyUrl=new Request(url.href);
    const cache=globalThis.caches?.default;
    const found=await cache?.match(keyUrl);
    if(found)return found;
    try {
      if(!await reserveStyleRequest(env.AMAP_QUOTA,cap)) return unavailable(429);
      const transit=mode==="transit";
      const target=new URL("https://restapi.amap.com/v3/direction/"+(transit?"transit/integrated":"driving"));
      target.search=new URLSearchParams({key:env.AMAP_WEB_SERVICE_KEY,origin:a.slice(0,2).join(","),destination:b.slice(0,2).join(","),extensions:"all",...(transit?{city:a[2],cityd:b[2]}:{})});
      const res=await upstreamFetch(target,{signal:AbortSignal.timeout(8000),redirect:"error"});
      if(!res.ok)return unavailable(502);
      const data=await res.json();
      const paths=transit?data.route?.transits:data.route?.paths;
      if(data.status!=="1"||!Array.isArray(paths))return unavailable(502);
      const alternatives=routeShapes(paths,mode);
      if(!alternatives.length)return unavailable(502);
      const body=JSON.stringify({id,mode,source:"amap",observedAt:Date.now(),alternatives,walk:paths.slice(0,3).map(p=>Number(p.walking_distance)||0)});
      if([secret,env.AMAP_WEB_SERVICE_KEY].some(s=>body.includes(s)))return unavailable(502);
      const result=new Response(body,{headers:{...PUBLIC_STYLE_RESPONSE,"Cache-Control":"public, max-age=300"}});
      if(cache)await cache.put(keyUrl,result.clone()).catch(()=>{});
      return result;
    }catch{return unavailable(502)}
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
      signal: AbortSignal.timeout(7000),
    });
    if (!upstream.ok) return unavailable(502);
    const data = await upstream.json();
    const body = JSON.stringify(data).replace(/[\u2028\u2029]/g, ch => ch === "\u2028" ? "\\u2028" : "\\u2029");
    if (body.toLowerCase().includes(secret.toLowerCase())) return unavailable(502);
    return new Response(callback ? `/**/ ${callback}(${body});` : body, {
      headers: { ...PUBLIC_STYLE_RESPONSE, ...(callback && { "Content-Type": "text/javascript; charset=utf-8" }) },
    });
  } catch {
    return unavailable(502);
  }
}

export default {
  fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    return pathname.startsWith("/_AMapService/") ? handlePublicMap(request, env) : env.ASSETS.fetch(request);
  },
};
