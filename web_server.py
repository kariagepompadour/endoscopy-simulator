#!/usr/bin/env python3
"""Static server and session-isolated phone relay for the endoscopy prototype.

Render supplies HTTPS. Sessions are in-memory and intentionally single-process.
Tokens are carried in headers (the invitation token is placed after the QR URL
fragment so it is not sent in HTTP referrers or access logs).
"""
from __future__ import annotations

import argparse
import gzip
import hmac
import http.server
import ipaddress
import json
import math
import mimetypes
import os
import secrets
import ssl
import threading
import time
from collections import deque
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
AIRWAY_ASSETS = {
    "/assets/airway/aeropath-04.obj": "text/plain",
    "/assets/airway/aeropath-04.json": "application/json",
}
SESSION_TTL, UNPAIRED_TTL, CLAIM_TTL = 3600, 180, 90
SENSOR_TTL, STATE_TTL = 1.5, 2
PHONE_DRAG_TTL = .45
MAX_BODY, MAX_SESSIONS, MAX_PER_CLIENT, MAX_PER_MINUTE = 4096, 200, 20, 30
sessions: dict[str, dict] = {}
creation_times: list[float] = []
lock = threading.Lock()


def finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def session_expired(item, now):
    return now - item["seen"] > SESSION_TTL or (
        not item["paired"] and now - item["created"] > UNPAIRED_TTL
    )


def prune(now):
    expired = [sid for sid, item in sessions.items() if session_expired(item, now)]
    for sid in expired:
        del sessions[sid]
    creation_times[:] = [stamp for stamp in creation_times if now - stamp < 60]


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def log_message(self, *_):
        pass  # Pairing URLs and tokens must not enter access logs.

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; "
                         "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                         "connect-src 'self' https://cdn.jsdelivr.net; object-src 'none'; "
                         "base-uri 'none'; frame-ancestors 'none'")
        if os.environ.get("RENDER") == "true":
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        super().end_headers()

    def json(self, status, value):
        payload = json.dumps(value, ensure_ascii=False, allow_nan=False,
                             separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        if status >= 400:
            self.close_connection = True
            self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)

    def body(self):
        if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
            raise ValueError("JSON content type required")
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError as exc:
            raise ValueError("Invalid content length") from exc
        if not 1 <= size <= MAX_BODY:
            raise ValueError("Invalid body length")
        value = json.loads(self.rfile.read(size))
        if not isinstance(value, dict):
            raise ValueError("JSON object required")
        return value

    def client_key(self):
        if os.environ.get("RENDER") == "true":
            candidate = self.headers.get("X-Forwarded-For", "").split(",")[0].strip()
            try:
                return str(ipaddress.ip_address(candidate))
            except ValueError:
                pass
        return self.client_address[0]

    def authenticated(self, query, role):
        sid = query.get("sid", [""])[0]
        token = self.headers.get("X-Simulator-Token", "")
        if len(sid) > 80 or len(token) > 100:
            return None
        item = sessions.get(sid)
        if not item or session_expired(item, time.monotonic()):
            return None
        expected = item.get(role + "_token")
        if not token or not expected or not hmac.compare_digest(token, expected):
            return None
        item["seen"] = time.monotonic()
        return item

    def serve_static(self, path):
        if path == "/healthz":
            return self.json(200, {"ok": True})
        if path == "/":
            path = "/index.html"
        if path in AIRWAY_ASSETS:
            return self.serve_airway_asset(path)
        decoded = unquote(path)
        candidate = (ROOT / decoded.lstrip("/")).resolve()
        allowed = candidate in {ROOT / "index.html", ROOT / "airway-review.html"} or (
            ROOT / "src" in candidate.parents and candidate.suffix in {".js", ".mjs", ".css", ".json"})
        if not allowed or ROOT not in candidate.parents or not candidate.is_file():
            return self.json(404, {"error": "Not found"})
        payload = candidate.read_bytes()
        ctype = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        if candidate.suffix in {".js", ".mjs"}:
            ctype = "text/javascript"
        self.send_response(200)
        self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith(("text/", "application/json")) else ""))
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)

    def serve_airway_asset(self, path):
        asset = ROOT / (path.lstrip("/") + ".gz")
        if not asset.is_file():
            return self.json(404, {"error": "Not found"})
        encodings = (value.strip().lower().partition(";")
                     for value in self.headers.get("Accept-Encoding", "").split(","))
        use_gzip = any(name.strip() == "gzip" and not quality for name, _, quality in encodings)
        payload = asset.read_bytes()
        if not use_gzip:
            payload = gzip.decompress(payload)
        self.send_response(200)
        self.send_header("Content-Type", AIRWAY_ASSETS[path] + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Vary", "Accept-Encoding")
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)

    def do_HEAD(self):
        self.serve_static(urlsplit(self.path).path)

    def do_GET(self):
        parsed = urlsplit(self.path)
        if not parsed.path.startswith("/api/web/"):
            return self.serve_static(parsed.path)
        try:
            query = parse_qs(parsed.query, max_num_fields=4)
        except ValueError:
            return self.json(400, {"error": "Invalid query"})
        with lock:
            if parsed.path == "/api/web/join":
                sid = query.get("sid", [""])[0]
                item, token = sessions.get(sid), self.headers.get("X-Simulator-Token", "")
                claim = item.get("claim") if item else None
                now = time.monotonic()
                if (not claim or session_expired(item, now) or now - claim["created"] > CLAIM_TTL
                        or not hmac.compare_digest(token, claim["token"])):
                    return self.json(403, {"error": "Pairing request expired"})
                result = {"status": claim["status"]}
                if claim["status"] == "approved":
                    result["probe_token"] = item["probe_token"]
                return self.json(200, result)
            role = "pc" if parsed.path == "/api/web/sensor" else "probe"
            item = self.authenticated(query, role)
            if not item:
                return self.json(403, {"error": "Invalid session"})
            if parsed.path == "/api/web/sensor":
                now = time.monotonic()
                fresh = item["sensor_at"] is not None and now - item["sensor_at"] <= SENSOR_TTL
                result = dict(item["sensor"]) if fresh else {}
                result["paired"] = item["paired"]
                result["sensor_active"] = fresh
                result["zero_seq"] = item["zero_seq"]
                if item["phone_drags"]:
                    result["phoneDrags"] = [
                        packet for received_at, packet in item["phone_drags"]
                        if now - received_at <= PHONE_DRAG_TTL
                    ]
                claim = item.get("claim")
                if claim and claim["status"] == "pending" and time.monotonic() - claim["created"] <= CLAIM_TTL:
                    result["pairing"] = {"claim_id": claim["id"], "code": claim["code"]}
                return self.json(200, result)
            if parsed.path == "/api/web/state":
                fresh = item["state_at"] is not None and time.monotonic() - item["state_at"] <= STATE_TTL
                return self.json(200, {"state_active": fresh, **(item["state"] if fresh else {})})
        self.json(404, {"error": "Not found"})

    def do_POST(self):
        parsed = urlsplit(self.path)
        origin = self.headers.get("Origin")
        if origin and urlsplit(origin).netloc != self.headers.get("Host", ""):
            return self.json(403, {"error": "Cross-origin request denied"})
        if parsed.path == "/api/web/session":
            if self.headers.get("Content-Length", "0") != "0":
                return self.json(400, {"error": "Expected empty body"})
            with lock:
                now = time.monotonic(); prune(now); client = self.client_key()
                if len(creation_times) >= MAX_PER_MINUTE or sum(x["client"] == client for x in sessions.values()) >= MAX_PER_CLIENT:
                    return self.json(429, {"error": "Session creation rate limit reached"})
                if len(sessions) >= MAX_SESSIONS:
                    return self.json(503, {"error": "Session capacity reached"})
                sid, pc, pair = secrets.token_urlsafe(18), secrets.token_urlsafe(32), secrets.token_urlsafe(32)
                sessions[sid] = {"pc_token": pc, "pair_token": pair, "probe_token": None,
                                 "created": now, "seen": now, "client": client, "paired": False,
                                 "claim": None, "sensor": {}, "sensor_at": None, "sensor_seq": 0,
                                 "phone_drags": deque(maxlen=16), "drag_seq": 0, "client_drag_seq": 0,
                                 "client_seq": -1, "zero_seq": 0, "state": {}, "state_at": None}
                creation_times.append(now)
            return self.json(201, {"sid": sid, "pc_token": pc, "pair_token": pair})
        try:
            query = parse_qs(parsed.query, max_num_fields=4)
            with lock:
                if parsed.path == "/api/web/join":
                    item = self.authenticated(query, "pair")
                    if not item or item["paired"]:
                        return self.json(403, {"error": "Pairing invitation unavailable"})
                    if item["claim"] and time.monotonic() - item["claim"]["created"] <= CLAIM_TTL:
                        return self.json(409, {"error": "Another phone is awaiting approval"})
                    claim = {"id": secrets.token_urlsafe(16), "token": secrets.token_urlsafe(32),
                             "code": f"{secrets.randbelow(1_000_000):06d}", "created": time.monotonic(), "status": "pending"}
                    item["claim"] = claim
                    return self.json(201, {"claim_id": claim["id"], "claim_token": claim["token"], "code": claim["code"]})
                if parsed.path == "/api/web/pairing":
                    data, item = self.body(), self.authenticated(query, "pc")
                    if not item:
                        return self.json(403, {"error": "Invalid session"})
                    claim, action = item["claim"], data.get("action")
                    if action not in ("approve", "reject", "reset"):
                        raise ValueError("Invalid pairing action")
                    if action == "reset":
                        item.update(paired=False, probe_token=None, claim=None, sensor={}, sensor_at=None,
                                    client_seq=-1, client_drag_seq=0, created=time.monotonic())
                        item["phone_drags"].clear()
                        item["pair_token"] = secrets.token_urlsafe(32)
                        return self.json(200, {"status": "reset", "pair_token": item["pair_token"]})
                    if (not claim or claim["status"] != "pending" or data.get("claim_id") != claim["id"]
                            or time.monotonic() - claim["created"] > CLAIM_TTL):
                        return self.json(409, {"error": "Pairing request unavailable"})
                    if action == "approve":
                        item["probe_token"], item["pair_token"], item["paired"] = secrets.token_urlsafe(32), None, True
                        claim["status"] = "approved"
                        return self.json(200, {"status": "approved"})
                    item["claim"] = None; item["pair_token"] = secrets.token_urlsafe(32)
                    return self.json(200, {"status": "rejected", "pair_token": item["pair_token"]})
                if parsed.path == "/api/web/zero":
                    item = self.authenticated(query, "pc")
                    if not item or self.headers.get("Content-Length", "0") != "0":
                        return self.json(403, {"error": "Invalid session"})
                    item["zero_seq"] += 1
                    item["sensor_at"] = None
                    return self.json(200, {"zero_seq": item["zero_seq"]})
                if parsed.path == "/api/web/sensor":
                    data, item = self.body(), self.authenticated(query, "probe")
                    if not item:
                        return self.json(403, {"error": "Invalid session"})
                    seq, zero_seq = data.get("seq"), data.get("zero_seq", 0)
                    resume_epoch = data.get("resumeSteeringEpoch", 0)
                    if (type(seq) is not int or seq < 0 or type(zero_seq) is not int
                            or type(resume_epoch) is not int or not 0 <= resume_epoch <= 2**53 - 1
                            or not all(finite(data.get(k)) and abs(data[k]) <= 360 for k in ("yaw", "pitch", "roll"))):
                        raise ValueError("Invalid sensor packet")
                    if zero_seq != item["zero_seq"] or seq <= item["client_seq"]:
                        return self.json(200, {"ok": True, "zero_seq": item["zero_seq"]})
                    item["client_seq"] = seq
                    item["sensor_at"] = time.monotonic()
                    item["sensor_seq"] += 1
                    item["sensor"] = {"seq": item["sensor_seq"], **{k: data[k] for k in ("yaw", "pitch", "roll")}}
                    if resume_epoch:
                        item["sensor"]["resumeSteeringEpoch"] = resume_epoch
                    return self.json(200, {"ok": True, "zero_seq": item["zero_seq"]})
                if parsed.path == "/api/web/drag":
                    data, item = self.body(), self.authenticated(query, "probe")
                    if not item:
                        return self.json(403, {"error": "Invalid session"})
                    epoch, seq, amounts = data.get("epoch"), data.get("seq"), data.get("amounts")
                    if (type(epoch) is not int or epoch < 1 or type(seq) is not int or seq < 1
                            or not isinstance(amounts, list) or not 1 <= len(amounts) <= 8
                            or not all(type(amount) in (int, float) and 0 < abs(amount) <= 64 for amount in amounts)):
                        raise ValueError("Invalid phone drag")
                    now = time.monotonic()
                    if (item["state"].get("phoneDragEpoch") != epoch or now - item["state_at"] > STATE_TTL
                            or seq <= item["client_drag_seq"]):
                        return self.json(200, {"ok": True})
                    item["client_drag_seq"] = seq
                    item["drag_seq"] += 1
                    item["phone_drags"].append((now, {"seq": item["drag_seq"], "epoch": epoch, "amounts": amounts}))
                    return self.json(200, {"ok": True})
                if parsed.path == "/api/web/state":
                    data, item = self.body(), self.authenticated(query, "pc")
                    if not item:
                        return self.json(403, {"error": "Invalid session"})
                    if data.get("segment") not in ALLOWED_SEGMENTS or not all(finite(data.get(k)) for k in ("u", "bendX", "bendY", "roll", "depth")):
                        raise ValueError("Invalid simulation state")
                    breathing_ms = data.get("breathingMs", 0)
                    if not finite(breathing_ms) or breathing_ms < 0:
                        raise ValueError("Invalid breathing state")
                    drag_epoch = data.get("phoneDragEpoch", 0)
                    if type(drag_epoch) is not int or not 0 <= drag_epoch <= 2**53 - 1:
                        raise ValueError("Invalid phone drag epoch")
                    steering_epoch = data.get("pcSteeringEpoch", 0)
                    if type(steering_epoch) is not int or not 0 <= steering_epoch <= 2**53 - 1:
                        raise ValueError("Invalid steering epoch")
                    branch_target = data.get("branchTarget")
                    if branch_target is not None and (type(branch_target) is not str or branch_target not in ALLOWED_SEGMENTS):
                        raise ValueError("Invalid branch target")
                    if drag_epoch != item["state"].get("phoneDragEpoch", 0):
                        item["phone_drags"].clear()
                    item["state"] = {k: data[k] for k in ("segment", "u", "bendX", "bendY", "roll", "depth")}
                    item["state"]["breathingMs"] = breathing_ms
                    item["state"]["phoneDragEpoch"] = drag_epoch
                    item["state"]["pcSteeringEpoch"] = steering_epoch
                    item["state"]["branchTarget"] = branch_target
                    item["state_at"] = time.monotonic()
                    return self.json(200, {"ok": True})
        except (ValueError, json.JSONDecodeError) as exc:
            return self.json(400, {"error": str(exc)})
        self.json(404, {"error": "Not found"})


ALLOWED_SEGMENTS = frozenset({
    "oral", "pharynx", "rightPiriform", "leftPiriform", "esophagus", "cardia", "stomach", "pylorus", "duodenum",
    "larynx", "trachea", "rightMain", "leftMain", "rUpper", "bronchusIntermedius",
    "rMiddle", "rLower", "lUpper", "lLower", "RB1", "RB2", "RB3", "RB4", "RB5",
    "RB6", "RB8", "LB1_2", "LB3", "LB6", "LB8"
})


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, handler, *, tls=None):
        super().__init__(address, handler)
        if tls is not None:
            self.socket = tls.wrap_socket(self.socket, server_side=True, do_handshake_on_connect=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="0.0.0.0" if "PORT" in os.environ else "127.0.0.1",
                        help="IPv4 bind address")
    parser.add_argument("--port", type=int, default=os.environ.get("PORT", "8000"))
    parser.add_argument("--tls-cert", type=Path, help="PEM certificate chain for local HTTPS")
    parser.add_argument("--tls-key", type=Path, help="PEM private key for local HTTPS")
    args = parser.parse_args()
    if bool(args.tls_cert) != bool(args.tls_key):
        parser.error("--tls-cert and --tls-key must be supplied together")
    tls = None
    if args.tls_cert:
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        try:
            tls.load_cert_chain(args.tls_cert, args.tls_key)
        except OSError as exc:
            parser.error(f"Cannot load TLS certificate and key: {exc}")
    with Server((args.host, args.port), Handler, tls=tls) as server:
        scheme = "https" if tls else "http"
        print(f"Endoscopy Simulator: {scheme}://{args.host}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

