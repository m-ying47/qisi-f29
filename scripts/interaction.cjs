const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('url');
const base=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||'recheck/F29/interaction');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 try{
 const c=await b.newContext({offline:true,acceptDownloads:true,viewport:{width:1180,height:860},deviceScaleFactor:1.25}),p=await c.newPage();p.setDefaultTimeout(4500);
 const checks=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 const snap=n=>p.screenshot({path:path.join(out,n+'.png'),fullPage:true});
 const test=(name,v)=>{assert(v,name);checks.push(name);console.log('PASS',name)};
 await p.goto(pathToFileURL(path.join(base,'prototype/backend/courseware_interactive.html')).href);
 test('offline',await p.evaluate(()=>!navigator.onLine));await snap('start');
 await p.locator('summary').click();test('expand',await p.locator('#extra').isVisible());
 await p.locator('#adjust').press('ArrowRight');test('slider',(await p.locator('#demo label').innerText()).includes('f/8'));
 await p.locator('.answer').nth(0).click();test('explanation',await p.locator('#feedback').isVisible());await snap('feedback');
 await p.locator('.handle').nth(0).dragTo(p.locator('.item').nth(2));
 test('drag',await p.locator('.item').nth(2).getAttribute('data-id')==='K01');await snap('drag');
 await p.reload();test('persist reorder & wrong',await p.locator('.item').nth(2).getAttribute('data-id')==='K01'&&await p.locator('.answer.bad').count()===1);
 await p.locator('#restore').click();await p.locator('#again').click();await p.locator('.answer').nth(1).click();
 test('retry without changing first',await p.evaluate(()=>{let s=JSON.parse(localStorage.getItem(window.courseKey));return s.first.K01===0&&s.picks.K01===1}));
 await p.setViewportSize({width:440,height:860});await p.locator('.jump').nth(1).click();await snap('mobile');
 await p.locator('.item').nth(1).locator('.arr').first().click();test('mobile reorder',await p.locator('.item').first().getAttribute('data-id')==='K02');
 await p.locator('.answer').nth(3).click();await p.locator('.next').click();await p.locator('.answer').nth(0).click();await p.locator('.next').click();await p.locator('.answer').nth(2).click();
 test('first attempt counts',(await p.locator('#summaryText').innerText()).includes('3 / 4'));await snap('end');
 const pending=p.waitForEvent('download');await p.locator('#download').click();await (await pending).saveAs(path.join(out,'progress.json'));
 test('export JSON',Object.keys(JSON.parse(fs.readFileSync(path.join(out,'progress.json'))).first).length===4);
 p.once('dialog',d=>d.accept());await p.locator('#reset').click();
 test('reset',await p.locator('.answer:enabled').count()===4);test('no script errors',!errors.length);
 fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({browser:b.version(),checks,errors},null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
