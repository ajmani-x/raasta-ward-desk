import concurrent.futures
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

import server
from ward import paths_to_clinic, simulate


class Network(unittest.TestCase):
    def test_school_closure_loses_two_lanes_and_market_has_detour(self):
        self.assertEqual(simulate("school")["affected"], ["Lotus Lane", "Tank Street"])
        alternative = simulate("market")
        self.assertEqual(alternative["affected"], [])
        self.assertIn("Station Road", alternative["routes"]["Bazaar Lane"])
        self.assertEqual(set(paths_to_clinic()), {"Lotus Lane","Tank Street","Bazaar Lane"})


class LiveLedger(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.TemporaryDirectory()
        self.old_db=server.DB
        server.DB=os.path.join(self.d.name,"drill.sqlite")
        server.init()
        self.http = server.ThreadingHTTPServer(("127.0.0.1",0),server.App)
        self.thread=threading.Thread(target=self.http.serve_forever,daemon=True)
        self.thread.start()
        self.url="http://127.0.0.1:%d"%self.http.server_port

    def tearDown(self):
        self.http.shutdown()
        self.http.server_close()
        self.thread.join()
        server.DB=self.old_db
        self.d.cleanup()

    def call(self,path,payload=None):
        req=urllib.request.Request(self.url+path,data=json.dumps(payload).encode() if payload is not None else None)
        with urllib.request.urlopen(req,timeout=5) as response:
            return json.load(response)

    def room(self):
        return "/api/rooms/"+self.call("/api/rooms",{})["room"]

    def test_concurrent_confirmation_assignment_and_field_history(self):
        url=self.room()
        report={"id":"same-call","observation":"A van turned back.","bridge":"market","observed":"10 minutes ago","lang":"en"}
        def submit(_):
            self.call(url+"/report",report)
            self.call(url+"/assign",{"bridge":"market","id":"check-1"})
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(submit,range(8)))
        state=self.call(url)
        self.assertEqual(len(state["reports"]),1)
        self.assertEqual(len(state["inspections"]),1)
        finding={"id":"check-1","finding":"A van crossed.","observed":"11 am"}
        self.call(url+"/close",finding)
        self.call(url+"/close",finding)
        reviewed=self.call(url)
        self.assertTrue(reviewed["inspections"][0]["closed"])
        self.assertEqual(reviewed["reports"][0]["observation"],report["observation"])
        with self.assertRaises(urllib.error.HTTPError):
            self.call(url+"/close",dict(finding,finding="different finding"))

    def test_unplaced_isolation_and_reset(self):
        a,b=self.room(),self.room()
        self.call(a+"/report",{"id":"u","bridge":None,"observed":"Just now","lang":"hi","observation":"पानी"})
        self.assertIsNone(self.call(a)["reports"][0]["bridge"])
        self.assertEqual(self.call(b)["reports"],[])
        with self.assertRaises(urllib.error.HTTPError):
            self.call(a+"/reset",{})
        self.call(b+"/reset",{"confirm":"RESET"})
        self.assertEqual(len(self.call(a)["reports"]),1)
        self.assertEqual(self.call("/api/simulate/market")["affected"],[])

    def test_invalid_request_is_rejected(self):
        a=self.room()
        with self.assertRaises(urllib.error.HTTPError) as err:
            self.call(a+"/assign",{"bridge":"unknown","id":"x"})
        self.assertEqual(err.exception.code,400)
        with self.assertRaises(urllib.error.HTTPError):
            self.call("/api/simulate/unknown")
        with self.assertRaises(urllib.error.HTTPError):
            self.call("/%2e%2e/server.py")
