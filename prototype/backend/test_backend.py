"""运行 python test_backend.py。服务仅使用临时数据库和随机本机端口。"""
import json
import sqlite3
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch

import main


class QuietHandler(main.Handler):
    def log_message(self, *args):
        pass


class LabServiceTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db_patch = patch.object(main, "DB", Path(tmp.name) / "test.db")
        db_patch.start()
        self.addCleanup(db_patch.stop)
        main.init_db()
        self.server = main.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        threading.Thread(target=self.server.serve_forever, args=(0.02,), daemon=True).start()
        self.quiz = dict(learner_id="u_test", node_id="convergence_test")
        self.answer = dict(self.quiz, client_id="u_test_1_x", index=0, answer=2)

    def api(self, path, body=None, expected=200):
        with closing(HTTPConnection(*self.server.server_address, timeout=8)) as conn:
            if body is None:
                conn.request("GET", "/api/" + path)
            else:
                conn.request("POST", "/api/" + path, json.dumps(body), {"Content-Type": "application/json"})
            response = conn.getresponse()
            self.assertEqual(response.status, expected)
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            return json.loads(response.read())

    def test_quiz_report_and_learner_isolation(self):
        quiz = self.api("quiz", self.quiz)
        self.assertEqual(quiz["index"], 0)
        self.assertEqual(len(quiz["options"]), 4)
        self.assertNotIn("answer", quiz)
        first = self.api("answer", self.answer)
        self.assertEqual((first["correct"], first["mastery"], first["events"]), (True, 1, 1))
        self.assertEqual(self.api("quiz", self.quiz)["index"], 1)
        other = dict(self.answer, client_id="u_test_2_y", index=1, answer=0)
        second = self.api("answer", other)
        self.assertEqual((second["correct"], second["mastery"], second["events"]), (False, 0.5, 2))
        self.assertEqual(self.api("report/u_other")["events"], 0)
        replay = self.api("answer", self.answer)
        self.assertEqual(replay, dict(first, duplicate=True))
        self.assertEqual(self.api("report/u_test")["events"], 2)

    def test_concurrent_idempotency(self):
        barrier = threading.Barrier(6)
        def post(_):
            barrier.wait(timeout=5)
            return self.api("answer", self.answer)
        with ThreadPoolExecutor(max_workers=6) as pool:
            results = list(pool.map(post, range(6)))
        duplicates = sum(x["duplicate"] for x in results)
        count = self.api("report/u_test")["events"]
        with closing(sqlite3.connect(main.DB)) as db:
            dedup = db.execute("SELECT COUNT(*) FROM answer_dedup").fetchone()[0]
        print(f"parallel=6 client_id=u_test_1_x duplicate=true:{duplicates} events={count} dedup={dedup}")
        self.assertEqual((duplicates, count, dedup), (5, 1, 1))

    def test_payload_conflict_409(self):
        self.api("answer", self.answer)
        self.api("answer", dict(self.answer, answer=0), 409)
        node = self.api("report/u_test")["nodes"][0]
        self.assertEqual((node["events"], node["correct"]), (1, 1))

    def test_bad_node_404_and_missing_index_422(self):
        self.api("answer", dict(self.answer, node_id="series_convergence"), 404)
        self.api("answer", dict(self.quiz, answer=2), 422)
        self.api("answer", dict(self.answer, answer=True), 422)
        self.assertEqual(self.api("report/u_test")["events"], 0)

    def test_transaction_rollback(self):
        with closing(sqlite3.connect(main.DB)) as db:
            db.executescript("""CREATE TRIGGER test_failure BEFORE INSERT ON answer_dedup
                                BEGIN SELECT RAISE(ABORT, 'test failure'); END;""")
            self.api("answer", self.answer, 503)
            self.assertEqual(self.api("report/u_test")["events"], 0)
            db.execute("DROP TRIGGER test_failure")
        self.assertFalse(self.api("answer", self.answer)["duplicate"])
        self.assertEqual(self.api("report/u_test")["events"], 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
