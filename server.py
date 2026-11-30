"""Raasta's keyless HTTP application and transactional, room-scoped drill ledger."""
import json
import os
import re
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib import error, parse, request

from ward import BRIDGES, CLINICS, EDGES, POINTS, simulate

STATIC = Path(__file__).resolve().parent / "static"
DB = os.getenv("RAASTA_DB", "data/raasta.sqlite")
SPEECH = os.getenv("SPEECH_URL", "").rstrip("/")
ROOM = re.compile(r"[a-f0-9]{32}")
MIME = {".css":"text/css", ".js":"text/javascript", ".html":"text/html", ".wav":"audio/wav", ".svg":"image/svg+xml", ".ico":"image/x-icon"}


def connect():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def init():
    Path(DB).parent.mkdir(parents=True, exist_ok=True)
    with closing(connect()) as db:
        db.executescript("""PRAGMA journal_mode=WAL;
          CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY);
          CREATE TABLE IF NOT EXISTS reports(
            room TEXT REFERENCES rooms(id), id TEXT, observation TEXT NOT NULL, bridge TEXT,
            observed TEXT NOT NULL, lang TEXT, created TEXT NOT NULL, PRIMARY KEY(room,id));
          CREATE TABLE IF NOT EXISTS inspections(
            room TEXT REFERENCES rooms(id), id TEXT, bridge TEXT NOT NULL, created TEXT NOT NULL,
            finding TEXT, observed TEXT, closed TEXT, PRIMARY KEY(room,id));
          CREATE UNIQUE INDEX IF NOT EXISTS one_active ON inspections(room, bridge) WHERE closed IS NULL;
        """)


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def field(body, key, limit, required=True):
    value = body.get(key, "")
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise ValueError(f"Invalid {key}.")
    return value.strip()


def ledger(db, room):
    def rows(table):
        return [dict(x) for x in db.execute(f"SELECT * FROM {table} WHERE room=? ORDER BY created DESC,rowid DESC", (room,))]
    return {"reports": rows("reports"), "inspections": rows("inspections")}


def change(db, room, action, body):
    if action == "reset":
        if body.get("confirm") != "RESET":
            raise ValueError("Confirm the reset first.")
        for table in ("reports","inspections"):
            db.execute(f"DELETE FROM {table} WHERE room=?", (room,))
        return
    if action == "report":
        key = field(body, "id", 64)
        observation = field(body, "observation", 1500)
        observed = field(body, "observed", 180)
        lang = field(body,"lang",12)
        bridge = body.get("bridge")
        if bridge is not None and bridge not in BRIDGES:
            raise ValueError("Unknown bridge.")
        db.execute("INSERT INTO reports VALUES(?,?,?,?,?,?,?) ON CONFLICT(room,id) DO NOTHING",
                   (room,key,observation,bridge,observed,lang,timestamp()))
    elif action == "assign":
        bridge = field(body, "bridge", 10)
        if bridge not in BRIDGES:
            raise ValueError("Choose a mapped bridge.")
        key = field(body,"id",64)
        db.execute("INSERT OR IGNORE INTO inspections(room,id,bridge,created) VALUES(?,?,?,?)",
                   (room,key,bridge,timestamp()))
    elif action == "close":
        key = field(body,"id",64)
        finding = field(body,"finding",1500)
        observed = field(body,"observed",180)
        job = db.execute("SELECT * FROM inspections WHERE room=? AND id=?",(room,key)).fetchone()
        if not job:
            raise ValueError("Assignment is missing. Refresh the queue.")
        if job["closed"] and (job["finding"] != finding or job["observed"] != observed):
            raise ValueError("Another worker already closed this inspection.")
        db.execute("UPDATE inspections SET finding=?, observed=?, closed=? WHERE room=? AND id=? AND closed IS NULL",
                   (finding,observed,timestamp(),room,key))
    else:
        raise ValueError("Unknown action.")


class App(BaseHTTPRequestHandler):
    server_version = "Raasta/1"

    def reply(self, status, value, mime="application/json"):
        raw = value if isinstance(value, bytes) else json.dumps(value,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Cache-Control","no-store")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Length",str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, fmt, *args):
        # Shared-room links are capabilities. Do not write them to access logs.
        return

    def handle_request(self, post):
        url = parse.urlsplit(self.path)
        path = url.path
        if not post and path == "/health":
            return self.reply(200,{"ok":True})
        if not post and path == "/api/ward":
            return self.reply(200,{"points":POINTS,"edges":EDGES,"bridges":BRIDGES,"clinics":CLINICS})
        if post and self.headers.get("Origin") and parse.urlsplit(self.headers["Origin"]).netloc != self.headers.get("Host"):
            return self.reply(403,{"error":"Open this drill directly."})
        if path.startswith("/api/speech/"):
            if not post and path == "/api/speech/status":
                try:
                    if not SPEECH:
                        raise ValueError()
                    with request.urlopen(SPEECH+"/health",timeout=1.5) as response:
                        return self.reply(200,json.load(response))
                except (OSError,ValueError):
                    return self.reply(200,{"available":False})
            if post and path == "/api/speech/transcribe" and SPEECH:
                lang = parse.parse_qs(url.query).get("lang",["auto"])[0]
                if lang not in ("auto","hi","en"):
                    raise ValueError("Invalid language.")
                payload = self.read_bytes(6*1024*1024)
                try:
                    with request.urlopen(request.Request(SPEECH+"/transcribe?lang="+lang,data=payload,
                         headers={"Content-Type":"application/octet-stream"}),timeout=75) as response:
                        return self.reply(200,json.load(response))
                except error.HTTPError as exc:
                    return self.reply(exc.code,json.load(exc))
                except OSError:
                    return self.reply(503,{"error":"Speech worker unavailable. Try browser dictation or type."})
        if not post and path.startswith("/api/simulate/"):
            return self.reply(200,simulate(path.split("/")[-1]))
        if post and path == "/api/rooms":
            room = secrets.token_hex(16)
            with closing(connect()) as db, db:
                db.execute("INSERT INTO rooms VALUES(?)",(room,))
            return self.reply(201,{"room":room})
        parts = path.strip("/").split("/")
        if len(parts) in (3,4) and parts[:2] == ["api","rooms"] and ROOM.fullmatch(parts[2]):
            room = parts[2]
            with closing(connect()) as db, db:
                db.execute("BEGIN IMMEDIATE" if post else "BEGIN")
                if not db.execute("SELECT 1 FROM rooms WHERE id=?",(room,)).fetchone():
                    return self.reply(404,{"error":"This drill room no longer exists."})
                if post and len(parts)==4:
                    body = json.loads(self.read_bytes(10000))
                    if not isinstance(body,dict):
                        raise ValueError("Expected a JSON object.")
                    change(db,room,parts[3],body)
                elif post or len(parts)!=3:
                    return self.reply(404,{"error":"Unknown route."})
                result=ledger(db,room)
                db.commit()
            return self.reply(200,result)
        if not post:
            asset = (STATIC/(parse.unquote(path).lstrip("/") or "index.html")).resolve()
            if STATIC in asset.parents and asset.is_file():
                return self.reply(200,asset.read_bytes(),MIME.get(asset.suffix,"application/octet-stream"))
        self.reply(404,{"error":"Not found."})

    def read_bytes(self, maximum):
        size = int(self.headers.get("Content-Length",0))
        if not 0<size<=maximum:
            raise ValueError("Invalid request size.")
        return self.rfile.read(size)

    def dispatch(self, post):
        try:
            self.handle_request(post)
        except (ValueError,TypeError) as exc:
            self.reply(400,{"error":str(exc)})
        except (ConnectionError,TimeoutError):
            return
        except sqlite3.Error:
            self.reply(503,{"error":"Storage is busy. Try again."})

    def do_GET(self):
        self.dispatch(False)

    def do_POST(self):
        self.dispatch(True)


if __name__ == "__main__":
    init()
    port=int(os.environ.get("PORT","8765"))
    print(f"Raasta listening on {port}",flush=True)
    ThreadingHTTPServer(("0.0.0.0",port), App).serve_forever()
