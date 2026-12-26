import { localInvites } from "./mac-invites.mjs";
import { homedir } from "node:os";
import { readFileSync, lstatSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { parseEnv } from "node:util";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { readAiConfig } from "../server/ai/config.mjs";
import { openCalendarVault } from "../server/calendar-vault.mjs";
const env = process.env;
const old = join(homedir(), "Desktop", "wayline-rc3");
const isMac = process.platform === "darwin";
const stop = (msg) => {
  console.error(msg);
  process.exit(1);
};
const validFile = (p) => {
  try {
    return lstatSync(p).isFile();
  } catch {
    return false;
  }
};
const appEnv = (dir) =>
  [".env.local", ".env"].filter((f) => validFile(join(dir, f)));
const isProject = (dir) => {
  try {
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    return /wayline|whereto/i.test(pkg.name || "") && appEnv(dir).length > 0;
  } catch {
    return false;
  }
};
function choose() {
  if (!isMac) stop("未找到原 Wayline 项目。");
  const r = spawnSync(
    "/usr/bin/osascript",
    [
      "-e",
      'POSIX path of (choose folder with prompt "请选择原来运行 Wayline 的项目目录，包含配置和原账号资料。不要选择刚解压的启动包。")',
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) stop("已取消，没有启动。");
  return r.stdout.trimEnd();
}
// Inspect only Wayline checkouts in the user's usual project folders. Never merge
// credentials or vaults from different installations.
function discover() {
  const homes = [
    "Desktop",
    "Documents",
    "Developer",
    "Projects",
    "Code",
    "Documents/GitHub",
    "Desktop/GitHub",
    "",
  ];
  const matches = new Set();
  for (const dir of homes) {
    const base = join(homedir(), dir);
    try {
      for (const entry of readdirSync(base, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/^wayline(?:$|[-_. ])/i.test(entry.name))
          continue;
        const candidate = join(base, entry.name);
        if (isProject(candidate)) matches.add(candidate);
      }
    } catch {
      /* Some Mac folders require an explicit selection. */
    }
  }
  const paired = Array.from(matches).filter((root) =>
    ["accounts/", ""].every((prefix) =>
      ["calendar.key", "calendar.enc"].every((f) =>
        validFile(join(root, ".wayline-private", prefix + f)),
      ),
    ),
  );
  if (paired.length === 1) return paired[0];
  if (matches.size === 1) return [...matches][0];
  if (paired.length > 1)
    console.log("找到多份原账号，请选择你上次登录的 Wayline 目录。");
  return choose();
}
async function main() {
  if (isMac && process.argv[2] === "--manage-invites") {
    const list = await localInvites({ edit: true });
    console.log("本机可用账号数 " + list.length + "。请重启 Wayline 后使用。");
    return;
  }
  const root = resolve(
    process.argv[2] ||
      (isProject(old) &&
      validFile(join(old, ".wayline-private/accounts/calendar.enc")) &&
      validFile(join(old, ".wayline-private/calendar.enc"))
        ? old
        : discover()),
  );
  if (!isProject(root))
    stop(
      "所选文件夹缺少原 Wayline 项目或配置文件。请用本机 Codex 查找旧项目。",
    );
  process.chdir(root);
  const vars = Object.create(null);
  const files = appEnv(root);
  for (const file of files.reverse())
    Object.assign(vars, parseEnv(readFileSync(file, "utf8")));
  // Pass only recognized Wayline options, never execute the contents of a dotenv file.
  const allowed =
    /^(ACCOUNT_DATA_DIR|AI_[A-Z_]+|AMAP_[A-Z_]+|API_[A-Z_]+|CALENDAR_(DATA|PLACES)_DIR|DEEPSEEK_[A-Z_]+|GMAIL_ORDERS_(ENABLED|SINGLE_SAMPLE)|GOOGLE_(CLIENT_ID|CLIENT_SECRET|REDIRECT_URI|SIGNIN_REDIRECT_URI)|RESEARCH_DATA_DIR|TIANDITU_TOKEN|WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE|VITE_(AMAP_KEY|AMAP_SECURITY_CODE|AMAP_DAY_STYLE|TIANDITU_TOKEN)|WEB_ACCESS_PASSWORD|HTTPS?_PROXY|NO_PROXY|NODE_USE_ENV_PROXY)$/;
  for (const key of Object.keys(env))
    if (allowed.test(key) && !/PROXY$/.test(key)) delete env[key];
  for (const [key, v] of Object.entries(vars))
    if (allowed.test(key)) env[key] = v;
  if (
    env.DEEPSEEK_BASE_URL &&
    new URL(env.DEEPSEEK_BASE_URL).origin !== "https://api.deepseek.com"
  )
    stop("原模型地址非 DeepSeek 官方域名，请核实后再启动。");
  const origin = "http://127.0.0.1:8787";
  Object.assign(env, {
    WAYLINE_LOCAL_MAC: "1",
    HOST: "127.0.0.1",
    PORT: "8787",
    PUBLIC_ORIGIN: origin,
    WEB_ORIGIN: origin,
    TRUST_PROXY: "0",
  });
  if (
    (env.GOOGLE_SIGNIN_REDIRECT_URI &&
      env.GOOGLE_SIGNIN_REDIRECT_URI !==
        origin + "/api/auth/google/callback") ||
    (env.GOOGLE_REDIRECT_URI &&
      env.GOOGLE_REDIRECT_URI !== origin + "/api/calendar/google/callback")
  )
    stop(
      "原 Google 回调地址与 127.0.0.1:8787 不一致。请在 Mac 本地核对原来的登录端口，未改动配置。",
    );
  const report = (name, ok) =>
    console.log(name + "   " + (ok ? "已找到配置" : "缺少配置或未启用"));
  console.log("仅检查配置是否存在，实际连接以登录后的同步结果为准。");
  report("高德地图", env.VITE_AMAP_KEY && env.VITE_AMAP_SECURITY_CODE);
  report("高德路线", env.AMAP_WEB_SERVICE_KEY || env.AMAP_KEY);
  const google = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  report("Google 登录和日历", google);
  if (google && env.GMAIL_ORDERS_ENABLED === undefined)
    env.GMAIL_ORDERS_ENABLED = "1";
  report("Gmail 订单", google && env.GMAIL_ORDERS_ENABLED === "1");
  report("DeepSeek 密钥", env.DEEPSEEK_API_KEY);
  report("DeepSeek 原有预算及开关", readAiConfig(env).enabled);
  if (!google)
    stop("缺少 Google 登录配置，未启动。请查找原先连接 Google 的项目目录。");
  const folders = [
    resolve(env.ACCOUNT_DATA_DIR || ".wayline-private/accounts"),
    resolve(env.CALENDAR_DATA_DIR || ".wayline-private"),
  ];
  if (folders[0] === folders[1]) stop("账号和日历目录需要分别核实。");
  // Never generate a replacement key next to an orphaned encrypted store.
  // A new Google sign-in may use an isolated empty location only by explicit choice.
  const filesPerVault = ["calendar.key", "calendar.enc"];
  const complete = (path) =>
    filesPerVault.every((f) => validFile(join(path, f)));
  let reconnect = false;
  if (!folders.every(complete)) {
    if (!isMac) stop("原有加密资料不完整，未覆盖。");
    const answer = spawnSync(
      "/usr/bin/osascript",
      [
        "-e",
        'button returned of (display dialog "找到了 Google 配置，但旧账号或日历资料不完整。可取消后找回配套资料，或在独立目录重新登录并授权。旧资料不会被覆盖，未同步的旧安排不会自动恢复。" buttons {"取消","重新登录"} default button "取消" cancel button "取消" with title "Wayline")',
      ],
      { encoding: "utf8" },
    );
    if (answer.status !== 0 || answer.stdout.trim() !== "重新登录")
      stop("已取消，未修改原有资料。");
    const base = resolve(homedir(), "Library/Application Support/Wayline/R3");
    folders[0] = env.ACCOUNT_DATA_DIR = join(base, "accounts");
    folders[1] = env.CALENDAR_DATA_DIR = join(base, "calendar");
    env.CALENDAR_PLACES_DIR = base;
    env.RESEARCH_DATA_DIR = join(base, "research");
    for (const path of folders) {
      if (
        filesPerVault.some((f) => validFile(join(path, f))) &&
        !complete(path)
      )
        stop("独立目录中的资料不完整，已停止以保护原数据。");
    }
    reconnect = true;
  }
  if (!validFile(resolve(import.meta.dirname, "../dist/index.html")))
    stop("缺少构建产物，请先构建 Mac 版。");
  const probe = createServer();
  probe.listen(8787, "127.0.0.1");
  try {
    await once(probe, "listening");
  } catch {
    stop("本机 8787 端口已占用。为避免两个服务同时写入行程，启动已停止。");
  }
  await new Promise((r) => probe.close(r));
  let suggestion = "";
  for (const path of folders)
    try {
      if (!reconnect || complete(path)) {
        const { data } = await openCalendarVault(path);
        if (path === folders[0]) {
          const accounts = Object.values(data.accounts || {});
          if (accounts.length === 1) suggestion = accounts[0].email || "";
        }
      }
    } catch {
      stop("无法打开原有加密资料，未重置。请检查是否为同一次备份的文件。");
    }
  console.log(
    reconnect
      ? "将使用独立目录重新授权。"
      : "原账号与日历资料可读取。不要同时启动其他本地 Wayline 服务。",
  );
  if (isMac) {
    try {
      const list = await localInvites({ suggestion });
      env.WAYLINE_INVITED_EMAILS = list.join(",");
      console.log("仅限本机邀请名单中的 Google 账号。");
    } catch (e) {
      stop(e.message || "未能载入邀请名单，未启动。");
    }
  }
  const { server } = await import("../server/index.mjs");
  if (!server.listening) await once(server, "listening");
  const res = await fetch(origin + "/healthz", {
    signal: AbortSignal.timeout(4500),
    redirect: "error",
  });
  if (!res.ok || !(await res.json()).ok) stop("服务启动检查失败，已停止。");
  if (env.WEB_ACCESS_PASSWORD) console.log("该项目保留了原访问密码。");
  console.log(
    "请使用曾经连接 Wayline 的 Google 账号，在设置 → 信息来源中核对同步状态。",
  );
  if (isMac) {
    console.log("请保持此窗口开启。按 Control + C 停止。");
    const open = spawnSync(
      "/usr/bin/open",
      ["-a", "Google Chrome", origin + "/?route=r3"],
      { env: { HOME: homedir(), PATH: "/usr/bin:/bin" }, stdio: "ignore" },
    );
    if (open.status !== 0)
      console.log(
        "Chrome 未能自动打开。请在这台 Mac 的 Chrome 打开 " +
          origin +
          "/?route=r3",
      );
  }
}
main().catch(() =>
  stop(
    "启动失败。请在 Mac 的 Codex 本地任务检查项目权限、Node 版本和旧目录。请勿分享密钥或授权文件。",
  ),
);
