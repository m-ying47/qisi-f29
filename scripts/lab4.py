"""从仓库根目录执行 python scripts/lab4.py。默认写 recheck，保留原始实验数据。"""
import sys,shutil,subprocess,threading,tempfile,urllib.request,os
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'prototype/backend'))
from courseware import *
from learning import server
import courseware
out=ROOT/('runs' if '--record' in sys.argv else 'recheck/lab4')
photo=SOURCE/'摄影入门.md';sample=SOURCE/'数据结构_栈与队列.md'
def make(name,files=None,**kw):
    p=run_workflow(files or [photo],**kw);ok=export(p,out/name)
    print(name,'OK' if ok else 'BLOCKED',p['total_ms'],[r['score'] for r in p['history']])
    return p
def batch():
    root=out/'batch'; root.mkdir(parents=True,exist_ok=True)
    results=[];cache={}
    for turn in ['cold','warm']:
        t=perf_counter();hits=0
        for f in [photo,sample]:
            key=hashlib.sha256(f.read_bytes()+Path(courseware.__file__).read_bytes()+Path(courseware.__file__).with_name('game.html').read_bytes()).hexdigest()
            dest=root/turn/f.stem
            if key in cache:
                shutil.copytree(cache[key],dest,dirs_exist_ok=True);hits+=1
            else:
                export(run_workflow([f]),dest);cache[key]=dest
        results.append(dict(turn=turn,ms=elapsed(t),cache_hits=hits))
    for fn in ['workflow.json','props.json','courseware_game.html']:
        for f in [photo,sample]:assert (root/'cold'/f.stem/fn).read_bytes()==(root/'warm'/f.stem/fn).read_bytes()
    dump(out/'batch.json',results)
def blocked():
    raw=photo.read_text(encoding='utf8')
    bads=[('重复选项',raw.replace('D. f/16','D. f/8'),'option_unique'),
          ('越界答案',raw.replace('答案：B','答案：F',1),'extract_problems'),
          ('三个选项',raw.replace('| D. f/16 ',''),'extract_problems'),
          ('术语颠倒',sample.read_text(encoding='utf8').replace('## 栈：后进先出','## 栈：后进先出\n- 讲解：栈遵循先进先出。'),'term_guard')]
    result=[]
    for name,txt,rule in bads:
        f=out/'bad'/(name+'.md');f.parent.mkdir(exist_ok=True,parents=True);f.write_text(txt,encoding='utf8')
        p=make('bad/'+name,[f]);errs=[dict(round=r['round'],rule=c['id'],actual=c['actual']) for r in p['history'] for c in r['checks'] if c['status']=='fail']
        assert any(e['rule']==rule for e in errs)
        result.append(dict(name=name,rule=rule,errors=errs,history=[x['score'] for x in p['history']],blocked=p['qa']['failed']>0,ms=p['total_ms']))
    dump(out/'blocked.json',result)
def loop():
    # 从实际浏览器游戏获取首轮记录，之后再送入本地接口。
    with tempfile.TemporaryDirectory() as temp:
        srv=server(0,Path(temp)/'events.sqlite3')
        thread=threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
        try:
            history=[]
            for fn in ['attempt1','attempt1','attempt2']:
                data=(out/(fn+'.json')).read_bytes()
                req=urllib.request.Request('http://127.0.0.1:%d/api/practice/results'%srv.server_port,data=data,headers={'Content-Type':'application/json'})
                with urllib.request.urlopen(req,timeout=5) as r:profile=json.load(r)
                history.append(profile)
            assert history[0]==history[1]
            dump(out/'learning.json',history);dump(out/'profile.json',profile)
            p=make('personal',profile=profile)
            assert p['qa']['failed']==0
        finally:srv.shutdown();srv.server_close()
if __name__=='__main__':
    if '--loop' in sys.argv:loop();sys.exit()
    base=make('base',baseline=True);new=make('new');make('sample',[sample]);make('example_base',[sample],baseline=True)
    make('fallback',generator='llm');make('llm',generator='llm',llm_file=SOURCE.parent/'情境改写.json')
    combined=make('combined',[sample,photo])
    assert len(combined['knowledge']['points'])==8
    for t in TYPES:make('games/'+t,game_type=t)
    styles={s:{t:run_workflow([photo],style=s,theme=t)['video']['frames'] for t in ('aurora','sunset','mono','starry')} for s in ('standard','speed','quiz')}
    dump(out/'styles.json',styles)
    blocked();batch()
    if '--video' in sys.argv:
        os.environ['STILLS']='1'
        for name,kw in [('new',{}),('base',dict(baseline=True)),('one',dict(limit=1)),('basic',dict(limit=1,baseline=True)),('short',dict(limit=1,short=True))]:
            p=load(out/name/'workflow.json') if name in ['base','new'] else run_workflow([photo],**kw)
            export(p,out/name,game=name in ['base','new'],video=True,preview=True,silent=name=='short')
        subprocess.run([sys.executable,ROOT/'video/math_anim.py',out],check=True)
    if '--test' in sys.argv:
        subprocess.run(['node',ROOT/'scripts/games.cjs',out],check=True)
        loop()
    ab={}
    for name in ['base','new']:
        p=load(out/name/'workflow.json');ab[name]=dict(ms=p['total_ms'],score=p['qa']['score'],cps=[s['cps'] for s in p['storyboard'] if s['kind']=='concept'],frames=p['video']['frames'])
        if (out/name/'render.json').exists():ab[name]['render']=load(out/name/'render.json')
    dump(out/'baseline_vs_new.json',ab)
