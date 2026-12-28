/* 从同一份工作流读答案。端到端回放记录点按、恢复和取舍。无模拟学生分数。 */
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('url');
const root=path.resolve(__dirname,'../../..'), out=path.resolve(process.argv[2]);
const variants=process.argv.slice(3),seeds=[17,43,89];
function save(name,data){const fn=path.join(out,name+'.json');fs.mkdirSync(path.dirname(fn),{recursive:true});fs.writeFileSync(fn,JSON.stringify(data,null,2))}
let cases=[];
for(const kind of ['常规','边界','陷阱'])for(const book of ['photo','stack'])for(let target=0;target<4;target++)for(let repeat=0;repeat<2;repeat++)
 cases.push({kind,book,target,id:'T'+String(cases.length+1).padStart(2,'0'),width:kind==='边界'?[320,375][repeat]:[440,1120][repeat],blocked:kind==='陷阱'&&repeat===1,wrong:kind==='陷阱'||repeat===1,poison:kind==='陷阱'&&!repeat});
function shuffled(seed){let a=[...cases];for(let i=a.length-1;i;i--){seed=(seed*16807)%2147483647;let j=seed%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
save('cases',cases);
const avg=a=>a.reduce((s,v)=>s+v,0)/a.length;
const pct=(a,q)=>[...a].sort((x,y)=>x-y)[Math.ceil(q*a.length)-1];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 try{
 const ctx=await browser.newContext({offline:true,locale:'zh-CN',viewport:{width:440,height:820}});
 const page=await ctx.newPage();let errors=[],net=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url())});
 page.setDefaultTimeout(4500);
 await ctx.addInitScript(()=>{
  if(location.hash.includes('block'))Object.defineProperty(window,'localStorage',{get(){throw new DOMException('storage disabled','SecurityError')}});
 });
 for(const v of variants){
  let rows=[];let start=new Date().toISOString();
  for(const seed of seeds){
   let round=[];
   for(const c of shuffled(seed)){
    const dir=path.join(out,'fixtures',c.book),p=JSON.parse(fs.readFileSync(path.join(dir,'workflow.json'),'utf8'));
    const file=path.join(dir,v==='baseline'?'courseware_game.html':v==='after'?'courseware_interactive.html':v+'.html');
    const url=pathToFileURL(file).href+(c.blocked?'#block':'');
    await page.setViewportSize({width:c.width,height:820});
    await page.goto(url,{waitUntil:'load'});
    if(!c.blocked)await page.evaluate(poison=>{localStorage.clear();if(poison&&window.courseKey)localStorage.setItem(window.courseKey,'{bad json')},c.poison);
    await page.reload({waitUntil:'load'});
    const before=await page.evaluate(()=>({ms:performance.now(),offline:!navigator.onLine,width:document.documentElement.scrollWidth}));
    let actual=await page.evaluate(({c,keys,seed})=>{
      let clicks=0;
      const use=b=>{if(!b||b.disabled||!b.getClientRects().length)throw new Error('目标控件不可操作');b.click();clicks++};
      const one=s=>document.querySelector(s),list=s=>[...document.querySelectorAll(s)];
      if(c.target&&one('.jump'))use(list('.jump')[c.target]);
      else for(let i=0;i<c.target;i++){use(list('.answer')[keys[i].answer]);use(one('.next'))}
      const key=keys[c.target];const match=document.body.innerText.includes(key.question);
      use(list('.answer')[(key.answer+(c.wrong?1+seed%3:0))%4]);
      const feedback=document.body.innerText.includes(key.explanation);
      return {match,clicks,feedback,judged:list('.answer')[key.answer].classList.contains('ok')};
    },{c,keys:p.game.levels,seed});
    assert(actual.match&&actual.feedback&&actual.judged,JSON.stringify({v,c,actual}));
    await page.reload({waitUntil:'load'});
    const restored=await page.evaluate(q=>document.body.innerText.includes(q.explanation)&&document.body.innerText.includes(q.question),p.game.levels[c.target]);
    round.push({...c,seed,...actual,readyMs:+before.ms.toFixed(2),offline:before.offline,overflow:before.width>c.width,restored,bytes:fs.statSync(file).size});
   }
   rows.push(...round);save(v+'/seed_'+seed,round);
  }
  let per=seeds.map(seed=>{const a=rows.filter(r=>r.seed===seed);return {seed,actions:avg(a.map(r=>r.clicks)),retention:avg(a.map(r=>+r.restored))}});
  const t=rows.map(r=>r.readyMs);
  const result={start,end:new Date().toISOString(),browser:browser.version(),version:v,n:rows.length,per,
   actions:avg(rows.map(r=>r.clicks)),restored:rows.filter(r=>r.restored).length,passed:rows.filter(r=>r.feedback&&r.judged&&r.match).length,
   offline:rows.filter(r=>r.offline).length,overflow:rows.filter(r=>r.overflow).length,
   bytes:avg(rows.map(r=>r.bytes)),median:pct(t,.5),p95:pct(t,.95),errors,net};
  save(v+'/summary',result);console.log(result);
  assert(!errors.length&&!net.length&&!result.overflow)
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
