"""A small natural-voice server for PolyglotR: Kokoro-82M behind an OpenAI-compatible endpoint.

    python3 dev/tts_server.py [--port 8880]        then, in the app: Settings > Natural voice,
                                                    address http://localhost:8880/v1, "Use it"
    POLYGLOTR_TTS_URL=http://localhost:8880/v1      for the Shiny app (the server calls it)

POST /v1/audio/speech  {"input": "...", "voice": "af_heart", "speed": 1, "response_format": "mp3"|"wav", "lang_code": "en"}
GET  /v1/models, /health

Voices (Kokoro v1.0): en af_heart, pt pf_dora, es ef_dora, fr ff_siwis, hi hf_alpha, zh zf_xiaoxiao (and the other
Kokoro voices: the first letter gives the language). It needs what dev/video/kokoro_tts.py needs (onnxruntime,
misaki, phonemizer-fork, espeakng-loader, the model files) and ffmpeg for mp3 (wav otherwise). For a production
server, Kokoro-FastAPI (github.com/remsky/Kokoro-FastAPI) offers the same endpoint with a GPU option.
"""
import argparse, io, json, os, shutil, subprocess, sys, threading, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "video"))
import numpy as np  # noqa: E402
import kokoro_tts as K  # noqa: E402

LANG_OF = {"a": "en", "b": "en-gb", "p": "pt", "e": "es", "f": "fr", "h": "hi", "z": "zh", "i": "it"}
DEFAULT = {"en": "af_heart", "pt": "pf_dora", "es": "ef_dora", "fr": "ff_siwis", "hi": "hf_alpha", "zh": "zf_xiaoxiao"}
LOCK = threading.Lock()            # one synthesis at a time (onnxruntime uses every core anyway)


def synth(text, voice, speed):
    lang = LANG_OF.get(voice[:1], "en")
    with LOCK:
        a, _ = K.synth(text, lang, voice, speed=speed)
    return a


def to_wav(a):
    b = io.BytesIO(); w = wave.open(b, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(K.SR)
    w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()
    return b.getvalue()


def to_mp3(wav):
    r = subprocess.run(["ffmpeg", "-v", "error", "-f", "wav", "-i", "-", "-b:a", "96k", "-f", "mp3", "-"], input=wav, capture_output=True, check=True)
    return r.stdout


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")   # pages on the internet or from a file may call localhost

    def reply(self, code, body, ctype="application/json"):
        self.send_response(code); self.cors(); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(body))); self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()

    def do_GET(self):
        if self.path.rstrip("/").endswith("/models"):
            return self.reply(200, json.dumps({"data": [{"id": "kokoro", "object": "model"}], "voices": DEFAULT}).encode())
        self.reply(200, b'{"ok": true}')

    def do_POST(self):
        if not self.path.rstrip("/").endswith("/audio/speech"): return self.reply(404, b'{"error": "not found"}')
        try:
            req = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
            text = str(req.get("input") or "")[:1000]
            voice = str(req.get("voice") or DEFAULT.get(req.get("lang_code"), "af_heart"))
            if not text: return self.reply(400, b'{"error": "no input"}')
            wav = to_wav(synth(text, voice, float(req.get("speed") or 1)))
            if req.get("response_format", "mp3") == "mp3" and shutil.which("ffmpeg"):
                return self.reply(200, to_mp3(wav), "audio/mpeg")
            self.reply(200, wav, "audio/wav")
        except Exception as e:
            self.reply(500, json.dumps({"error": str(e)}).encode())


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--port", type=int, default=8880); ap.add_argument("--host", default="127.0.0.1")
    a = ap.parse_args()
    why = K.available()
    if why: sys.exit("Kokoro is not ready: " + why)
    print("PolyglotR natural voice on http://%s:%d/v1" % (a.host, a.port), flush=True)
    ThreadingHTTPServer((a.host, a.port), H).serve_forever()
