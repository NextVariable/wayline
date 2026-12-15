// Opt-in local candidate. Compare the actual visible route, not just a date label.
const {chromium}=require(process.env.WAYLINE_PLAYWRIGHT_MODULE || "playwright");
const assert=require("node:assert/strict");

async function exercise(browser, width) {
  const mobile = width < 700;
  const p = await browser.newPage({
    viewport: {width, height:mobile ? 844 : 900},
    hasTouch:mobile, isMobile:mobile, timezoneId:"Asia/Shanghai",
  });
  const errors = [];
  p.on("pageerror",e=>errors.push(e.name));
  p.setDefaultTimeout(13000);
  const shot=async name=>{
    if(process.env.WAYLINE_SCREENSHOTS)
      await p.screenshot({path:process.env.WAYLINE_SCREENSHOTS+"/"+width+"-"+name+".png"});
  };
  const today=()=>p.getByRole("navigation",{name:"工作区"}).getByRole("button",{name:"今天"}).click();
  const date=async day=>{
    const dates=p.locator(".today-date-browser").first();
    await dates.locator("summary").click();
    await dates.locator("input").fill("2026-12-"+day);
    await p.keyboard.press("Escape");
  };
  await p.goto("http://127.0.0.1:"+(Number(process.env.PORT)||19031)+"/",{waitUntil:"domcontentloaded"});
  const active=p.locator(".map-callout[aria-pressed=true]");
  await active.waitFor();
  await p.waitForTimeout(1100);
  const name=await active.getAttribute("aria-label");
  await date("06");
  await p.locator(".scheduled-ride").first().scrollIntoViewIfNeeded();
  await p.getByText("查看最新订单通知",{exact:false}).first().click();
  await p.locator(".trip-order-state:focus").waitFor();
  await p.waitForTimeout(850);
  await today();
  await date("05");
  await p.waitForTimeout(1600);
  await shot("restored");
  await active.waitFor();
  assert.equal(await active.getAttribute("aria-label"), name);
  const bounds = await active.boundingBox();
  const panel = await p.locator(".workspace-sidebar").boundingBox();
  assert.ok(bounds && panel && (mobile ? bounds.y+ bounds.height <= panel.y : bounds.x>=panel.x+panel.width));
  await p.getByRole("button",{name:"问 Wayline",exact:true}).click();
  for(const q of ["我现在应该出发吗？","哪段路最紧张？"]) {
    await p.getByLabel("提问",{exact:true}).fill(q);
    await p.getByRole("button",{name:"发送",exact:true}).click();
    await p.waitForTimeout(400);
  }
  await shot("decision-ask");
  assert.deepEqual(errors,[]);
  console.log("PASS",width);
  await p.close();
}

(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{for (const width of [390,1440]) await exercise(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e.name,e.message.slice(0,150));process.exitCode=1});
