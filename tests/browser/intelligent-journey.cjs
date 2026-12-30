// Local opt-in only. Uses the candidate's real AMap allowance with public demo POIs.
const { chromium } = require(process.env.WAYLINE_PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const dir = process.env.WAYLINE_SCREENSHOTS;
const url = "http://127.0.0.1:19031/?route=plus";
const viewportHeights = { 360: 780, 375: 812, 390: 844, 430: 932, 768: 1024, 1024: 768, 1920: 1080, 1280: 800, 1440: 900 };
const edges = (paths) =>
  new Set(
    paths.flatMap((path) => path.slice(1).map((p, i) => [...path[i], ...p].map((x) => x.toFixed(6)).join(","))),
  );
async function run(b, width) {
  const mobile = width < 700,
    viewport = { width, height: viewportHeights[width] },
    reduced = [360, 1280].includes(width);
  const capture = dir && [390, 1440, 1280].includes(width);
  const p = await b.newPage({
    viewport,
    hasTouch: mobile,
    isMobile: mobile,
    timezoneId: "Asia/Shanghai",
    reducedMotion: reduced ? "reduce" : "no-preference",
    ...(capture ? { recordVideo: { dir, size: viewport } } : {}),
  });
  const errors = [],
    responses = new Map();
  const wait = (t) => p.waitForTimeout(t);
  const shot = async (name) => {
    if (dir) await p.screenshot({ path: dir + "/" + width + "-" + name + ".png" });
  };
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const press = async (l) => {
    if (mobile) await l.tap();
    else await l.click();
  };
  const tap = async (name, t = 780) => {
    await press(btn(name));
    await wait(t);
  };
  const active = p.locator(".map-callout[aria-pressed=true]");
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.name));
  p.on("response", async (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith("/api/")) errors.push("private endpoint");
    if (path.startsWith("/example/") && r.ok()) {
      const v = await r.json();
      responses.set(v.id + "/" + v.mode, v);
      if (r.headers()["cache-control"] !== "no-store") errors.push("cached response");
    }
  });
  await p.goto(url, { waitUntil: "domcontentloaded" });
  await active.waitFor();
  await p.locator(".map-tile-status").waitFor({ state: "detached" });
  await wait(1200);
  const c = await p.context().newCDPSession(p);
  const { result } = await c.send("Runtime.evaluate", { expression: "window.AMap.Map.prototype" });
  const { objects } = await c.send("Runtime.queryObjects", { prototypeObjectId: result.objectId });
  const read = async () =>
    (
      await c.send("Runtime.callFunctionOn", {
        objectId: objects.objectId,
        returnByValue: true,
        functionDeclaration:
          'function(){const m=this[0],c=m.getCenter(),layers=m.getAllOverlays("polyline");return {camera:[c.lng,c.lat,m.getZoom()],paths:layers.filter(l=>l.getOptions().zIndex===90).map(l=>l.getPath().map(p=>[p.lng,p.lat])),dashed:layers.some(l=>l.getOptions().strokeStyle==="dashed")}}',
      })
    ).result.value;
  const check = async (id, index = 0) => {
    await active.waitFor();
    await wait(800);
    const r = responses.get(id);
    assert.equal(r?.source, "amap");
    const e = edges(r.alternatives[index].segments.map((s) => s.path));
    assert.ok(e.size > 1);
    assert.deepEqual(edges((await read()).paths), e);
    assert.equal(await p.locator(".amap-container").count(), 1);
    const problems = await p.evaluate(() => {
      const nodes = Array.from(
        document.querySelectorAll(".atlas-caption,.map-callout,.passage-head,.passage-tools,.passage-panel"),
      ).filter((e) => e.offsetWidth && getComputedStyle(e).visibility === "visible");
      return nodes.flatMap((el, i) => {
        const a = el.getBoundingClientRect();
        if (a.right > innerWidth + 1 || a.left < -1 || el.scrollWidth > el.clientWidth + 1)
          return [el.className + " cropped"];
        return nodes
          .slice(i + 1)
          .filter((e) => {
            const b = e.getBoundingClientRect();
            return b.top < a.bottom && a.top < b.bottom && b.left < a.right && a.left < b.right;
          })
          .map((e) => e.className + " overlaps " + el.className);
      });
    });
    if (await p.locator("[data-night=false]").count()) await shot(id.replace("/", "-") + "-" + index);
    console.log(width, id, index, e.size, problems);
    assert.deepEqual(problems, []);
  };
  const verifyMain = () => check("west-zhangjiang/driving");
  await verifyMain();
  const margin = async (n) => assert.equal(await p.locator(".deadline b").last().innerText(), String(n));
  if ([1440, 390, 1280].includes(width)) {
    if (mobile) {
      const drag = async (dy, state) => {
        const g = await p.locator(".today-sheet-grip").boundingBox(),
          y = g.y + 21;
        const send = (type, n) =>
          c.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: type === "touchEnd" ? [] : [{ x: width / 2, y: y + n }],
          });
        await send("touchStart", 0);
        for (let i = 1; i <= 20; i++) {
          await send("touchMove", dy * (0.5 - 0.5 * Math.cos((Math.PI * i) / 20)));
          await wait(12);
        }
        await send("touchEnd", 0);
        await wait(690);
        assert.equal(await p.locator(".passage-panel").getAttribute("data-sheet"), state);
      };
      await drag(241, "peek");
      await drag(-246, "half");
      await drag(-276, "full");
      await shot("expanded");
    }
    await tap("问这段路");
    await tap("活动晚结束 15 分钟会怎样？");
    await margin(4);
    await shot("what-if");
    await tap("模拟拥堵");
    await margin(8);
    assert.match(await p.locator(".deadline").innerText(), /提前 2 分[\s\S]*17:18[\s\S]*缓冲缺口/);
    await shot("short");
    await press(p.locator(".scenario-note"));
    await wait(840);
    await margin(7);
    await tap("恢复模拟");
    await margin(19);
    await tap("地铁公交");
    await check("west-zhangjiang/transit");
    await tap("打车");
    await tap("路线 2");
    await check("west-zhangjiang/driving", 1);
    await tap("返回行程");
    await p.getByText(/已显示 5 段市内路线/).waitFor();
    await wait(850);
    assert.ok((await read()).dashed);
    await shot("journey");
    const pick = async (id) => {
      await press(p.locator('[data-id^="' + id + '"]'));
      await wait(970);
    };
    const dayCam = (await read()).camera;
    await pick("demo-sh-arrive");
    await check("station-hku/driving");
    await p.goBack();
    await p.locator(".journey-day").waitFor();
    await wait(800);
    const after = (await read()).camera;
    console.log(width, "day camera", dayCam, after);
    assert.ok(dayCam.every((x, i) => Math.abs(x - after[i]) < 0.0001));
    await pick("demo-lunch");
    await check("hku-west/driving");
    await tap("返回行程", 1100);
    const hotel = p.locator('.map-marker-button[aria-label*="城际上海虹桥中心酒店"]').first();
    await press(hotel);
    await wait(1500);
    assert.ok((await read()).camera[2] > 9.5 && (await read()).camera[2] < 14, "one hotel tap should show the entire route");
    await check("zhangjiang-hotel/driving");
    await tap("返回行程");
    await pick("demo-expo");
    await check("west-zhangjiang/driving", 1);
    await tap("路线 1");
    if (!mobile) {
      await tap("放大");
      await p.mouse.move(width * 0.75, 245);
      await p.mouse.down();
      await p.mouse.move(width * 0.63, 334, { steps: 30 });
      await p.mouse.up();
      await wait(600);
      await tap("查看全程");
    }
    for (const name of ["地铁公交", "自驾", "打车"]) await tap(name, 90);
    await verifyMain();
  }
  if (reduced) assert.equal(await p.locator(".route-cursor").count(), 0);
  await tap("切换明暗", 2000);
  await shot("dark");
  await verifyMain();
  if (width === 1440) {
    await press(p.locator(".wordmark"));
    await p.locator(".today-date-browser").first().waitFor();
    await wait(1000);
    await p.keyboard.press("/");
    const search = p.getByRole("combobox", { name: "搜索地点" });
    await search.fill("西岸");
    await press(p.getByRole("option", { name: /西岸国际会展中心/ }).first());
    await wait(860);
    await shot("place");
    await tap("返回搜索结果");
    assert.equal(await search.inputValue(), "西岸");
    await search.press("Escape");
    await search.press("Escape");
    await wait(720);
    assert.equal(await search.isVisible(), false);
  }
  assert.deepEqual(errors, []);
  console.log("PASS", width);
  await p.close();
  if (capture) await p.video().saveAs(dir + "/journey-" + width + ".webm");
}
(async () => {
  const b = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
  try {
    for (const width of (process.env.WAYLINE_WIDTHS || "1440,390,1280,360,375,430").split(","))
      await run(b, +width);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(
    e.name,
    e.message.slice(0, 260).replace(/[a-f0-9]{24,}/gi, "…"),
    e.stack
      .split("\n")
      .filter((s) => s.includes("journey.cjs"))
      .slice(-3),
  );
  process.exitCode = 1;
});
