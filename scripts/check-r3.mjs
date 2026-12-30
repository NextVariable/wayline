// Offline preflight for a single set of R3 provider settings. Never print values.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { readAiConfig } from "../server/ai/config.mjs";

const args = process.argv.slice(2);
if (args.length > 1) {
  console.error("用法 npm run check:r3 -- [配置文件路径]");
  process.exit(2);
}
let env;
try {
  env = args.length ? parseEnv(readFileSync(args[0],"utf8")) : process.env;
} catch {
  console.error("无法读取指定的配置文件。未改动或上传任何内容。");
  process.exit(2);
}
const value = key => String(env[key] ?? "").trim();
const hex = x => /^[a-f0-9]{32}$/i.test(x);
const field = (...names) => {
  const values = [...new Set(names.map(value).filter(Boolean))];
  return values.length===1 ? values[0] : "";
};
const browser = field("VITE_AMAP_KEY","AMAP_JS_KEY");
const security = field("VITE_AMAP_SECURITY_CODE","AMAP_JS_SECURITY_CODE");
const route = field("AMAP_WEB_SERVICE_KEY","AMAP_KEY");
const style = field("VITE_AMAP_DAY_STYLE","WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE").replace(/^amap:\/\/styles\//i,"");
const oauth = !!(value("GOOGLE_CLIENT_ID") && value("GOOGLE_CLIENT_SECRET"));
const ai = readAiConfig(env);
const calls = Number(env.AI_DAILY_CALL_LIMIT);
function check(label, ok, problem){
  console.log(label+"　"+(ok?"字段齐全":problem));
  if(!ok) process.exitCode=1;
}
console.log("R3 私有站配置核对 · 离线检查，未请求供应商，未验证登录或额度");
check("高德地图", hex(browser)&&hex(security)&&browser!==security, "检查 JS Key 和安全码是否独立、完整，同类字段不能冲突");
check("GeoHUB 日间样式", hex(style)&&![browser,security,route].includes(style), "缺少独立样式编号或格式有误，无法核对专属底图");
check("高德路线", hex(route)&&![browser,security].includes(route), "检查独立的 Web 服务 Key");
check("Google Calendar 和 Gmail", oauth, "缺少 Google OAuth 客户端 ID 或密钥");
console.log("Google 还需在控制台登记两个本站回调，并由使用者分别只读授权。");
check("DeepSeek", ai.configured && ai.baseUrl==="https://api.deepseek.com", "检查密钥和官方服务地址");
check("原有用量限制", ai.dailyBudgetUsd>0 && ai.budgetAcknowledged && !ai.disabled && Number.isSafeInteger(calls)&&calls>0, "核对原有日预算、次数、确认标志与停用开关");
