"""可独立调用的课件工作流。所有时长以整数帧保存，分数取自相同的检查项。"""
from pathlib import Path
from time import perf_counter
import re, json, copy, sys, argparse, subprocess, datetime, hashlib
ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'docs/labs/lab4/课件'
F=30
TYPES=['quiz_rush','match','memory','cube3d','flash']
def dump(path,obj):
    path=Path(path);path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf8')
def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))
def elapsed(start):
    return round((perf_counter()-start)*1000,4)
def parse_courseware(paths):
    titles=[];rows=[]
    for file in paths:
        section=None
        for n,line in enumerate(Path(file).read_text(encoding='utf-8-sig').splitlines(),1):
            line=line.strip()
            if line.startswith('# '): titles.append(line[2:].strip())
            elif line.startswith('## '):
                section={'name':line[3:].strip(),'source':Path(file).name,'line':n}
                rows.append(section)
            elif section and (pair:=re.match(r'^[-*]\s*([^:：]+?)\s*[:：]\s*(.*)',line)):
                section[pair[1]]=pair[2].replace('｜','|').strip()
    if not rows:raise ValueError('未解析出 ## 节标题')
    return dict(title=' / '.join(dict.fromkeys(titles)) or '自主微课',sections=rows)
def quiz(raw):
    if not raw:return None
    cols=[x.strip() for x in raw.split('|')]; options=[];answer=-1;reason=''
    for part in cols[1:]:
        if (m:=re.match(r'^[A-D][.．、)]\s*(.*)',part)):options.append(m[1])
        elif (m:=re.match(r'^答案[:：]\s*([A-Z])$',part)):answer=ord(m[1])-65
        elif (m:=re.match(r'^解析[:：]\s*(.+)',part)):reason=m[1]
    return dict(question=cols[0],options=options,answer=answer,explanation=reason)
def valid(q):
    return bool(q and q['question'] and len(q['options'])==4 and all(q['options']) and
                type(q['answer'])==int and 0<=q['answer']<4 and q['explanation'])
def unique(q):
    return not q or (valid(q) and len({re.sub(r'\s+','',s).casefold() for s in q['options']})==4)
def extract(doc,new=True):
    pts=[];errors=[]
    for i,d in enumerate(doc['sections'],1):
        raw=d.get('要点','');caution=d.get('易错','');q=quiz(d.get('练习'));alt=quiz(d.get('追问')) if new else None
        p=dict(id=f'K{i:02}',name=d['name'],key=raw,trap=caution,original=raw,original_trap=caution,
               source=d['source'],line=d['line'],quiz=q,alternate=alt,objective='',example='',
               voice=d.get('口播',''),reveal=d.get('揭晓',''),diagram=d.get('图示','book'))
        if not d['name'] or not raw or len(raw)>80 or (q and not valid(q)):
            errors.append(dict(id=p['id'],line=d['line'],reason='缺标题、要点为空或超过80字，或题干/四选项/答案范围/解析不合规'))
            continue
        if new:
            p.update(objective=d.get('目标',''),example=d.get('例子',''),
                     short=d.get('讲解',raw.split('。')[0]+'。'),hint=d.get('提醒',caution.split('。')[0]+'。' if caution else ''))
        pts.append(p)
    return pts,errors
def plan_storyboard(points,title,style='standard',short=False):
    scenes=[]
    def add(kind,secs,goal,parts,point=None):
        count=sum(len(x) for x in parts if x)
        scenes.append(dict(kind=kind,point=point['id'] if point else '',intent=goal,seconds=secs,frames=secs*F,
                           chars=count,cps=round(count/secs,3),text=parts,start=sum(s['frames'] for s in scenes)))
    add('title',3 if short else 4,'建立本节目标',[title])
    for p in points:
        if style!='quiz':add('concept',7,'理解原理并辨别误区',[p[k] for k in ['objective','key','trap','example']],p)
        q=p['quiz']
        if style!='speed':
            if q:add('quiz',8 if short else 10,'先独立作答，再核对依据',[q['question'],*q['options'],q['explanation']],p)
            elif style=='standard':add('bridge',2,'回忆关键术语',[p['name']],p)
    add('end',2 if short else 5,'串联本节知识点',[p['name'] for p in points])
    return scenes
def video_script(points,scenes,title,style,theme,new):
    return dict(title=title,style=style,theme=theme,fps=F,frames=sum(s['frames'] for s in scenes),
                est_seconds=sum(s['seconds'] for s in scenes),nodes=points,scenes=scenes,animated=new)
def build_game_script(pts,game_type,new,skin):
    answering=game_type in ('quiz_rush','cube3d')
    levels=[]
    for p in pts:
        if answering and not p['quiz']:continue
        level={'id':p['id'],'name':p['name']}
        if answering:
            level.update(p['quiz'])
            if new:level['retry']=p['alternate']
        else:level.update(key=p['key'],trap=p['trap'])
        levels.append(level)
    game=dict(type=game_type,skin=skin,mechanics='连击与错题再练' if new else '单轮',levels=levels,
              count=len(levels),generated_by='template',fallback=False,reason='',enhanced=new)
    game['game_id']=hashlib.sha256(json.dumps(game,sort_keys=True).encode()).hexdigest()[:10]
    return game
def quality_gate(pts,errors,scenes,video,game,budget,new):
    checks=[];n=len(pts)
    def check(id,ok,actual,hint='',severity='fail'):
        checks.append(dict(id=id,status='pass' if ok else severity,actual=actual,hint='' if ok else hint))
    check('coverage',n>=3,n,'补到三个知识点')
    missing=[p['id'] for p in pts if not (p['key'] and p['trap'])]
    check('fidelity',not missing,missing,'补充要点或易错')
    peak=max([s['cps'] for s in scenes if s['kind']=='concept'] or [0])
    check('reading_speed',peak<=5,peak,'改用短讲解并保留误区','warn')
    rate=sum(valid(p['quiz']) for p in pts)/max(n,1)
    check('quiz_validity',rate>=.8,rate,'补充合法四选一')
    check('duration_budget',video['est_seconds']<=budget,video['est_seconds'],'分章导出','warn')
    check('game_usable',game['count']>=(3 if game['type']=='quiz_rush' else 4),game['count'],'增加关卡')
    check('extract_problems',not errors,errors,'回查源文件行号')
    if new:
        bad=[p['id'] for p in pts if not unique(p['quiz']) or not unique(p['alternate'])]
        check('option_unique',not bad,bad,'去重并核对变式题')
        mismatched=[p['id'] for p in pts if any(t in p['original'] and t not in p['key'] for t in ('先进先出','后进先出')) or
                    any(t in p['key'] and t not in p['original'] for t in ('先进先出','后进先出'))]
        check('term_guard',not mismatched,mismatched,'回到术语原句')
        ids=[p['id'] for p in pts]
        check('same_scope',ids==[x['id'] for x in game['levels']] and len(set(p['name'] for p in pts))==n,
              ids,'核对重名、漏题与关卡顺序')
    if game['fallback']:check('game_fallback',False,game['reason'],'复核模板题','warn')
    warned=sum(c['status']=='warn' for c in checks);failed=sum(c['status']=='fail' for c in checks)
    return dict(checks=checks,warned=warned,failed=failed,score=max(0,100-5*warned-20*failed))
def run_workflow(files,game_type='quiz_rush',baseline=False,style='standard',theme='aurora',skin='aurora',
                 budget=180,generator='template',limit=None,profile=None,short=False,llm_file=None):
    stages=[]
    def step(name,fn):
        t=perf_counter();result=fn();stages.append(dict(name=name,ms=elapsed(t)));return result
    new=not baseline
    doc=step('parse',lambda:parse_courseware(files))
    pts,errors=step('extract',lambda:extract(doc,new))
    if profile:
        from learning import prioritize
        pts=step('personalize',lambda:prioritize(pts,profile))
    if limit:pts=pts[:limit]
    title=pts[0]['name'] if limit==1 else doc['title']
    history=[];best=None
    for index in range(3):
        scenes=step('storyboard',lambda:plan_storyboard(pts,title,style,short))
        video=step('video_script',lambda:video_script(pts,scenes,title,style,theme,new))
        def make_game():
            g=build_game_script(pts,game_type,new,skin)
            if generator=='llm':
                try:
                    if not llm_file:raise ValueError('未配置模型输出文件，离线回退模板')
                    data=load(llm_file)
                    if game_type!='quiz_rush' or len(data)!=len(g['levels']):raise ValueError('玩法或覆盖不一致')
                    for item,orig in zip(data,g['levels']):
                        if item['id']!=orig['id'] or not item['question'].strip() or item['question']==orig['question'] or any(item[k]!=orig[k] for k in ('options','answer')) or not unique(item):
                            raise ValueError('题面、选项或答案校验失败')
                    for item,orig in zip(data,g['levels']):orig['question']=item['question']
                    g.update(generated_by='llm_file',reason='离线导入已校验题面')
                except (OSError,ValueError,KeyError,TypeError,AttributeError) as e:g.update(fallback=True,reason=str(e))
            return g
        game=step('game_script',make_game)
        qa=step('quality_gate',lambda:quality_gate(pts,errors,scenes,video,game,budget,new))
        history.append(dict(round=index,score=qa['score'],checks=qa['checks']))
        if best is None or (qa['failed'],-qa['score'])<(best['qa']['failed'],-best['qa']['score']):
            best=copy.deepcopy(dict(knowledge=dict(points=pts,problems=errors),storyboard=scenes,video=video,game=game,qa=qa))
        failed=[c['id'] for c in qa['checks'] if c['status']!='pass']
        if not new or index==2 or not set(failed).intersection(['reading_speed','term_guard']):break
        def repair():
            for p in pts:
                if 'term_guard' in failed and any(t in p['original'] for t in ['先进先出','后进先出']):
                    p['key']=p['original'].split('。')[0]+'。'
                elif sum(len(p[k]) for k in ('key','trap','objective','example'))>35:
                    p['key']=p['short'] if index==0 else p['original'].split('。')[0]+'。'
                if p.get('hint'):p['trap']=p['hint']
        step('repair',repair)
    best.update(history=history,stages=stages,total_ms=round(sum(s['ms'] for s in stages),4),
                options=dict(generator=generator,baseline=baseline,style=style,theme=theme,skin=skin,
                             budget=budget,short=short,source=[Path(f).name for f in files]))
    return best
def export(plan,out,game=True,video=False,silent=False,preview=False):
    out=Path(out).resolve();out.mkdir(parents=True,exist_ok=True)
    dump(out/'workflow.json',plan)
    dump(out/'props.json',dict(**plan['video'],qa=plan['qa'],stages=plan['stages']))
    if plan['qa']['failed'] and not preview:
        print('BLOCK',[(c['id'],c['actual']) for c in plan['qa']['checks'] if c['status']=='fail']);return False
    if game:
        t=perf_counter()
        tmp=Path(__file__).with_name('game.html').read_text(encoding='utf8')
        html=tmp.replace('__PAYLOAD__',json.dumps(plan['game'],ensure_ascii=False).replace('<',r'\u003c'))
        (out/'courseware_game.html').write_text(html,encoding='utf8')
        plan['game'].update(bytes=len(html.encode()),inline_scripts=html.count('<script>'),
            external_refs=len(re.findall(r'(?:src|href)=["\'](?:https?:)?//',html)),answer_in_html='"answer":' in html,
            build_ms=elapsed(t))
        dump(out/'workflow.json',plan)
    if video:
        cmd=[sys.executable,str(ROOT/'video/render.py'),str(out)]
        if silent:cmd.append('--silent')
        subprocess.run(cmd,check=True)
    return True
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('files',type=Path,nargs='*',default=[SOURCE/'摄影入门.md'])
    for arg in ['baseline','build-game','render-video','silent','short','preview','interactive']:
        ap.add_argument('--'+arg,action='store_true')
    ap.add_argument('--game-type',choices=TYPES,default=TYPES[0])
    ap.add_argument('--style',default='standard',choices=['standard','quiz','speed'])
    ap.add_argument('--theme',default='aurora',choices=['aurora','starry','sunset','mono'])
    ap.add_argument('--skin',default='aurora',choices=['aurora','starry','sunset','candy'])
    ap.add_argument('--generator',choices=['template','llm'],default='template')
    ap.add_argument('--duration-budget',default=180,type=int)
    ap.add_argument('--limit',type=int);ap.add_argument('--llm-file')
    ap.add_argument('--profile');ap.add_argument('--out',type=Path,default=ROOT/'runs/default')
    a=ap.parse_args()
    p=run_workflow(a.files,a.game_type,a.baseline,a.style,a.theme,a.skin,a.duration_budget,a.generator,
                   a.limit,load(a.profile) if a.profile else None,a.short,a.llm_file)
    ok=export(p,a.out,a.build_game,a.render_video,a.silent,a.preview)
    if ok and a.interactive:
        from interactive import add_interactive
        add_interactive(p,a.out);dump(a.out/'workflow.json',p)
    print(a.out.name, p['video']['frames'],'frames',p['total_ms'],'ms', [x['score'] for x in p['history']])
    if not ok:sys.exit(2)
if __name__=='__main__':main()
