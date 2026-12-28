"""F29: turn a checked lesson plan into a local self-contained document."""
from pathlib import Path
import json,hashlib,time
def build_interactive_html(plan,jump=True,persist=True):
    if plan['qa']['failed']:raise ValueError('课件未通过校验')
    rows=plan['knowledge']['points']
    if not rows or any(not row['quiz'] for row in rows):raise ValueError('每一节都需要一道选择题')
    # 以题干、内容和答案一起计算版本号。计时波动不影响课件身份。
    course=dict(title=plan['video']['title'],rows=rows)
    source=json.dumps(course,ensure_ascii=False,sort_keys=True,separators=(',',':'))
    course.update(key='qisi-course-v1-'+hashlib.sha256(source.encode()).hexdigest()[:18],jump=jump,persist=persist)
    payload=json.dumps(course,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    template=Path(__file__).with_name('lesson.html').read_text(encoding='utf8')
    if template.count('__COURSE__')!=1:raise ValueError('无唯一数据位置')
    return template.replace('__COURSE__',payload)
def add_interactive(plan,out):
    t=time.perf_counter()
    text=build_interactive_html(plan);path=Path(out)/'courseware_interactive.html'
    path.write_text(text,encoding='utf8')
    plan['interactive']=dict(file=path.name,bytes=path.stat().st_size,points=len(plan['knowledge']['points']))
    plan['stages'].append(dict(name='interactive',ms=round((time.perf_counter()-t)*1000,4)))
    plan['total_ms']=round(sum(x['ms'] for x in plan['stages']),4)
    plan['options']['interactive']=True
