// Exercise real HTTP sessions against the hosted build without any external
// network access, credentials or charges. Run after npm run build:hosted.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const data = mkdtempSync(join(tmpdir(), "wayline-hosted-"));
const origin = "https://team.wayline.test";
const host = new URL(origin).host;
process.env = {
  HOST: "127.0.0.1", PORT: "0", PUBLIC_ORIGIN: origin, WAYLINE_DATA_DIR: data,
  WAYLINE_INVITED_EMAILS: "ada@example.test,bob@example.test",
  GOOGLE_CLIENT_ID: "fixture", GOOGLE_CLIENT_SECRET: "fixture-google-secret",
  GMAIL_ORDERS_ENABLED: "1", VITE_AMAP_KEY: "fixture-browser-map",
  VITE_AMAP_SECURITY_CODE: "fixture-security", AMAP_WEB_SERVICE_KEY: "fixture-web",
  DEEPSEEK_API_KEY: "fixture-model", AI_DAILY_CALL_LIMIT: "2",
  AI_DAILY_BUDGET_USD: "0.5", AI_BUDGET_ACKNOWLEDGED: "1",
};
let paid = 0, routes = 0;
globalThis.fetch = async (input, opts = {}) => {
  const u = new URL(input);
  if (u.hostname === "oauth2.googleapis.com") {
    assert.equal(opts.body.get("client_secret"), "fixture-google-secret");
    return Response.json({access_token: opts.body.get("code"), expires_in: 3600, refresh_token:"fixture-refresh", scope:"https://www.googleapis.com/auth/gmail.readonly"});
  }
  if (u.hostname === "openidconnect.googleapis.com") {
    const sub = opts.headers.Authorization.slice(7);
    return Response.json({sub, email: sub + "@example.test", email_verified: true, name: sub});
  }
  if (u.hostname === "webapi.amap.com") {
    assert.equal(u.searchParams.get("key"), "fixture-browser-map");
    assert.equal(u.searchParams.get("jscode"), "fixture-security");
    return Response.json({ok: true});
  }
  if (u.hostname === "restapi.amap.com" && u.pathname === "/v5/direction/driving") {
    assert.equal(u.searchParams.get("key"), "fixture-web");
    routes++;
    return Response.json({status: "1", route: {paths: [{cost: {duration: "600"}, distance: "1500",
      steps: [{polyline: "121.41,31.2;121.48,31.22"}]}]}});
  }
  if (u.hostname === "api.deepseek.com") {
    assert.equal(new Headers(opts.headers).get("authorization"), "Bearer fixture-model");
    paid++;
    return Response.json({model: "deepseek-flash", choices: [{finish_reason: "stop",
      message: {content: JSON.stringify({message: "收到问题。"})}}],
      usage: {prompt_tokens: 12, completion_tokens: 5}});
  }
  throw Error("Unexpected provider " + u.hostname + u.pathname);
};

let server;
function device() {
  const cookies = new Map();
  return async (path, payload, expected = 200, extra = {}) => new Promise((resolve, reject) => {
    const req = request({hostname: "127.0.0.1", port: server.address().port, path,
      method: payload === undefined ? "GET" : path === "/api/workspace" ? "PUT" : "POST",
      headers: {host, origin, "sec-fetch-site": "same-origin", "content-type": "application/json",
        cookie: Array.from(cookies, ([k,v]) => k+"="+v).join("; "), ...extra}}, (res) => {
      for (const c of res.headers["set-cookie"] ?? []) {
        const [k,v] = c.split(";")[0].split("=");
        if (v) cookies.set(k, v); else cookies.delete(k);
      }
      let body = "";
      res.setEncoding("utf8");
      res.on("data", chunk => body += chunk);
      res.on("end", () => {
        try {
          assert.doesNotMatch(body, /fixture-(google-secret|security|web|model|refresh)/);
          assert.equal(res.statusCode, expected, path.split("?")[0]+" "+res.statusCode+" "+body.slice(0,140));
          resolve(res.headers["content-type"]?.includes("application/json") ? JSON.parse(body) : body);
        } catch (e) { reject(e); }
      });
    });
    req.on("error", reject);
    req.end(JSON.stringify(payload));
  });
}

async function login(user, allowed = true) {
  const api = device();
  const auth = new URL((await api("/api/auth/google/start", {})).url);
  assert.equal(auth.searchParams.get("redirect_uri"), origin + "/api/auth/google/callback");
  await api("/api/auth/google/callback?state="+auth.searchParams.get("state")+"&code="+user,
    undefined, allowed ? 303 : 403);
  const me = await api("/api/auth/me");
  assert.equal(me.signedIn, allowed);
  return {api, owner: allowed ? "google:"+me.account.id : null};
}

try {
  await import("../../scripts/start-hosted.mjs");
  ({server} = await import("../../server/index.mjs"));
  if (!server.listening) await once(server, "listening");
  const guest = device();
  const home = await guest("/");
  assert.match(home, /name="wayline-build" content="hosted"/);
  assert.doesNotMatch(home, /fixture-browser-map/);
  await guest("/api/route", {}, 401);
  await guest("/api/ai/status", {}, 401);
  await guest("/_AMapService/v4/map/styles", undefined, 401);
  await guest("/api/auth/google/start", {}, 403, {origin:"https://other.test"});
  await login("uninvited", false);
  const a = await login("ada"), b = await login("bob");
  assert.notEqual(a.owner, b.owner);
  const next = await login("ada");
  assert.equal(next.owner, a.owner);
  const save = {baseVersion:0, workspace:{format:"whereto-workspace",version:1, note:"ada only"}};
  await a.api("/api/workspace", save);
  assert.deepEqual((await next.api("/api/workspace")).workspace, save.workspace);
  assert.equal((await b.api("/api/workspace")).workspace, null);
  await next.api("/api/workspace", save, 409);
  await b.api("/api/calendar/google/status?owner="+a.owner, undefined, 401);
  await b.api("/api/ai/status", {owner:a.owner}, 403);
  const question = owner => ({owner, context:{}, messages:[{role:"user",content:"帮我准备一份会前提纲"}]});
  for (const {api,owner} of [a,b]) {
    assert.match(await api("/"), /fixture-browser-map/);
    assert.equal((await api("/_AMapService/v4/map/styles")).ok, true);
    const mail = await api("/api/auth/gmail/status");
    assert.ok(mail.enabled && !mail.connected);
    const trip = await api("/api/route", {mode:"driving", places:[
      {name:"A",lng:121.41,lat:31.2}, {name:"B",lng:121.48,lat:31.22}]});
    assert.match(JSON.stringify(trip), /amap/i);
    assert.ok((await api("/api/ai/copilot", question(owner))).ok);
  }
  const gmail = new URL((await a.api("/api/auth/gmail/start", {})).url);
  assert.match(gmail.searchParams.get("scope"), /gmail.readonly/);
  await a.api("/api/auth/google/callback?state="+gmail.searchParams.get("state")+"&code=ada", undefined, 303);
  assert.equal((await next.api("/api/auth/gmail/status")).connected, true);
  assert.equal((await b.api("/api/auth/gmail/status")).connected, false);
  assert.ok(routes > 0);
  await a.api("/api/ai/copilot", question(a.owner), 429);
  assert.equal(paid, 2);
  console.log("PASS hosted R3: invitations, device identity, isolation, shared map, routes and AI cap (stub providers)");
} finally {
  server?.close();
  server?.closeAllConnections();
  rmSync(data, {recursive:true,force:true});
}
