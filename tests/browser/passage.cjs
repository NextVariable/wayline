// Explicit opt-in loopback only. No real account, no calendar and no AI calls.
const { chromium } = require(process.env.WAYLINE_PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const origin = "http://127.0.0.1:19031/";
const dest = process.env.WAYLINE_SCREENSHOTS;
(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
  const errors = [];
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      timezoneId: "Asia/Shanghai",
    });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => errors.push(e.name));
    p.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/")) errors.push("unexpected API");
    });
    const click = (name) => p.getByRole("button", { name, exact: true }).click();
    const shot = async (name) => {
      if (dest) await p.screenshot({ path: dest + "/" + name + ".png" });
    };
    await p.clock.setFixedTime(new Date("2026-12-05T02:00:00Z"));
    await p.goto(origin, { waitUntil: "domcontentloaded" });
    await p.locator(".demo-banner").first().waitFor();
    await p.locator(".amap-container canvas").first().waitFor();
    await click("问 Wayline");
    await p.getByLabel("提问", { exact: true }).fill("下一站去哪？");
    await click("发送");
    await p.getByText(/08:50 · 港大经管学院比赛/).waitFor();
    await shot("next");
    await p.getByLabel("提问", { exact: true }).fill("酒店到会议地点要多久？");
    await click("发送");
    await p.getByText(/酒店 · 城际上海虹桥中心酒店/).waitFor();
    await shot("hotel");
    await click("关闭助手");
    await click("添加安排");
    const submit = p.locator(".quick-schedule-form > .primary-action");
    await submit.waitFor();
    for (const [width, height] of [
      [390, 844],
      [375, 812],
      [360, 740],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(400);
      const result = await submit.evaluate((el) => {
        const box = el.getBoundingClientRect(),
          panel = el.closest(".workspace-panel").getBoundingClientRect();
        return {
          controls: el.closest("form").querySelector(".segmented-control").getBoundingClientRect().bottom,
          top: box.top,
          bottom: box.bottom,
          panel: panel.bottom,
          nav: document.querySelector(".workspace-nav")?.getBoundingClientRect().top,
        };
      });
      console.log(width, result);
      assert(result.bottom <= Math.min(result.panel,result.nav??height,height) && result.bottom - result.top >= 44);
      assert(result.controls<=result.top, "save must leave room for type selection");
      await shot("save-" + width);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    for (const dir of ["A", "B"]) {
      await p.goto(origin + "?route=" + dir, { waitUntil: "domcontentloaded" });
      await p.getByText("16:34", { exact: true }).first().waitFor();
      await p.locator(".map-callout[aria-pressed=true]").waitFor();
      const check = async () => {
        await p.waitForTimeout(850);
        const problems = await p.evaluate(() => {
          const visible = [
            ...document.querySelectorAll(".atlas-caption,.map-callout,.passage-panel,.passage-tools,.passage-head"),
          ].filter((n) => getComputedStyle(n).visibility === "visible" && n.offsetWidth);
          const boxes = visible.map((el) => el.getBoundingClientRect());
          return boxes.flatMap((b, i) => {
            const el = visible[i];
            if (
              el.matches(".atlas-caption,.map-callout") &&
              (b.left < 0 || b.right > innerWidth || el.scrollWidth > el.clientWidth + 1)
            )
              return ["clipped " + el.className];
            return boxes
              .slice(i + 1)
              .flatMap((a, j) =>
                a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left
                  ? [el.className + " x " + visible[i + j + 1].className]
                  : [],
              );
          });
        });
        assert.deepEqual(problems, []);
      };
      await check();
      await click("模拟拥堵");
      await p.getByText("16:22", { exact: true }).first().waitFor();
      assert.match(await p.locator(".passage-summary").innerText(), /48/);
      await click(dir === "A" ? "路线 2" : "下一条路线");
      await p.locator('.map-callout[data-choice="1"][aria-pressed=true]').waitFor();
      await check();
      await click("公交地铁");
      await p.locator('.map-callout[aria-label^="地铁公交"][aria-pressed=true]').waitFor();
      await check();
      await click("返回行程");
      await p.locator(".passage-events").waitFor();
      assert.equal(await p.locator(".map-callout").count(), 0);
      await p.locator(".passage-events button").first().click();
      await p.locator(".passage-events button").nth(1).click();
      await p.locator('.map-callout[aria-label^="地铁公交"][aria-pressed=true]').waitFor();
      console.log("PASS", dir);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
