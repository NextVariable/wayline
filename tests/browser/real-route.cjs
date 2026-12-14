// Opt-in only. Uses the loopback candidate and a real licensed AMap account.
const {chromium}=require(process.env.WAYLINE_PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
 try {
  const p=await browser.newPage({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai'});
  p.setDefaultTimeout(20000);
  const issues=[],routes=new Map();
  p.on('pageerror',e=>issues.push(e.name));
  p.on('response',async r=>{
    const path=new URL(r.url()).pathname;
    if(path.startsWith('/example/') && r.ok())routes.set(path.slice(9),await r.json());
    if(path.startsWith('/api/'))issues.push(path);
  });
  const click=name=>p.getByRole('button',{name,exact:true}).click();
  const snap=async name=>{
    await p.waitForTimeout(1100);
    if(process.env.WAYLINE_SCREENSHOTS) await p.screenshot({path:process.env.WAYLINE_SCREENSHOTS+'/'+name+'.png'});
  };
  await p.goto('http://127.0.0.1:19031/',{waitUntil:'domcontentloaded'});
  await p.locator('.amap-container canvas').first().waitFor();
  for(let i=0;i<100 && routes.size<8;i++)await p.waitForTimeout(250);
  assert.equal(routes.size,8);
  const c=await p.context().newCDPSession(p);
  const {result}=await c.send('Runtime.evaluate',{expression:'window.AMap.Map.prototype'});
  const {objects}=await c.send('Runtime.queryObjects',{prototypeObjectId:result.objectId});
  async function paths(focus){
    const r=await c.send('Runtime.callFunctionOn',{objectId:objects.objectId,returnByValue:true,
      functionDeclaration:'function(){return Array.from(this).flatMap(m=>m.getAllOverlays("polyline").map(l=>({z:l.getOptions().zIndex,path:l.getPath().map(p=>[p.lng,p.lat])})))}'});
    assert.ok(r.result.value,'cannot read live map');
    return r.result.value.filter(v=>!focus||v.z===90).map(v=>v.path);
  }
  function verify(data,lines,choice=0,exact=true){
    assert.equal(data.source,'amap');
    const candidate=data.alternatives[choice];
    const edges=lines=>new Set(lines.flatMap(path=>path.slice(1).map((p,i)=>[...path[i],...p].map(x=>x.toFixed(6)).join(','))));
    const actual=edges(lines),expected=edges(candidate.segments.map(s=>s.path));
    const missing=[...expected].filter(e=>!actual.has(e)).length;
    console.log(data.id,data.mode,choice+1,candidate.distance,'m',expected.size,'edges',missing,'missing');
    assert.ok(expected.size>1);
    assert.equal(missing,0);
    if(exact)assert.equal(actual.size,expected.size,'extra or bridging segments');
  }
  await snap('today-cold');
  verify(routes.get('station-hku/transit'),await paths(true));
  assert.equal(await p.locator('.map-callout[aria-pressed=true]:visible').count(),1);
  verify(routes.get('west-zhangjiang/transit'),await paths(false),0,false);
  await click('行程');await p.locator('.business-trip-list .business-trip-row').first().click();
  await snap('overview');
  const all=await paths(false);
  for(const data of routes.values())verify(data,all,0,false);
  const leg=p.locator('.trip-leg-row').filter({hasText:/西岸国际会展中心.*张江科学之门/});
  const toggle=()=>leg.locator('.leg-summary').click();
  const mode=i=>leg.locator('.leg-modes button').nth(i).click();
  await toggle();await snap('transit');
  verify(routes.get('west-zhangjiang/transit'),await paths(true));
  await mode(2);await leg.locator('.route-variants').waitFor();await snap('taxi');
  const drive=routes.get('west-zhangjiang/driving');
  verify(drive,await paths(true));
  assert.match(await p.locator('.atlas-key').innerText(),/打车.*高德/);
  assert.equal(await leg.locator('.leg-modes button').nth(2).getAttribute('aria-pressed'),'true');
  await p.locator('.map-callout[data-choice="1"]').click();
  await snap('from-map');
  assert.equal(await leg.locator('.route-variants button').nth(1).getAttribute('aria-pressed'),'true');
  verify(drive,await paths(true),1);
  assert.match(await leg.locator('.route-variants button').first().innerText(),/示例 28 分/);
  await leg.locator('.route-variants button').first().click();
  await snap('from-panel');
  verify(drive,await paths(true));
  await leg.locator('.route-variants button').nth(1).click();await snap('alternative');
  verify(drive,await paths(true),1);
  const target='**/example/west-zhangjiang/walking';
  await p.route(target,r=>r.abort());await mode(0);
  const retry=leg.getByText('路线暂不可用，重新规划');await retry.waitFor();await snap('failure');
  await p.unroute(target);
  await Promise.all([p.waitForResponse(r=>r.url().endsWith('/walking') && r.ok()),retry.click()]);
  await retry.waitFor({state:'hidden'});
  await snap('walk');
  verify(routes.get('west-zhangjiang/walking'),await paths(true));
  await toggle();await snap('returned');
  assert.equal((await paths(true)).length,0);
  verify(routes.get('campus-sip/transit'),await paths(false),0,false);
  assert.deepEqual(issues,[]);console.log('PASS');
 } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1});
