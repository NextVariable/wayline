const {chromium}=require(process.env.WAYLINE_PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
   for(const width of [1440,390,360]){
     const size=String(width);
     const page=await browser.newPage({viewport:{width,height:width<700?844:900},isMobile:width<700,hasTouch:width<700,reducedMotion:'reduce'});
     page.setDefaultTimeout(10000);
     const unexpected=[],errors=[];
     page.on('pageerror',e=>errors.push(e.name));
     await page.route('**/*',r=>{
       const u=new URL(r.request().url());
       if(u.origin==='http://127.0.0.1:4173' && !u.pathname.startsWith('/api/'))return r.continue();
       if(/deepseek|gmail|calendar/.test(u.pathname))unexpected.push(u.pathname);
       return r.abort();
     });
     await page.addInitScript(()=>sessionStorage.setItem('wayline.demo.active','1'));
     await page.goto('http://127.0.0.1:4173/');
     const screen=async name=>{
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
     };

      const button = (name) => page.getByRole('button',{name,exact:true});
      const nav = (name) => page.getByRole('navigation',{name:'工作区'}).getByRole('button',{name,exact:true});
      const openSearch = button('搜索与收藏');
      const search = page.getByRole('combobox',{name:'搜索地点'});
      await page.locator('.demo-banner').waitFor();
      const grip = page.locator('.today-workspace .today-sheet-grip');
      if (width < 700) {
        await page.locator(".today-workspace .workspace-sidebar[data-sheet=half]").waitFor();
        await grip.press('End');
        await page.locator('.today-workspace .workspace-sidebar[data-sheet="full"]').waitFor();
        await grip.press('ArrowDown');
        await page.locator('.today-workspace .workspace-sidebar[data-sheet="half"]').waitFor();
      }
      await button('查看全天路线').click();
      const track=page.locator('.day-track');
      await track.waitFor();
      const hotel=track.getByRole('button',{name:/20:45.*酒店入住/});
      await hotel.click();
      const modes=page.locator('[data-connection] .leg-modes');
      await modes.waitFor();
      assert.match(await track.locator('button[aria-pressed=true]').textContent(),/酒店入住/);
      const eta=()=>modes.locator('time').allTextContents();
      assert.deepEqual(await eta(),['次日00:44','20:59','20:48','20:50']);
      await page.locator('.delay-reading').click();
      assert.deepEqual(await eta(),['次日00:59','21:14','21:03','21:05']);
      assert.match(await modes.locator('[aria-pressed=true]').innerText(),/地铁公交/);
      await page.locator('.delay-reading').click();
      await page.locator('.return-to-lead').click();
      await screen('day-connections');
      await nav('行程').click();
      await page.locator('.business-trip-list .business-trip-row').first().waitFor();
      await screen('trips');
      if(width<700){
        const view=await page.locator('.business-trips-panel').boundingBox();
        assert.ok(view.height>=700,'trip list must fill the space between navigation bars');
        const last=await page.locator('.business-trip-list time').last().boundingBox();
        assert.ok(last.y+last.height<=view.y+view.height,'second day visible in the example');
      }
      await openSearch.click();
      assert.equal(await nav('行程').getAttribute('aria-current'),'page');
      await button('关闭搜索').click();
      await page.locator('.business-trip-list .business-trip-row').first().click();
      await page.getByText('港大经管学院比赛',{exact:true}).first().waitFor();
      await screen('trip');
      const commute = page.locator('.trip-leg-row').filter({hasText:/西岸国际会展中心.*张江科学之门/});
      await commute.locator('.leg-summary').click();

      await commute.getByRole('button',{name:/^打车/}).click();
      await commute.locator('.connection-pair time').first().filter({hasText:'16:34'}).waitFor();
      await commute.locator('.connection-verdict').filter({hasText:/模拟|参考/}).waitFor();
      await commute.locator('.leg-evidence summary').click();
      await commute.getByText('建议 16:34 前出发（参考）').waitFor();
      await commute.locator('.leg-evidence summary').click();
      await screen('commute');
      await commute.getByRole('button',{name:'模拟拥堵',exact:true}).click();
      await commute.getByText(/道路耗时 28 → 40 分钟.*16:34 → 16:22.*约余 7 分钟/).waitFor();
      await screen('traffic-replay');
      await openSearch.click();
      await search.fill('张江');
      await page.locator('.workspace-sidebar').getByRole('option',{name:/张江科学之门/}).first().click();
      await page.getByRole('heading',{name:'张江科学之门',exact:true}).waitFor();
      await page.goBack();
      await search.waitFor();
      assert.equal(await search.inputValue(),'张江');
      await page.goForward();
      await page.getByRole('heading',{name:'张江科学之门',exact:true}).waitFor();
      await page.keyboard.press('Escape');
      assert.equal(await search.inputValue(),'张江');
      await button('关闭搜索').click();
      await page.getByText('港大经管学院比赛',{exact:true}).first().waitFor();
      await nav('历史').click();
      await screen('history');
      const historyItem=page.locator('.history-panel .business-trip-row').first();
      const archiveSearch = page.getByRole("searchbox", {name:"查找历史计划"});
      await archiveSearch.fill("西岸");
      await historyItem.waitFor();
      await archiveSearch.fill("无此活动测试用例");
      await page.getByText("当前筛选范围内没有行程或订单。").waitFor();
      assert.equal(await historyItem.count(),0);
      await button("清除筛选").click();
      assert.equal(await archiveSearch.inputValue(),"");
      await historyItem.click();
      await screen('history-detail');
      await openSearch.click();
      assert.equal(await nav('历史').getAttribute('aria-current'),'page');
      await button('关闭搜索').click();
      await button('返回历史').waitFor();
      await button('设置').click();
      await page.getByRole('heading',{name:'设置',exact:true}).waitFor();
      await screen('settings');
      await button('信息来源 Google Calendar 和 Gmail 的授权与同步').click();
      await page.getByRole('heading',{name:'信息来源',exact:true}).waitFor();
      await screen('sources');
      await button('返回设置').click();
      await page.getByRole('heading',{name:'设置',exact:true}).waitFor();
      await nav('今天').click();
      await button('添加安排').click();
      await page.getByRole('heading',{name:'添加安排',exact:true}).waitFor();
      await screen('create');
      await button('描述安排').click();
      await page.getByLabel('直接描述你的安排').fill('12月6日14:00在长江商学院上海校区与团队讨论合作，15:00结束');
      await button('解析安排').click();
      // An unambiguous single event enters the shared editor directly.
      for(const [field,expected] of [['date','2026-12-06'],['time','14:00'],['end-time','15:00']]){
        assert.equal(await page.locator('#schedule-'+field).inputValue(),expected);
      }
      assert.doesNotMatch(await page.locator('#schedule-content').inputValue(),/结束/);
      await page.getByText('当前地点：长江商学院上海校区',{exact:true}).waitFor();
      await page.locator('#schedule-content').fill('团队合作确认');
      if(width<700){
        const kind=await page.locator('.quick-schedule-form .segmented-control').boundingBox();
        const save=await button('保存安排').boundingBox();
        assert.ok(kind && save && kind.y+kind.height<=save.y, 'save must not cover the schedule type');
        assert.ok(save.y+save.height<=page.viewportSize().height, 'save must remain visible');
      }
      await screen('intake-resolved');
      await button('保存安排').click();
      await page.locator('.today-panel').getByText('团队合作确认',{exact:true}).first().waitFor();
      await nav('今天').click();

      // Keep the manual correction journey for genuinely incomplete input.
      await button('添加安排').click();
      await button('描述安排').click();
      await page.getByLabel('直接描述你的安排').fill('12月6日团队内部复盘');
      await button('解析安排').click();
      await page.locator('.intake-preview').waitFor();
      const preview = page.locator('.intake-preview');
      await preview.getByRole('textbox',{name:'第 1 条安排名称'}).fill('内部复盘确认');
      await preview.locator('input[type=time]').nth(0).fill('14:00');
      await preview.locator('input[type=time]').nth(1).fill('15:00');
      await preview.locator('select').selectOption({label:'长江商学院上海校区 · 上海'});
      await screen('intake');
      await button('确认保存 1 条').click();
      await page.locator('.today-panel').getByText('内部复盘确认',{exact:true}).first().waitFor();
      await nav('今天').click();

      assert.deepEqual(unexpected,[]);
      assert.deepEqual(errors,[]);
      console.log(size,'passed');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
