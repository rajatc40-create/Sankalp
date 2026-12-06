"""
Local Development & Testing Server for Horizon OS
Run: python local_dev_server.py
Opens at http://127.0.0.1:8765 (or your PC LAN IP on Mobile Wi-Fi)
"""

import os
import json
import datetime
import urllib.request
from http.server import HTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
STATE_FILE = os.path.join(BASE_DIR, "local_horizon_state.json")


def ist_info(offset_days=0):
    ist_tz = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    now = datetime.datetime.now(ist_tz) + datetime.timedelta(days=offset_days)
    return {
        "date": now.strftime("%Y-%m-%d"),
        "hhmm": now.strftime("%H:%M"),
        "minutes": now.hour * 60 + now.minute,
        "isSunday": now.weekday() == 6,
    }


def default_state():
    return {
        "northStarQuote": "We overestimate what we can do in 1 year, and underestimate what we can do in 10. Your 2036 self is counting on today.",
        "visions": [
            {"id": "v1", "title": "Financial Independence & Consistent Systematic Trading/Business", "targetYear": 2036, "progress": 10, "bridge2027": "Execute strict risk-managed trading + daily process for 12 straight months"}
        ],
        "goals": [
            {"id": "g1", "title": "Execute my trading/business playbook with zero emotional discipline breaks", "difficulty": "Hard", "why": "True freedom and peace of mind for myself and my family", "feeling": "Calm, proud, and in complete control", "funded": True, "progress": 15, "visionId": "v1"},
            {"id": "g2", "title": "Build peak physical energy & 7.5h sleep discipline", "difficulty": "Hard", "why": "Sharp focus under pressure requires a healthy body", "feeling": "Energetic, clear-headed, unstoppable", "funded": True, "progress": 20, "visionId": "v1"}
        ],
        "monthlyHabit": {
            "name": "Daily Deep Execution + Pre-Market / Review Ritual",
            "fullVersion": "60 mins focused execution + journal log before 10:00 PM",
            "microVersion": "10 mins focused review + write 1 key lesson (Worst-Day Insurance)",
            "reward": "Guilt-free favorite treat / evening show after logging",
            "cue": "Favorite instrumental playlist + phone on Do Not Disturb",
            "goalId": "g1",
            "verdict": "Keep",
            "startDate": ist_info(0)["date"]
        },
        "premortems": [
            {"id": "pm1", "quarter": "Q1 2027", "type": "Behavioral", "fear": "Late nights or stressful day causes me to skip my routine twice", "thenAction": "Immediately switch to the 10-min Micro Version before 8:30 PM to never miss twice"}
        ],
        "dailyLogs": {},
        "reviews": [],
        "alerts": {
            "morningOn": True, "morningTime": "07:00",
            "eveningOn": True, "eveningTime": "21:00",
            "sundayOn": True, "sundayTime": "20:00",
            "nmtOn": True, "nmtTime": "14:00",
            "appUrl": "http://127.0.0.1:8765"
        },
        "lastSent": {}
    }


def load_state():
    if os.path.exists(STATE_FILE):
        with open(STATE_FILE, "r", encoding="utf-8") as f:
            return {**default_state(), **json.load(f)}
    return default_state()


def save_state(st):
    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(st, f, indent=2)


class HorizonHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        parsed = urlparse(path).path
        if parsed == "/":
            parsed = "/index.html"
        rel = parsed.lstrip("/").replace("/", os.sep)
        return os.path.join(PUBLIC_DIR, rel)

    def send_json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/state":
            return self.send_json(200, {"ok": True, "backend": "local", "state": load_state()})
        if parsed.path == "/api/cron":
            ist = ist_info(0)
            return self.send_json(200, {"ok": True, "backend": "local", "istDate": ist["date"], "istTime": ist["hhmm"], "sent": []})
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            return self.send_json(400, {"ok": False, "error": "Invalid JSON"})

        if parsed.path == "/api/state":
            if not isinstance(body.get("state"), dict):
                return self.send_json(400, {"ok": False, "error": "Missing state"})
            save_state(body["state"])
            return self.send_json(200, {"ok": True, "backend": "local"})

        if parsed.path == "/api/test-telegram":
            token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
            chat_id = os.environ.get("TELEGRAM_CHAT_ID", "")
            if not token or not chat_id:
                return self.send_json(400, {"ok": False, "error": "Set TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID env vars"})
            st = load_state()
            msg = f"Sankalp OS Local Test ({ist_info(0)['hhmm']} IST) | Goals: {len(st.get('goals', []))}"
            req = urllib.request.Request(
                f"https://api.telegram.org/bot{token}/sendMessage",
                data=json.dumps({"chat_id": chat_id, "text": msg}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                return self.send_json(200, json.loads(resp.read().decode("utf-8")))

        return self.send_json(404, {"ok": False, "error": "Not found"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8765))
    srv = HTTPServer(("0.0.0.0", port), HorizonHandler)
    print(f"Sankalp OS running on http://127.0.0.1:{port}")
    srv.serve_forever()
