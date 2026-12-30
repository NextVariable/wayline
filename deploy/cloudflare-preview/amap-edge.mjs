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
  if (url.pathname !== CONFIG_PATH && url.pathname !== STYLE_PATH) return unavailable(404);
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
  if (url.pathname === CONFIG_PATH) {
    if (url.search) return unavailable(400);
    return Response.json({ key }, { headers: PUBLIC_STYLE_RESPONSE });
  }

  if (url.search.length > 700) return unavailable(400);
  const params = url.searchParams;
  for (const [name, value] of params) {
    if (!STYLE_PARAMETERS.has(name) || params.getAll(name).length !== 1 ||
        !/^[a-z0-9_$.,:/-]{1,160}$/i.test(value)) return unavailable(400);
  }
  if (params.has("key") && params.get("key") !== key) return unavailable(403);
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
