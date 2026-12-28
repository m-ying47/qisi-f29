from pathlib import Path
import subprocess,sys,os,tempfile,threading,urllib.request
root=Path(__file__).resolve().parents[1];backend=root/'prototype/backend';front=root/'prototype/frontend-react'
sys.path.insert(0,str(backend))
import main
out=backend/'final_results/F29/regression' if '--record' in sys.argv else root/'recheck/F29/regression'
out.mkdir(parents=True,exist_ok=True)
def run(cmd,cwd,name):
    with (out/(name+'.txt')).open('w',encoding='utf8') as f:
        p=subprocess.run(cmd,cwd=cwd,stdout=f,stderr=subprocess.STDOUT,env=dict(os.environ,PYTHONIOENCODING='utf8'))
    print(name,p.returncode,flush=True);p.check_returncode()
run([sys.executable,'test_backend.py','-v'],backend,'backend')
run(['node','scripts/test_offline_queue.mjs'],front,'queue')
with tempfile.TemporaryDirectory() as temp:
    main.DB=Path(temp)/'sandbox.sqlite3';main.init_db()
    with main.ThreadingHTTPServer(('127.0.0.1',8000),main.Handler) as srv:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        try:
            with urllib.request.urlopen('http://127.0.0.1:8000/lesson/') as r:
                assert r.read()==(backend/'courseware_interactive.html').read_bytes()
            run(['node','scripts/e2e_lab3_pwa.cjs',out/'pwa'],front,'pwa')
        finally:srv.shutdown()
