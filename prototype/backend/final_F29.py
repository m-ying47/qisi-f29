"""重建两套输入与评测。默认路径和原始快照分开。"""
from courseware import *
import os
dest=Path(__file__).parent/'final_results/F29' if '--record' in sys.argv else ROOT/'recheck/F29'
variants=[v for v in sys.argv[1:] if not v.startswith('-')] or ['baseline','after','no_jump','no_save']
for book,name in [('photo','摄影入门.md'),('stack','数据结构_栈与队列.md')]:
    d=dest/'fixtures'/book
    if not (d/'workflow.json').exists() or 'baseline' in variants:
        plan=run_workflow([SOURCE/name]);assert export(plan,d)
    else:plan=load(d/'workflow.json')
    for v in variants:
        if v=='baseline':continue
        from interactive import build_interactive_html
        file='courseware_interactive.html' if v=='after' else v+'.html'
        (d/file).write_text(build_interactive_html(plan,jump=v!='no_jump',persist=v!='no_save'),encoding='utf8')
subprocess.run(['node',ROOT/'prototype/frontend-react/scripts/final_F29.cjs',dest,*variants],check=True)
if (dest/'after/summary.json').exists() and (dest/'baseline/summary.json').exists():
    dump(dest/'comparison.json',{v:load(dest/v/'summary.json') for v in ['baseline','after','no_jump','no_save'] if (dest/v/'summary.json').exists()})
