// Opt-in local candidate. The two failure probes abort requests before they leave Chrome.
const { chromium } = require(process.env.WAYLINE_PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const url = "http://127.0.0.1:19031/?route=plus&basemap=sky";
(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
  try {
    for (const width of [1440, 390]) {
      const mobile = width === 390;
      const p = await browser.newPage({
        viewport: { width, height: mobile ? 844 : 900 },
        timezoneId: "Asia/Shanghai",
        hasTouch: mobile,
        isMobile: mobile,
      });
      const issues = [],
        responses = new Map();
      const btn = (name) => p.getByRole("button", { name, exact: true });
      const active = p.locator(".map-callout[aria-pressed=true]");
      const deadline = p.locator(".deadline strong");
      const click = (name) => btn(name).click();
      const shot = async (label) => {
        if (process.env.WAYLINE_SCREENSHOTS)
          await p.screenshot({ path: process.env.WAYLINE_SCREENSHOTS + "/" + width + "-" + label + ".png" });
      };
      p.setDefaultTimeout(16000);
      p.on("pageerror", (e) => issues.push(e.name));
      p.on("response", async (r) => {
        const path = new URL(r.url()).pathname;
        if (path.startsWith("/api/")) issues.push("private endpoint");
        if (path.startsWith("/example/west-zhangjiang/") && r.ok())
          responses.set(path.split("/").at(-1), await r.json());
      });
      let unblock;
      const held = new Promise((done) => {
        unblock = done;
      });
      await p.route("**/example/west-zhangjiang/walking", async (r) => {
        await held;
        await r.abort();
      });
      await p.route("**/_AMapService/config", (r) => r.abort(), { times: 1 });
      await p.route("**/example/west-zhangjiang/driving", (r) => r.abort(), { times: 1 });
      await p.goto(url, { waitUntil: "domcontentloaded" });
      await btn("重新加载地图").waitFor();
      await btn("重新查询").waitFor();
      await shot("cold-failure");
      await click("重新查询");
      await deadline.waitFor();
      await click("重新加载地图");
      await active.waitFor();
      await p.waitForTimeout(1500);
      const c = await p.context().newCDPSession(p);
      const { result } = await c.send("Runtime.evaluate", { expression: "window.AMap.Map.prototype" });
      const { objects } = await c.send("Runtime.queryObjects", { prototypeObjectId: result.objectId });
      const read = async () => {
        const { result } = await c.send("Runtime.callFunctionOn", {
          objectId: objects.objectId,
          returnByValue: true,
          functionDeclaration:
            'function(){const m=this[0],c=m.getCenter();return {camera:[c.lng,c.lat,m.getZoom()],paths:m.getAllOverlays("polyline").filter(l=>l.getOptions().zIndex===90).map(l=>l.getPath().map(p=>[p.lng,p.lat]))}}',
        });
        return result.value;
      };
      const edges = (lines) =>
        new Set(
          lines.flatMap((path) =>
            path.slice(1).map((p, i) => [...path[i], ...p].map((x) => x.toFixed(6)).join(",")),
          ),
        );
      const verify = async (mode, index = 0) => {
        await active.waitFor();
        await p.waitForTimeout(900);
        const r = responses.get(mode);
        assert.equal(r.source, "amap");
        const expected = edges(r.alternatives[index].segments.map((s) => s.path)),
          actual = edges((await read()).paths);
        console.log(width, mode, index, actual.size, expected.size);
        assert.ok(expected.size > 1);
        assert.deepEqual(actual, expected);
        const collisions = await p.evaluate(() => {
          const nodes = Array.from(
            document.querySelectorAll(".atlas-caption,.map-callout,.passage-panel,.passage-tools,.passage-head"),
          ).filter((n) => getComputedStyle(n).visibility === "visible" && n.offsetWidth);
          return nodes.flatMap((n, i) => {
            const a = n.getBoundingClientRect();
            if (a.left < 0 || a.right > innerWidth + 1 || n.scrollWidth > n.clientWidth + 1)
              return [n.className + " clipped"];
            return nodes
              .slice(i + 1)
              .filter((m) => {
                const b = m.getBoundingClientRect();
                return b.top < a.bottom && b.bottom > a.top && b.left < a.right && b.right > a.left;
              })
              .map((m) => n.className + " / " + m.className);
          });
        });
        assert.deepEqual(collisions, []);
      };
      await shot("start");
      await verify("driving");
      assert.equal(await deadline.textContent(), "16:34");
      await click("步行");
      await p.getByText(/正在查步行路线/).waitFor();
      await verify("driving");
      await shot("pending");
      await click("取消");
      unblock();
      await p.waitForTimeout(300);
      assert.equal(await p.locator(".route-wait").count(), 0);
      await click("步行");
      await btn("重试").waitFor();
      await shot("failure");
      assert.match(await active.innerText(), /28/);
      await click("关闭");
      await click("模拟拥堵");
      assert.equal(await deadline.textContent(), "16:22");
      assert.match(await active.innerText(), /40/);
      assert.equal(await p.locator(".deadline b").last().textContent(), "7");
      await shot("peak");
      await click("恢复模拟");
      await click("地铁公交");
      await btn("地铁公交").and(p.locator("[aria-pressed=true]")).waitFor();
      await verify("transit");
      await shot("transit");
      await click("打车");
      await p.waitForTimeout(900);
      const alt = p.locator('.map-callout[data-choice="1"]');
      if (await alt.isVisible()) await alt.click();
      else await click("路线 2");
      await verify("driving", 1);
      await shot("alternative");
      if (!mobile) {
        await click("放大");
        await p.waitForTimeout(900);
      }
      const before = (await read()).camera;
      await click("返回行程");
      await p.locator(".journey-day").waitFor();
      await shot("overview");
      assert.match(await p.locator(".journey-day").innerText(), /酒店入住/);
      await p.waitForTimeout(1000);
      await shot("day");
      await click("返回通勤");
      await p.waitForTimeout(1100);
      assert.equal(await btn("路线 2").getAttribute("aria-pressed"), "true");
      const after = (await read()).camera;
      console.log(width, "restore", before, after);
      assert.ok(before.every((n, i) => Math.abs(n - after[i]) < 0.0001));
      await click("查看全程");
      await p.waitForTimeout(1100);
      await click("切换明暗");
      await p.waitForTimeout(2000);
      await shot("night");
      await verify("driving", 1);
      const framed = (await read()).camera;
      const pin = p.locator(".map-marker-button[aria-label*='张江科学之门']").first();
      if (mobile) await pin.tap();
      else await pin.click();
      await p.waitForTimeout(1000);
      assert.equal(await p.locator(".decision-points button").last().getAttribute("aria-pressed"), "true");
      const closeup = (await read()).camera;
      console.log(width, "pin zoom", framed[2], closeup[2]);
      assert.ok(closeup[2] >= 14.9, 'pin should reach street level');
      await click("返回上一级");
      await p.waitForTimeout(800);
      assert.equal(await btn("路线 2").getAttribute("aria-pressed"), "true");
      if (mobile) {
        const grip = p.locator(".today-sheet-grip");
        await grip.tap();
        await p.locator('[data-sheet="full"]').waitFor();
        await p.waitForTimeout(700);
        assert.equal(await btn("查看全程").isVisible(), false);
        await grip.tap();
        await p.locator('[data-sheet="peek"]').waitFor();
        await p.waitForTimeout(700);
        assert.equal(await btn("查看全程").isVisible(), true);
      }
      if (!mobile) {
        const doc = await p.evaluateHandle(() => document);
        await p.locator(".wordmark").click();
        const dates = p.locator(".today-date-browser").first();
        await dates.waitFor();
        assert.ok(await p.evaluate((d) => d === document, doc));
        for (const [day, place] of [
          ["06", "城际上海虹桥中心酒店"],
          ["05", "港大经管学院上海中心"],
        ]) {
          await dates.locator("summary").click();
          await dates.locator("input").fill("2026-12-" + day);
          await p.keyboard.press("Escape");
          await p.locator(".atlas-caption:visible").filter({ hasText: place }).first().waitFor();
          await shot("date" + day);
        }
      }
      assert.deepEqual(issues, []);
      console.log("PASS", width);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(
    e.name,
    e.message.slice(0, 500).replace(/[a-f0-9]{24,}/gi, "…"),
    e.stack
      .split("\n")
      .filter((l) => l.includes("decision.cjs"))
      .slice(-2),
  );
  process.exitCode = 1;
});
