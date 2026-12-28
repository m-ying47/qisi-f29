"""启思实验三：本机 PWA 实验服务，依赖 Python 3 标准库。"""
import argparse
import json
import mimetypes
import sqlite3
import time
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
WEB = (ROOT.parent / "frontend").resolve()
DB = ROOT / "lab3.sqlite3"

# 题目按知识点内的下标轮换，正确答案只保存在服务器。
BANK = {
    "convergence_test": ("收敛判别法", [
        ("下列哪个正项级数收敛？（n 从 1 开始）",
         ["∑ 1/n", "∑ 1/√n", "∑ 1/n²", "∑ n/(n+1)"], 2,
         "∑ 1/n² 是 p = 2 的 p 级数，满足 p > 1，因此收敛。"),
        ("若正项级数相邻两项之比 aₙ₊₁/aₙ 趋于 1，可以得出什么结论？",
         ["一定收敛", "一定发散", "比值判别法无法判定", "通项恒为 1"], 2,
         "调和级数与 ∑ 1/n² 的比值极限均为 1，但前者发散，后者收敛。"),
    ]),
    "geometric_series": ("等比级数", [
        ("无穷等比级数 1 + 1/2 + 1/4 + ⋯ 的和是多少？",
         ["1", "2", "3", "发散"], 1, "公比为 1/2，和为 1/(1−1/2) = 2。"),
        ("首项为 1 的无穷等比级数收敛的充要条件是什么？",
         ["|q| < 1", "q < 1", "|q| ≤ 1", "q > 0"], 0,
         "当且仅当 |q| < 1 时，q 的 n 次幂趋于零，部分和趋于 1/(1−q)。"),
    ]),
    "p_series": ("p 级数", [
        ("级数 ∑ 1/nᵖ（n 从 1 开始）在哪个范围内收敛？",
         ["p > 1", "p ≥ 1", "p > 0", "p < 1"], 0, "由积分判别法可得收敛条件为 p > 1。"),
        ("下列哪个 p 值对应调和级数？",
         ["0", "0.5", "1", "2"], 2, "取 p = 1 得到调和级数 ∑ 1/n，该级数发散。"),
    ]),
}


class RequestError(Exception):
    def __init__(self, status, detail):
        self.status, self.detail = status, detail


def init_db():
    with closing(sqlite3.connect(DB)) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY, learner_id TEXT, node_id TEXT, idx INTEGER,
                answer INTEGER, correct INTEGER, client_id TEXT UNIQUE, received_ms INTEGER
            );
            CREATE INDEX IF NOT EXISTS by_node ON events(learner_id, node_id);
            CREATE TABLE IF NOT EXISTS answer_dedup (
                client_id TEXT PRIMARY KEY, payload TEXT, response TEXT
            );
        """)


def identifier(value, field):
    if not isinstance(value, str) or not value.strip() or len(value) > 160:
        raise RequestError(422, f"{field} 应为非空字符串，长度不超过 160")
    return value


def report(db, learner):
    identifier(learner, "learner_id")
    rows = db.execute("""SELECT node_id, COUNT(*), SUM(correct) FROM events
                         WHERE learner_id = ? GROUP BY node_id""", (learner,))
    counts = {node: (total, right) for node, total, right in rows}
    nodes = []
    for node, (title, _) in BANK.items():
        total, right = counts.get(node, (0, 0))
        # 为隔离同步行为，用历史正确率近似掌握度。
        nodes.append(dict(node_id=node, title=title, events=total, correct=right,
                          mastery=right / total if total else 0))
    return dict(learner_id=learner, nodes=nodes, events=sum(x["events"] for x in nodes))


def submit(db, route, data):
    if route not in ("/api/quiz", "/api/answer"):
        raise RequestError(404, "未知接口")
    if not isinstance(data, dict):
        raise RequestError(422, "请求体应为 JSON 对象")
    learner = identifier(data.get("learner_id"), "learner_id")
    node = identifier(data.get("node_id"), "node_id")
    if node not in BANK:
        raise RequestError(404, "未知知识点")
    questions = BANK[node][1]
    if route == "/api/quiz":
        total = db.execute("SELECT COUNT(*) FROM events WHERE learner_id=? AND node_id=?",
                           (learner, node)).fetchone()[0]
        idx = total % len(questions)
        question, options, _, _ = questions[idx]
        return dict(node_id=node, index=idx, question=question, options=options)

    idx, answer = data.get("index"), data.get("answer")
    if type(idx) is not int or not 0 <= idx < len(questions):
        raise RequestError(422, "缺少 index 或题目下标越界")
    _, options, key, explanation = questions[idx]
    if type(answer) is not int or not 0 <= answer < len(options):
        raise RequestError(422, "缺少 answer 或选项下标越界")
    cid = data.get("client_id")
    if cid is not None:
        identifier(cid, "client_id")
    payload = json.dumps([learner, node, idx, answer])

    # 在查重之前申请写锁。事件和去重结果同一事务提交，失败时一起回滚。
    with db:
        db.execute("BEGIN IMMEDIATE")
        old = db.execute("SELECT payload,response FROM answer_dedup WHERE client_id=?",
                         (cid,)).fetchone()
        if old:
            if old[0] != payload:
                raise RequestError(409, "同一 client_id 对应不同作答")
            return dict(json.loads(old[1]), duplicate=True)
        correct = answer == key
        db.execute("""INSERT INTO events (learner_id,node_id,idx,answer,correct,client_id,received_ms)
                      VALUES (?,?,?,?,?,?,?)""",
                   (learner, node, idx, answer, correct, cid, time.time_ns() // 1000000))
        state = next(x for x in report(db, learner)["nodes"] if x["node_id"] == node)
        result = dict(client_id=cid, duplicate=False, correct=correct, explanation=explanation,
                      mastery=state["mastery"], events=state["events"])
        if cid is not None:
            db.execute("INSERT INTO answer_dedup VALUES (?,?,?)", (cid, payload, json.dumps(result)))
        return result


class Handler(BaseHTTPRequestHandler):
    def send(self, body, mime="application/json; charset=utf-8", status=200):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def handle_request(self):
        path = unquote(urlsplit(self.path).path)
        try:
            if self.command == "POST":
                size = self.headers.get("Content-Length", "")
                if not size.isdecimal() or not 0 < int(size) <= 65536:
                    raise RequestError(422, "请求长度无效")
                body = json.loads(self.rfile.read(int(size)))
                with closing(sqlite3.connect(DB)) as db:
                    return self.send(submit(db, path, body))
            if path.startswith("/api/report/"):
                with closing(sqlite3.connect(DB)) as db:
                    return self.send(report(db, path[len("/api/report/"):]))
            if path in ("/lesson", "/lesson/"):
                lesson=ROOT / "courseware_interactive.html"
                if not lesson.is_file():
                    raise RequestError(404, "先生成互动课件")
                return self.send(lesson.read_bytes(), "text/html; charset=utf-8")
            if path in ("/", "/app"):
                self.send_response(302)
                self.send_header("Location", "/app/")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                return
            if path.startswith("/app/"):
                file = (WEB / (path[5:] or "index.html")).resolve()
                if WEB in file.parents and file.is_file():
                    mime = {".webmanifest": "application/manifest+json", ".js": "text/javascript",
                            ".css": "text/css", ".html": "text/html; charset=utf-8"}.get(file.suffix)
                    return self.send(file.read_bytes(), mime or mimetypes.guess_type(str(file))[0]
                                     or "application/octet-stream")
            raise RequestError(404, "未找到资源")
        except RequestError as exc:
            self.send(dict(detail=exc.detail), status=exc.status)
        except (UnicodeError, ValueError):
            self.send(dict(detail="请求格式无效"), status=422)
        except sqlite3.Error:
            self.send(dict(detail="数据库暂时不可用"), status=503)

    do_GET = do_HEAD = do_POST = handle_request


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    init_db()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        print(f"http://127.0.0.1:{args.port}/app/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
