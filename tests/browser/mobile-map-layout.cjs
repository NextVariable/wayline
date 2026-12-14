const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require(process.env.WAYLINE_PLAYWRIGHT_MODULE || 'playwright');
const dest = process.env.WAYLINE_SCREENSHOTS;
// Run against a Wayline public-preview build served locally.
const origin = process.env.WAYLINE_BROWSER_URL || 'http://127.0.0.1:18991/';
const mapProxy = process.env.WAYLINE_TEST_MAP_PROXY;
(async () => {
  if (dest) await fs.mkdir(dest,{recursive:true});
  const browser = await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
  const evidence = [];
  const failures = [];
  try {
    for (const width of [360,375,390,430]) {
      const context = await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai',permissions:['geolocation'],geolocation:{longitude:121.4737,latitude:31.2304}});
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      if (mapProxy) {
        const proxyOrigin = new URL(mapProxy).origin;
        await page.route('**/_AMapService/**', async route => {
          const {pathname,search} = new URL(route.request().url());
          const response = await route.fetch({
            url: proxyOrigin + pathname + search,
            headers: {referer: proxyOrigin+'/', 'sec-fetch-site':'same-origin'},
          });
          await route.fulfill({response});
        });
      }
      await page.clock.setFixedTime(new Date('2026-12-05T03:00:00Z'));
      await page.goto(origin);
      const compass = page.locator('.map-compass:enabled');
      await compass.waitFor();
      const calendar = page.locator('.today-date-browser summary');
      await calendar.focus();
      await page.keyboard.press('Enter');
      const menu = page.locator('.today-date-menu');
      await menu.waitFor();
      const dateBounds = await menu.evaluate(e => [...e.querySelectorAll('input,button')].map(child => {
        const b = child.getBoundingClientRect();
        const host = child.closest('.sidebar-scroll').getBoundingClientRect();
        return {name:child.textContent || child.ariaLabel, left:Math.round(b.left),right:Math.round(b.right),fits:b.left>=Math.max(8,host.left+3)&&b.right<=Math.min(innerWidth-8,host.right-3)};
      }));
      if (!dateBounds.every(x=>x.fits)) failures.push({width,test:'date bounds',dateBounds});
      if (dest) await page.screenshot({path:dest+'/'+width+'-date.png'});
      await page.keyboard.press('Tab');
      if (!await menu.locator('input').evaluate(e=>e===document.activeElement)) failures.push({width,test:'date focus'});
      await page.keyboard.press('Escape');
      await menu.waitFor({state:'hidden'});
      await calendar.press('Enter');
      const nextDate = menu.getByRole('button',{name:/12月6日/});
      await nextDate.click();
      await menu.waitFor({state:'hidden'});
      if (!(await calendar.textContent()).includes('12月6日')) failures.push({width,test:'date change'});
      evidence.push({width,dateBounds});
      const verify = async state => {
        const controls = page.locator('.map-controls button:visible:not([disabled])');
        await compass.waitFor();
        const geometry = await controls.evaluateAll(buttons => buttons.map(btn => {
          const rect = btn.getBoundingClientRect();
          const {left:l,top:t,right:r,bottom:b,width:w,height:h} = rect;
          const targets = [[l+w/2,t+h/2],[l+6,t+6],[r-6,t+6],[l+6,b-6],[r-6,b-6]]
            .map(([x,y])=>document.elementFromPoint(x,y));
          const hits = targets.map(target => target?.closest('button') === btn);
          const interceptedBy = targets.map((target,index) => hits[index] ? null : target?.closest('button')?.ariaLabel || target?.tagName);
          return {label:btn.ariaLabel,x:Math.round(l),y:Math.round(t),w:Math.round(w),h:Math.round(h),hits,interceptedBy,keyboard:btn.tabIndex>=0};
        }));
        evidence.push({width,state,geometry});
        if (!geometry.some(x=>x.label?.startsWith('指南针'))) failures.push({width,state,test:'compass'});
        if (!geometry.every(x=>x.w>=44 && x.h>=44 && x.keyboard && x.hits.every(Boolean))) failures.push({width,state,test:'map controls',geometry});
      };
      await verify('today');
      await page.getByRole('button',{name:'行程',exact:true}).click();
      await page.locator('.business-trip-row').first().click();
      await page.waitForTimeout(250);
      await verify('trip');
      if (dest) await page.screenshot({path:dest+'/'+width+'-trip.png'});
      const mapSettings = page.getByRole('button',{name:'地图显示',exact:true});
      await mapSettings.focus();
      await mapSettings.press('Enter');
      if ((await mapSettings.getAttribute('aria-expanded'))!=='true') failures.push({width,test:'keyboard map settings'});
      await mapSettings.press('Escape');
      await page.getByRole('button',{name:'搜索与收藏',exact:true}).click();
      await page.getByRole('combobox',{name:'搜索地点'}).fill('张江');
      await verify('trip-search');
      await page.getByRole('button',{name:'关闭搜索',exact:true}).click();
      await page.locator('.trip-panel-scroll').waitFor();
      await context.close();
    }
  } finally {
    await browser.close();
    if (dest) await fs.writeFile(dest+'/layout-measurements.json',JSON.stringify({origin,evidence,failures},null,2));
  }
  assert.equal(failures.length,0,JSON.stringify(failures));
  console.log('Four mobile widths passed date bounds, focus, date change, and map hit tests.');
})().catch(e=>{console.error(e);process.exitCode=1});
