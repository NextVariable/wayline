// Opt-in smoke test for the loopback synthetic workspace only.
const { chromium } = require(process.env.WAYLINE_PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");

async function verify(browser, width, height) {
  const mobile = width < 700;
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile, timezoneId: "Asia/Shanghai"
  });
  const errors = [];
  page.setDefaultTimeout(7000);
  page.on("pageerror", error => errors.push(error.name));
  await page.route("**/api/**", route => {
    errors.push("unexpected API call");
    return route.abort();
  });
  const press = node => mobile ? node.tap() : node.click();
  const click = name => press(page.getByRole("button", {name, exact:true}));
  const field = page.getByRole("combobox", {name:"搜索地点"});
  const nav = name => press(page.getByRole("navigation",{name:"工作区"}).getByRole("button",{name, exact:true}));
  try {
    await page.goto("http://127.0.0.1:19031/", {waitUntil:"domcontentloaded"});
    assert.equal(await page.locator('meta[name="wayline-example"]').getAttribute("content"),"local");
    await page.locator(".amap-container canvas").first().waitFor();
    for(const area of ["历史","行程","今天"]) {
      await nav(area);
      await click("搜索与收藏");
      await field.fill("西岸");
      await press(page.getByRole("option", {name:/西岸国际会展中心/}).first());
      await page.locator(".place-detail h1").filter({hasText:"西岸国际会展中心"}).waitFor();
      await click("返回搜索结果");
      assert.equal(await field.inputValue(),"西岸");
      await click("关闭搜索");
      await field.waitFor({state:"hidden"});
    }
    const date = page.locator(".today-date-browser").first();
    await press(date.locator("summary"));
    await date.locator("input").fill("2026-12-06");
    await page.keyboard.press("Escape");
    assert.match(await page.locator(".scheduled-ride").innerText(), /G7376.*24 分钟/);
    await press(page.getByText("查看最新订单通知").first());
    await page.locator(".trip-order-state:focus").waitFor();
    assert.match(await page.locator(".business-trips-panel").innerText(),/G7376[\s\S]*G7370/);
    await nav("今天");
    await click("添加安排");
    await click("描述安排");
    await page.getByLabel("直接描述你的安排").fill("12月6日14:00在长江商学院上海校区与团队讨论合作，15:00结束");
    await click("解析安排");
    for(const [id,value] of [["date","2026-12-06"],["time","14:00"],["end-time","15:00"]])
      assert.equal(await page.locator("#schedule-"+id).inputValue(),value);
    await page.locator("#schedule-content").fill("团队合作讨论");
    await click("保存安排");
    await page.getByText("团队合作讨论",{exact:true}).first().waitFor();
    assert.deepEqual(errors,[]);
    console.log("PASS workspace",width);
  } finally {
    await page.close();
  }
}
(async()=>{
  const browser=await chromium.launch({channel:"chrome", args:["--no-proxy-server"]});
  try {
    await verify(browser,1440,900);
    await verify(browser,390,844);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error.name,error.message.slice(0,220).replace(/[a-f0-9]{24,}/gi,"…"));process.exitCode=1;});
