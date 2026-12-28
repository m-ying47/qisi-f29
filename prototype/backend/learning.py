"""按知识点聚合练习记录。接口仅用于课堂演示，未作为受信评分。"""
import sqlite3,json
from contextlib import closing
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
def prioritize(pts,profile):
    result=[]
    for pt in pts:
        score=profile.get(pt['id'],{})
        mastery=score.get('mastery',0)
        if mastery>=.9 and score.get('n',0)>=2:continue
        x=dict(pt,difficulty='巩固' if mastery<.5 else '迁移')
        if mastery>=.5 and pt['alternate']:
            x['quiz'],x['alternate']=pt['alternate'],pt['quiz']
            x['reveal']=x['quiz']['explanation']
        result.append(x)
    return sorted(result,key=lambda p:profile.get(p['id'],{}).get('mastery',0))
def record(path,obj):
    if not isinstance(obj,dict) or not isinstance(obj.get('learner'),str) or not obj['learner'].startswith('u_test_'):raise ValueError()
    uid=obj['learner']
    with closing(sqlite3.connect(path)) as db,db:
        db.execute('create table if not exists practice(uid text, attempt text, point text, hit integer, primary key(uid,attempt,point))')
        if not isinstance(obj.get('attempt'),str) or not obj['attempt']:raise ValueError()
        for r in obj['results']:
            if not r['id'].startswith('K') or type(r['correct']) is not bool:raise ValueError()
            db.execute('insert or ignore into practice values(?,?,?,?)',(uid,obj['attempt'],r['id'],r['correct']))
        return {k:dict(n=n,mastery=round(acc,4)) for k,n,acc in db.execute('select point,count(*),avg(hit) from practice where uid=? group by point',(uid,))}
class Feedback(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            if self.path!='/api/practice/results':return self.send_error(404)
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=65536:raise ValueError()
            result=record(self.server.db,json.loads(self.rfile.read(size)))
        except (AttributeError,ValueError,KeyError,TypeError):return self.send_error(422)
        self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers()
        self.wfile.write(json.dumps(result).encode())
def server(port,db):
    s=ThreadingHTTPServer(('127.0.0.1',port),Feedback);s.db=db
    return s
if __name__=='__main__':server(8014,Path(__file__).with_name('practice.sqlite3')).serve_forever()

