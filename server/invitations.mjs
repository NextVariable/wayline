// A local owner manages this list outside the browser. Never expose it in status responses.
export function parseEmails(value) {
  if (typeof value !== "string") throw new Error("缺少受邀邮箱");
  const entries = value
    .trim()
    .toLowerCase()
    .split(/[,，;；\s]+/);
  if (
    entries.some(
      (s) => !/^[^@\s*<>]+@[^@\s*<>]+\.[^@\s*<>]+$/.test(s) || s.length > 320,
    )
  )
    throw new Error("请输入完整的 Google 邮箱，多个邮箱用逗号分隔");
  return [...new Set(entries)];
}

export function invitePolicy(env) {
  if (env.WAYLINE_INVITED_EMAILS === undefined && env.WAYLINE_LOCAL_MAC !== "1" && env.WAYLINE_HOSTED !== "1")
    return null;
  const list = new Set(parseEmails(env.WAYLINE_INVITED_EMAILS));
  return (email) =>
    typeof email === "string" && list.has(email.trim().toLowerCase());
}

export function needsAccount(path) {
  if (path.startsWith("/_AMapService/")) return true;
  if (!path.startsWith("/api/")) return false;
  return ![
    "/api/auth/me",
    "/api/auth/google/start",
    "/api/auth/google/callback",
    "/api/auth/signout",
  ].includes(path);
}
