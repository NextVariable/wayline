import { createRateLimiter } from "./rate-limit.mjs";
const tiles = createRateLimiter({ limit: 120 });
export async function handleMap(request, response, pathname) {
  if (!pathname.startsWith("/_AMapService/")) return false;
  function fail(status) {
    response.writeHead(status);
    response.end();
    return true;
  }
  if (
    request.method !== "GET" ||
    request.headers["sec-fetch-site"] !== "same-origin" ||
    !tiles.take("map").allowed
  )
    return fail(403);
  const path = pathname.slice("/_AMapService".length);
  if (!["/v4/map/styles", "/v3/log/init", "/v3/log/init/"].includes(path))
    return fail(404);
  const code = process.env.VITE_AMAP_SECURITY_CODE,
    key = process.env.VITE_AMAP_KEY;
  if (!key || !code) return fail(503);
  try {
    const u = new URL(
      path,
      path.includes("styles")
        ? "https://webapi.amap.com"
        : "https://restapi.amap.com",
    );
    u.search = new URL(request.url, process.env.PUBLIC_ORIGIN).search;
    u.searchParams.set("key", key);
    u.searchParams.set("jscode", code);
    const r = await fetch(u, {
      signal: AbortSignal.timeout(9500),
      redirect: "error",
    });
    if (!r.ok) return fail(502);
    const b = Buffer.from(await r.arrayBuffer());
    if (b.includes(code)) return fail(502);
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": r.headers.get("content-type") || "application/json",
    });
    response.end(b);
    return true;
  } catch {
    return fail(503);
  }
}
