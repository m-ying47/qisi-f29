// 在实验工程副本中运行。--upgrade 时从 v6 升至 v7，需先启动配套后端。
const {chromium} = require('playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..'), out = path.resolve(process.argv[2] || 'evidence');
const base = 'http://127.0.0.1:8000', url = base + '/app/';
const results = {time:new Date().toISOString(),url,rounds:[]};
fs.mkdirSync(out, {recursive:true});
const save = () => fs.writeFileSync(path.join(out,'e2e.json'),JSON.stringify(results,null,2));
const status = async id => (await (await fetch(base+'/api/report/'+id)).json()).nodes[0];
const post = async item => {
  const res = await fetch(base+'/api/answer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)});
  return {http:res.status,...await res.json()};
};
async function test() {
  const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  try {
    const ctx = await browser.newContext({viewport:{width:1130,height:692},deviceScaleFactor:1.5,locale:'zh-CN'});
    const p = await ctx.newPage(); p.setDefaultTimeout(12000);
    const cdp = await ctx.newCDPSession(p);
    const capture = name => p.screenshot({path:path.join(out,name+'.png'),fullPage:true});
    const queue = () => p.evaluate(()=>JSON.parse(localStorage.getItem('qisi_offline_answers_v1') || '[]'));
    const check = () => p.evaluate(async()=>{
      const entries={};
      for(const key of await caches.keys()) entries[key]=(await (await caches.open(key)).keys()).map(x=>new URL(x.url).pathname).sort();
      return {secure:isSecureContext,script:navigator.serviceWorker.controller?.scriptURL,
        state:navigator.serviceWorker.controller?.state,entries,version:document.querySelector('footer')?.textContent};
    });
    const ready = async () => {
      await p.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated' && document.querySelectorAll('.option').length===4);
      await p.waitForLoadState('networkidle');
    };
    await p.goto(url); await ready();
    results.browser=browser.version();
    results.initial=await check(); console.log('initial',results.initial);
    results.context='Isolated incognito context for queue tests only. See install.json for regular-profile install results.';
    assert.equal(Object.values(results.initial.entries)[0].length,7);
    save();
    await capture('home');
    const id='u_1004';
    await p.locator('select').selectOption(id); await ready();
    for(let n=0;n<3;n++) {
      const round={before:await status(id)};
      if (n) { await p.locator('.next').click(); await p.locator('.option:enabled').first().waitFor(); }
      await ctx.setOffline(true);
      await p.waitForSelector('.down');
      await p.locator('.option').nth([2,0,2][n]).click();
      await p.getByText('已离线保存，联网后自动同步').waitFor();
      const items=await queue();
      assert.equal(items.length,1);
      round.item=items[0]; round.offline=await status(id);
      assert.equal(round.before.events,round.offline.events);
      assert.equal(await p.locator('#badge').innerText(),'待同步 1 条');
      if(!n) await capture('queued');
      const response=p.waitForResponse(r=>r.url()===base+'/api/answer' && r.status()===200);
      await ctx.setOffline(false);
      round.first=await (await response).json();
      await p.waitForFunction(v=>document.getElementById('events')?.textContent===String(v) && document.querySelector('.notice')?.textContent.includes('同步成功 1 条'),round.before.events+1);
      round.after=await status(id); round.left=await queue();
      assert.equal(round.left.length,0);
      if(!n) await capture('synced');
      round.replay=await post(items[0]); round.afterReplay=await status(id);
      assert.equal(round.first.duplicate,false);
      assert.equal(round.replay.duplicate,true);
      assert.equal(round.after.events,round.before.events+1);
      assert.deepEqual(round.after,round.afterReplay);
      results.rounds.push(round); save(); console.log(n+1,round.before.events,round.after.events,round.replay.duplicate);
    }
    await ctx.setOffline(true); await p.reload({waitUntil:'domcontentloaded'});
    await p.waitForSelector('[role=alert]'); await capture('offline');
    results.offlineReload={alert:await p.locator('[role=alert]').innerText(),panels:await p.locator('section').count()};
    await ctx.setOffline(false); await p.reload(); await ready();
    // 故意构造不存在的知识点，核实只尝试一次、保留原因和人工丢弃入口。
    await p.evaluate(item=>{
      localStorage.setItem('qisi_offline_answers_v1',JSON.stringify([{...item,client_id:'bad_'+item.ts,node_id:'series_convergence'}]));
    },results.rounds[0].item);
    await p.reload(); await ready();
    await p.getByText(/待同步 0 条.*失败 1 条/).waitFor();
    results.failed=await queue();
    await p.locator('#badge').click(); await p.getByText(/404.*未知知识点/).waitFor();
    await p.waitForLoadState('networkidle'); await capture('failure'); results.afterRetry=await queue();
    assert.equal(results.afterRetry[0].attempts,1); assert.equal(results.afterRetry[0].status,'failed');
    p.once('dialog',dlg=>dlg.accept());
    await p.getByRole('button',{name:'丢弃'}).click();
    assert.deepEqual(await queue(),[]); save();
    if (process.argv.includes('--upgrade')) {
      assert.ok(results.initial.entries['qisi-app-v6']);
      for (const f of ['public/sw.js','src/App.jsx']) {
        const file=path.join(root,f), before=fs.readFileSync(file,'utf8');
        const after=before.replace("qisi-app-v6","qisi-app-v7").replace("const VERSION = 'v6'","const VERSION = 'v7'");
        assert.notEqual(before,after); fs.writeFileSync(file,after);
      }
      const build=execFileSync(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm.cmd run build']:['run','build'],{cwd:root,encoding:'utf8',windowsHide:true});
      fs.writeFileSync(path.join(out,'build.txt'),build);
      console.log('Built v7');
      const start=Date.now();
      await p.reload({waitUntil:'domcontentloaded'}).catch(e=>{if(!e.message.includes('ERR_ABORTED')) throw e});
      await p.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('v7'));
      results.textMs=Date.now()-start;
      for (;;) {
        if (Date.now()-start>25000) throw new Error('更新未完成');
        const state=await check().catch(()=>null);
        if (state && state.state==='activated' && Object.keys(state.entries).length===1 &&
           state.entries['qisi-app-v7']?.length===7 && state.version?.includes('v7')) break;
        await p.waitForTimeout(80);
      }
      results.elapsedMs=Date.now()-start;
      await ready(); results.updated=await check(); assert.deepEqual(Object.keys(results.updated.entries),['qisi-app-v7']);
      assert.equal(results.updated.entries['qisi-app-v7'].length,7); console.log('updated',results.updated,results.elapsedMs); save();
      await capture('updated');
    }
    results.unregistered=await p.evaluate(async()=>await(await navigator.serviceWorker.getRegistration()).unregister());
    await p.reload({waitUntil:'domcontentloaded'}); await ready();
    results.reregistered=await check();
    assert.equal(results.unregistered,true);
    assert.equal(results.reregistered.state,'activated');
    results.pass=true; console.log('PASS');
  } finally { save(); await browser.close(); }
}
test().catch(e=>{console.error(e);process.exitCode=1});

