import gzip
import json
from pathlib import Path
import shutil
import ssl
import subprocess
import tempfile
import threading
import time
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import web_server


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = web_server.Server(("127.0.0.1", 0), web_server.Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown(); cls.server.server_close(); cls.thread.join(2)

    def setUp(self):
        with web_server.lock:
            web_server.sessions.clear(); web_server.creation_times.clear()

    def request(self, path, method="GET", token=None, body=None, headers=None):
        hdr = dict(headers or {})
        if token:
            hdr["X-Simulator-Token"] = token
        data = None
        if body is not None:
            data = json.dumps(body).encode(); hdr["Content-Type"] = "application/json"
        elif method == "POST":
            data = b""
        req = Request(self.base + path, data=data, headers=hdr, method=method)
        try:
            with urlopen(req, timeout=3) as res:
                return res.status, json.loads(res.read()) if "json" in res.headers.get("Content-Type", "") else res.read()
        except HTTPError as exc:
            try:
                return exc.code, json.loads(exc.read())
            finally:
                exc.close()

    def create(self):
        status, data = self.request("/api/web/session", "POST")
        self.assertEqual(status, 201)
        return data

    def pair(self, session):
        path = f"/api/web/join?sid={session['sid']}"
        status, claim = self.request(path, "POST", session["pair_token"]); self.assertEqual(status, 201)
        status, pending = self.request(f"/api/web/sensor?sid={session['sid']}", token=session["pc_token"]); self.assertEqual(status, 200)
        self.assertEqual(pending["pairing"]["code"], claim["code"])
        status, _ = self.request(f"/api/web/pairing?sid={session['sid']}", "POST", session["pc_token"], {"action": "approve", "claim_id": claim["claim_id"]}); self.assertEqual(status, 200)
        status, joined = self.request(path, token=claim["claim_token"]); self.assertEqual(status, 200)
        return joined["probe_token"]

    def test_static_allowlist_and_headers(self):
        self.assertEqual(self.request("/")[0], 200)
        self.assertEqual(self.request("/src/app.js")[0], 200)
        with urlopen(self.base + "/src/learning.mjs", timeout=3) as res:
            self.assertIn("javascript", res.headers["Content-Type"])
        self.assertEqual(self.request("/web_server.py")[0], 404)
        self.assertEqual(self.request("/reference_data/AeroPath/AeroPath.zip")[0], 404)
        with urlopen(self.base + "/", timeout=3) as res:
            self.assertIn("cdn.jsdelivr.net", res.headers["Content-Security-Policy"])

    def test_builtin_airway_case_is_served_with_optional_gzip(self):
        base = "/assets/airway/aeropath-04"
        status, report = self.request(base + ".json")
        self.assertEqual(status, 200)
        self.assertEqual(report["case"], 4)
        six_mm = next(check for check in report["diameter_checks"] if check["diameter_mm"] == 6)
        self.assertEqual([target["status"] for target in six_mm["targets"]], ["verified_in_mask"] * 2)

        request = Request(self.base + base + ".obj", headers={"Accept-Encoding": "gzip"})
        with urlopen(request, timeout=3) as response:
            self.assertEqual(response.headers["Content-Encoding"], "gzip")
            self.assertEqual(response.headers["Vary"], "Accept-Encoding")
            mesh = gzip.decompress(response.read())
        self.assertTrue(mesh.startswith(b"# AeroPath case 4,"))
        with urlopen(self.base + base + ".obj", timeout=3) as response:
            self.assertIsNone(response.headers["Content-Encoding"])
            self.assertEqual(response.read(), mesh)
        self.assertEqual(self.request(base + ".obj.gz")[0], 404)

    @unittest.skipUnless(shutil.which("openssl"), "OpenSSL CLI required to generate a test certificate")
    def test_local_https_serves_app_and_pairing_api(self):
        with tempfile.TemporaryDirectory() as folder:
            cert, key = Path(folder) / "cert.pem", Path(folder) / "key.pem"
            subprocess.run(
                [shutil.which("openssl"), "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                 "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
                 "-out", str(cert), "-keyout", str(key)],
                check=True, capture_output=True,
            )
            tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            tls.load_cert_chain(cert, key)
            trusted = ssl.create_default_context(cafile=str(cert))
            with web_server.Server(("127.0.0.1", 0), web_server.Handler, tls=tls) as https:
                thread = threading.Thread(target=https.serve_forever, daemon=True)
                thread.start()
                host = f"127.0.0.1:{https.server_port}"
                base = f"https://{host}"
                try:
                    with urlopen(base + "/", context=trusted, timeout=3) as response:
                        self.assertIn(b"/src/app.js", response.read())
                    create = Request(base + "/api/web/session", data=b"", headers={"Origin": base})
                    with urlopen(create, context=trusted, timeout=3) as response:
                        self.assertEqual(response.status, 201)
                        session = json.load(response)
                    link = Request(base + f"/api/web/join?sid={session['sid']}", data=b"",
                                   headers={"Origin": base, "X-Simulator-Token": session["pair_token"]})
                    with urlopen(link, context=trusted, timeout=3) as response:
                        self.assertEqual(response.status, 201)
                        self.assertRegex(json.load(response)["code"], r"^\d{6}$")
                finally:
                    https.shutdown()
                    thread.join(timeout=3)

    def test_pair_sensor_and_mirrored_state_are_role_isolated(self):
        session = self.create(); probe = self.pair(session); sid = session["sid"]
        packet = {"seq": 1, "yaw": 12, "pitch": -4, "roll": 7}
        self.assertEqual(self.request(f"/api/web/sensor?sid={sid}", "POST", probe, packet)[0], 200)
        received = self.request(f"/api/web/sensor?sid={sid}", token=session["pc_token"])[1]
        self.assertEqual(received["yaw"], 12)
        sim = {"segment": "trachea", "u": .4, "bendX": 2, "bendY": 3, "roll": 4, "depth": 20, "breathingMs": 1250}
        self.assertEqual(self.request(f"/api/web/state?sid={sid}", "POST", session["pc_token"], sim)[0], 200)
        self.assertEqual(self.request(f"/api/web/state?sid={sid}", token=probe)[1]["segment"], "trachea")
        self.assertEqual(self.request(f"/api/web/state?sid={sid}", token=probe)[1]["breathingMs"], 1250)
        self.assertEqual(self.request(f"/api/web/state?sid={sid}", "POST", session["pc_token"],
                                      {**sim, "breathingMs": -1})[0], 400)
        self.assertEqual(self.request(f"/api/web/state?sid={sid}", token=session["pc_token"])[0], 403)
        self.assertEqual(self.request(f"/api/web/sensor?sid={sid}", "POST", session["pc_token"], packet)[0], 403)

    def test_reject_cross_origin_and_invalid_numbers(self):
        self.assertEqual(self.request("/api/web/session", "POST", headers={"Origin": "https://evil.example"})[0], 403)
        session = self.create(); probe = self.pair(session); sid = session["sid"]
        self.assertEqual(self.request(f"/api/web/sensor?sid={sid}", "POST", probe, {"seq": 1, "yaw": 999, "pitch": 0, "roll": 0})[0], 400)
        bad = {"segment": "not-real", "u": 0, "bendX": 0, "bendY": 0, "roll": 0, "depth": 0}
        self.assertEqual(self.request(f"/api/web/state?sid={sid}", "POST", session["pc_token"], bad)[0], 400)

    def test_stale_motion_and_view_pause_then_resume_in_the_same_session(self):
        session = self.create()
        probe = self.pair(session)
        sid, pc = session["sid"], session["pc_token"]
        sensor = f"/api/web/sensor?sid={sid}"
        view = f"/api/web/state?sid={sid}"
        pose = {"seq": 1, "yaw": 12, "pitch": -4, "roll": 7}
        state = {"segment": "trachea", "u": .4, "bendX": 2, "bendY": 3, "roll": 4, "depth": 20}
        self.assertFalse(self.request(sensor, token=pc)[1]["sensor_active"])
        self.assertFalse(self.request(view, token=probe)[1]["state_active"])
        self.assertEqual(self.request(sensor, "POST", probe, pose)[0], 200)
        self.assertEqual(self.request(view, "POST", pc, state)[0], 200)
        with web_server.lock:
            web_server.sessions[sid]["sensor_at"] -= web_server.SENSOR_TTL + 1
            web_server.sessions[sid]["state_at"] -= web_server.STATE_TTL + 1
        stale = self.request(sensor, token=pc)[1]
        self.assertTrue(stale["paired"])
        self.assertFalse(stale["sensor_active"])
        self.assertNotIn("yaw", stale)
        self.assertEqual(self.request(view, token=probe)[1], {"state_active": False})
        self.request(sensor, "POST", probe, pose)
        self.assertFalse(self.request(sensor, token=pc)[1]["sensor_active"])
        self.request(sensor, "POST", probe, {**pose, "seq": 2, "yaw": 6})
        self.request(view, "POST", pc, {**state, "segment": "leftMain"})
        self.assertEqual(self.request(sensor, token=pc)[1]["yaw"], 6)
        self.assertEqual(self.request(view, token=probe)[1]["segment"], "leftMain")

    def test_the_phone_receives_the_desktop_branch_preview(self):
        session = self.create()
        probe = self.pair(session)
        view = f"/api/web/state?sid={session['sid']}"
        state = {"segment": "pharynx", "u": .95, "bendX": 0, "bendY": 30,
                 "roll": 180, "depth": 40, "branchTarget": "rightPiriform"}
        self.assertEqual(self.request(view, "POST", session["pc_token"], state)[0], 200)
        self.assertEqual(self.request(view, token=probe)[1]["branchTarget"], "rightPiriform")
        self.assertEqual(self.request(view, "POST", session["pc_token"],
                                      {**state, "segment": "rightPiriform", "branchTarget": None})[0], 200)
        phone_view = self.request(view, token=probe)[1]
        self.assertIsNone(phone_view["branchTarget"])
        self.assertEqual(phone_view["segment"], "rightPiriform")

    def test_phone_steering_resume_and_desktop_takeover_are_relayed(self):
        session = self.create()
        probe = self.pair(session)
        sid, pc = session["sid"], session["pc_token"]
        sensor, view = f"/api/web/sensor?sid={sid}", f"/api/web/state?sid={sid}"
        state = {"segment": "oral", "u": .03, "bendX": 2, "bendY": 3, "roll": 4, "depth": 0}
        self.assertEqual(self.request(view, "POST", pc, {**state, "pcSteeringEpoch": 12})[0], 200)
        self.assertEqual(self.request(view, token=probe)[1]["pcSteeringEpoch"], 12)
        pose = {"seq": 1, "yaw": 0, "pitch": 0, "roll": 0, "resumeSteeringEpoch": 12}
        self.assertEqual(self.request(sensor, "POST", probe, {**pose, "resumeSteeringEpoch": True})[0], 400)
        self.assertEqual(self.request(sensor, "POST", probe, pose)[0], 200)
        self.assertEqual(self.request(sensor, token=pc)[1]["resumeSteeringEpoch"], 12)
        self.request(sensor, "POST", probe, {**pose, "seq": 2, "resumeSteeringEpoch": 0})
        self.assertNotIn("resumeSteeringEpoch", self.request(sensor, token=pc)[1])

    def test_calibration_rejects_old_samples_and_new_qr_replaces_old_probe(self):
        session = self.create()
        probe = self.pair(session)
        sid, pc = session["sid"], session["pc_token"]
        sensor = f"/api/web/sensor?sid={sid}"
        pose = {"seq": 1, "yaw": 12, "pitch": -4, "roll": 7}
        self.request(sensor, "POST", probe, pose)
        self.assertEqual(self.request(f"/api/web/zero?sid={sid}", "POST", pc)[1]["zero_seq"], 1)
        ack = self.request(sensor, "POST", probe, {**pose, "seq": 2, "zero_seq": 0})[1]
        self.assertEqual(ack["zero_seq"], 1)
        self.assertFalse(self.request(sensor, token=pc)[1]["sensor_active"])
        self.request(sensor, "POST", probe, {**pose, "seq": 3, "zero_seq": 1, "yaw": 0})
        self.assertEqual(self.request(sensor, token=pc)[1]["yaw"], 0)
        with web_server.lock:
            web_server.sessions[sid]["created"] -= web_server.UNPAIRED_TTL + 1
        code, invitation = self.request(f"/api/web/pairing?sid={sid}", "POST", pc, {"action": "reset"})
        self.assertEqual(code, 200)
        self.assertEqual(self.request(sensor, "POST", probe, pose)[0], 403)
        replacement = self.pair({**session, "pair_token": invitation["pair_token"]})
        self.assertNotEqual(probe, replacement)
        self.assertEqual(self.request(sensor, "POST", replacement, {**pose, "seq": 0, "zero_seq": 1})[0], 200)
        self.assertTrue(self.request(sensor, token=pc)[1]["sensor_active"])

    def test_phone_drags_require_a_live_view_and_preserve_order(self):
        session = self.create()
        probe = self.pair(session)
        sid, pc = session["sid"], session["pc_token"]
        drag = f"/api/web/drag?sid={sid}"
        view = f"/api/web/state?sid={sid}"
        sensor = f"/api/web/sensor?sid={sid}"
        state = {"segment": "oral", "u": 0, "bendX": 0, "bendY": 0, "roll": 0, "depth": 0}
        first = {"epoch": 1, "seq": 1, "amounts": [2, -.5]}

        self.request(view, "POST", pc, state)
        self.assertEqual(self.request(view, token=probe)[1]["phoneDragEpoch"], 0)
        self.request(drag, "POST", probe, first)
        self.assertFalse(self.request(sensor, token=pc)[1].get("phoneDrags"))

        self.request(view, "POST", pc, {**state, "phoneDragEpoch": 1})
        self.assertEqual(self.request(view, token=probe)[1]["phoneDragEpoch"], 1)
        self.assertEqual(self.request(drag, "POST", pc, first)[0], 403)
        self.assertEqual(self.request(drag, "POST", probe, {**first, "amounts": [65]})[0], 400)
        self.request(drag, "POST", probe, first)
        self.request(drag, "POST", probe, first)
        self.request(drag, "POST", probe, {**first, "seq": 2, "amounts": [-1.5]})
        read = self.request(sensor, token=pc)[1]
        self.assertFalse(read["sensor_active"])
        self.assertEqual(read["phoneDrags"], [
            {"epoch": 1, "seq": 1, "amounts": [2, -.5]},
            {"epoch": 1, "seq": 2, "amounts": [-1.5]},
        ])
        with web_server.lock:
            drags = web_server.sessions[sid]["phone_drags"]
            for index, (stamp, packet) in enumerate(drags):
                drags[index] = (stamp - web_server.PHONE_DRAG_TTL - 1, packet)
        self.assertFalse(self.request(sensor, token=pc)[1].get("phoneDrags"))

        self.request(view, "POST", pc, {**state, "phoneDragEpoch": 2})
        self.request(drag, "POST", probe, {**first, "seq": 3})
        self.assertFalse(self.request(sensor, token=pc)[1].get("phoneDrags"))
        self.request(drag, "POST", probe, {**first, "epoch": 2, "seq": 3})
        self.request(view, "POST", pc, state)
        self.assertFalse(self.request(sensor, token=pc)[1].get("phoneDrags"))

    def test_expired_invitation_cannot_be_kept_alive_by_polling(self):
        session = self.create()
        sid = session["sid"]
        with web_server.lock:
            web_server.sessions[sid]["created"] = time.monotonic() - web_server.UNPAIRED_TTL - 1
        self.assertEqual(self.request(f"/api/web/sensor?sid={sid}", token=session["pc_token"])[0], 403)
        self.assertEqual(self.request(f"/api/web/join?sid={sid}", "POST", session["pair_token"])[0], 403)


if __name__ == "__main__":
    unittest.main()

