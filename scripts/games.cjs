const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('url');
const out=path.resolve(process.argv[2]),save=(n,d)=>fs.writeFileSync(path.join(out,n+'.json'),JSON.stringify(d,null,2));
(async()=>{
 const b=await chromium.launch({executablePath:process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 try{
 const c=await b.newContext({offline:true,acceptDownloads:true,viewport:{width:440,height:820}}),page=await c.newPage();
 page.setDefaultTimeout(6000);let logs=[],errors=[],calls=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 page.on('request',r=>{if(/^https?:/.test(r.url()))calls.push(r.url())});
 for(const type of ['quiz_rush','match','memory','cube3d','flash','new','sample','llm']){
  const folder=path.join(out,['new','sample','llm'].includes(type)?type:'games/'+type);
  const game=JSON.parse(fs.readFileSync(path.join(folder,'workflow.json'),'utf8')).game;
  const start=performance.now();await page.goto(pathToFileURL(path.join(folder,'courseware_game.html')).href);
  const state=await page.evaluate(()=>({online:navigator.onLine,width:document.documentElement.scrollWidth,ready:performance.now()}));
  assert.equal(state.online,false);assert.equal(state.width,440);
  const snap=async name=>page.screenshot({path:path.join(folder,name+'.png'),fullPage:true});
  await snap('mobile');
  const click=async(sel,i=0)=>page.locator(sel).nth(i).click();
  if(['quiz_rush','cube3d'].includes(game.type)){
   for(let i=0;i<game.count;i++){
    const q=game.levels[i];const hit=type==='quiz_rush'?i===1:type==='new'?i===1||i===2:true;
    await click('.answer',hit?q.answer:(q.answer+1)%4);
    if(i===0)await snap('feedback');
    assert.equal(await page.locator('.answer.ok').count(),1);await click('.next')
   }
   if(type==='new'||type==='quiz_rush'){
    const later=page.waitForEvent('download');await click('.save');let file=await later;await file.saveAs(path.join(out,(type==='new'?'attempt2':'attempt1')+'.json'));
    await click('.retry');await snap('retry');
    for(let r=0;r<4&&await page.locator('.answer').count();r++){let stem=await page.locator('h1').textContent();let q=game.levels.map(p=>p.retry).find(p=>p.question===stem);assert(q);await click('.answer',q.answer);await click('.next')}
   }
  }else if(type==='flash'){for(let i=0;i<4;i++){await click('#face');assert((await page.locator('#face').innerText()).length>5);await click('.next')}}
  else {for(let i=0;i<4;i++){await click('[data-pair="'+i+'"][data-kind="0"]');await click('[data-pair="'+i+'"][data-kind="1"]')}await click('.next')}
  assert.match(await page.locator('#hero').innerText(),/完成/);await snap('completed');
  let row={type,browser:b.version(),...state,elapsed_ms:Math.round(performance.now()-start),size:game.bytes,externals:calls.length,errors:[...errors],answer:game.answer_in_html,game_id:game.game_id,passed:true};
  logs.push(row);console.log(type,'PASS',state);save('games_summary',logs)
 }
 await page.setViewportSize({width:1080,height:735});await page.goto(pathToFileURL(path.join(out,'new/courseware_game.html')).href);
 await page.screenshot({path:path.join(out,'new/desktop.png')});
 assert.deepEqual(errors,[]);assert.deepEqual(calls,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
