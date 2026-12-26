import { it, expect } from "vitest";
// @ts-expect-error Native server module.
import { prepareHosted } from "../../server/hosted.mjs";
const env = {
  PUBLIC_ORIGIN: "https://trips.example.org",
  WAYLINE_DATA_DIR: "/private/wayline",
  WAYLINE_INVITED_EMAILS: "first@example.org",
  VITE_AMAP_KEY: "sdk-browser-key",
  AMAP_WEB_SERVICE_KEY: "server",
  VITE_AMAP_SECURITY_CODE: "proxy",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  GMAIL_ORDERS_ENABLED: "1",
  DEEPSEEK_API_KEY: "provider",
  AI_DAILY_BUDGET_USD: "0.50",
  AI_DAILY_CALL_LIMIT: "20",
  AI_BUDGET_ACKNOWLEDGED: "1",
};
it("keeps one durable service ledger and separate account and calendar stores", () => {
  const out = prepareHosted(env);
  expect(out.WEB_ORIGIN).toBe(env.PUBLIC_ORIGIN);
  expect(out.ACCOUNT_DATA_DIR).not.toBe(out.CALENDAR_DATA_DIR);
  expect(out.AI_USAGE_FILE).toBe(env.WAYLINE_DATA_DIR + "/ai-usage.json");
});
it("refuses incomplete, simulated, mixed-origin or unbudgeted deployments", () => {
  for (const field of Object.keys(env))
    expect(() => prepareHosted({ ...env, [field]: "" }), field).toThrow();
  for (const change of [
    { GMAIL_ORDERS_SINGLE_SAMPLE: "1" },
    { WAYLINE_INVITED_EMAILS: "*" },
    { PUBLIC_ORIGIN: "http://app.example.org" },
    { WEB_ORIGIN: "https://other.example.org" },
    { WAYLINE_LOCAL_MAC: "1" },
    { AI_DAILY_CALL_LIMIT: "0" },
    { AI_DAILY_BUDGET_USD: "0" },
    { DEEPSEEK_BASE_URL: "https://example.org" },
    { WAYLINE_DATA_DIR: "./dist" },
  ])
    expect(() => prepareHosted({ ...env, ...change })).toThrow();
});
