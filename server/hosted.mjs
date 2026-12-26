// Online R3 uses a single same-origin backend. Never read a developer's Mac
// configuration or bundle service secrets into the hosted web app.
import { resolve, isAbsolute } from "node:path";
import { readAiConfig } from "./ai/config.mjs";
import { parseEmails } from "./invitations.mjs";

export function prepareHosted(env) {
  const required = [
    "PUBLIC_ORIGIN",
    "WAYLINE_DATA_DIR",
    "WAYLINE_INVITED_EMAILS",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "VITE_AMAP_KEY",
    "VITE_AMAP_SECURITY_CODE",
    "DEEPSEEK_API_KEY",
    "AI_DAILY_BUDGET_USD",
    "AI_DAILY_CALL_LIMIT",
  ];
  const missing = required.filter((k) => !env[k]?.trim());
  if (!(env.AMAP_WEB_SERVICE_KEY || env.AMAP_KEY)?.trim())
    missing.push("AMAP_WEB_SERVICE_KEY");
  if (missing.length) throw new Error("缺少在线版配置 " + missing.join(", "));
  parseEmails(env.WAYLINE_INVITED_EMAILS);
  const origin = new URL(env.PUBLIC_ORIGIN);
  if (
    origin.protocol !== "https:" ||
    origin.origin !== env.PUBLIC_ORIGIN ||
    (env.WEB_ORIGIN && env.WEB_ORIGIN !== origin.origin)
  )
    throw new Error("在线版需要同源 HTTPS 域名");
  if (
    env.WAYLINE_LOCAL_MAC === "1" ||
    env.GMAIL_ORDERS_SINGLE_SAMPLE === "1" ||
    env.GMAIL_ORDERS_ENABLED !== "1"
  )
    throw new Error("在线版需要启用真实 Gmail 订单并关闭示例和本机模式");
  if (!/^[a-z0-9_-]{10,100}$/i.test(env.VITE_AMAP_KEY))
    throw new Error("高德 JS Key 格式无效");
  const ai = readAiConfig(env);
  if (
    !ai.enabled ||
    !Number.isSafeInteger(Number(env.AI_DAILY_CALL_LIMIT)) ||
    Number(env.AI_DAILY_CALL_LIMIT) <= 0 ||
    ai.baseUrl !== "https://api.deepseek.com"
  )
    throw new Error("请核对原有 DeepSeek 预算、授权、次数上限和服务地址");
  const data = env.WAYLINE_DATA_DIR;
  if (!isAbsolute(data)) throw new Error("在线版需要独立的持久化数据目录");
  return {
    WEB_ORIGIN: origin.origin,
    ACCOUNT_DATA_DIR: resolve(data, "accounts"),
    CALENDAR_DATA_DIR: resolve(data, "calendar"),
    CALENDAR_PLACES_DIR: resolve(data, "places"),
    RESEARCH_DATA_DIR: resolve(data, "research"),
    AI_USAGE_FILE: resolve(data, "ai-usage.json"),
  };
}
