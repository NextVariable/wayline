import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import worker, { handlePublicMap } from "./amap-edge.mjs";

const host = "wayline-preview.pages.dev";
const origin = "https://" + host;
const key = "a".repeat(32);
const secret = "b".repeat(32);
const configPath = "/_AMapService/config";
const stylePath = "/_AMapService/v4/map/styles";

function createEnv() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("./quota.sql", import.meta.url), "utf8"));
  return {
    AMAP_PUBLIC_HOSTNAME: host, AMAP_JS_KEY: key, AMAP_JS_SECURITY_CODE: secret, AMAP_STYLE_DAILY_LIMIT: "2",
    AMAP_QUOTA: {
      prepare: sql => ({
        bind: (...values) => ({ first: async () => sqlite.prepare(sql).get(...values) ?? null }),
      }),
    },
  };
}
function request(path, options = {}) {
  return new Request(origin + path, { ...options, headers: { Referer: origin + "/", "Sec-Fetch-Site": "same-origin", ...options.headers } });
}
const unexpectedUpstream = () => assert.fail("unexpected upstream");

test("only the browser Key is returned, and missing quota storage fails closed", async () => {
  const env = createEnv();
  const response = await handlePublicMap(request(configPath), env, unexpectedUpstream);
  assert.deepEqual(await response.json(), { key });
  assert.equal((await handlePublicMap(request(configPath), { ...env, AMAP_QUOTA: undefined })).status, 503);
  assert.equal((await handlePublicMap(request(configPath, { headers: { Referer: "https://elsewhere.example/" } }), env)).status, 403);
});

test("proxy refuses other paths, methods, unexpected queries and foreign keys", async () => {
  const env = createEnv();
  for (const [path, options, status] of [
    ["/_AMapService/v3/direction/driving", {}, 404],
    [stylePath, { method: "POST" }, 405],
    [stylePath + "?jscode=injected", {}, 400],
    [stylePath + "?key=other", {}, 403],
    [stylePath + "?styleid=a&styleid=b", {}, 400],
    [stylePath + "?callback=a%3Balert", {}, 400],
  ]) assert.equal((await handlePublicMap(request(path, options), env, unexpectedUpstream)).status, status);
});

test("style requests use one fixed upstream and consume an atomic shared allowance", async () => {
  const env = createEnv();
  let upstreams = 0;
  const upstream = async (target, opts) => {
    upstreams++;
    assert.equal(target.origin + target.pathname, "https://webapi.amap.com/v4/map/styles");
    assert.equal(target.searchParams.get("jscode"), secret);
    assert.equal(target.searchParams.has("callback"), false);
    assert.equal(opts.redirect, "error");
    return Response.json({ layers: [] });
  };
  const responses = await Promise.all(Array.from({ length: 5 }, () =>
    handlePublicMap(request(stylePath + "?styleid=dark&callback=styles.load"), env, upstream)));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 200, 429, 429, 429]);
  assert.equal(upstreams, 2);
  assert.match(await responses.find(response => response.ok).text(), /^\/\*\*\/ styles\.load\(/);
});

test("upstream errors are sanitized and private APIs never reach the map handler", async () => {
  const response = await handlePublicMap(request(stylePath), createEnv(), async () => Response.json({ secret }));
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), new RegExp(secret));
  const assets = { fetch: async () => new Response(null, { status: 404 }) };
  assert.equal((await worker.fetch(request("/api/auth/me"), { ASSETS: assets })).status, 404);
});
