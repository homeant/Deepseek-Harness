"""Local Qwen3-TTS for KnowWhale. Only the disposable worker imports MLX."""
import argparse
import base64
import uuid
import io
import json
import multiprocessing as mp
import os
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MODEL = "Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit"
BASE = "Qwen3-TTS-12Hz-1.7B-Base-4bit"
CLONE = "knowwhale"
REFERENCE = Path(__file__).with_name(CLONE)
if not REFERENCE.exists() and Path(__file__).with_name("dafeiyu").is_dir():
    REFERENCE = Path(__file__).with_name("dafeiyu")  # Existing installations keep their recording.
VOICES = ("serena", "vivian", "uncle_fu", "ryan", "aiden", "ono_anna", "sohee", "eric", "dylan")
WAKE_LINE = "我在，你说。"


def worker(pipe, directory, reference):
    os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1",
                      TOKENIZERS_PARALLELISM="false", TRANSFORMERS_VERBOSITY="error")
    import numpy as np
    import mlx.core as mx
    from mlx_audio.tts.utils import load

    model = load(str(directory))
    mx.set_cache_limit(256 * 1024 * 1024)
    if reference and not model.speech_tokenizer.has_encoder:
        raise ValueError("Missing voice reference encoder")
    while True:
        try:
            text, voice = pipe.recv()
        except EOFError:
            return
        # Make short acknowledgements consistent across cold and warm starts.
        mx.random.seed(123 if voice == "vivian" else 42)
        opts = dict(text=text, temperature=0.8, max_tokens=min(640, 55 + 6 * len(text)),
                    stream=True, streaming_interval=0.72)
        if reference:
            folder = reference if voice == CLONE else reference.parent / "voices" / voice
            transcript = (folder / "reference.txt").read_text(encoding="utf-8").strip()
            if not transcript:
                raise ValueError("Missing reference transcript")
            chunks = model.generate(
                lang_code="chinese", ref_audio=str(folder / "reference.wav"),
                ref_text=transcript, **opts)
        else:
            chunks = model.generate_custom_voice(
                speaker=voice, language="chinese",
                instruct="自然流畅地说普通话，语气温柔轻快，语速适中。", **opts)
        for chunk in chunks:
            if chunk.sample_rate != 24000:
                raise ValueError("Unexpected sample rate")
            audio = np.asarray(chunk.audio, dtype=np.float32).reshape(-1)
            if audio.size:
                pipe.send_bytes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
        pipe.send_bytes(b"")


class Engine:
    def __init__(self, directory, idle, reference=REFERENCE):
        self.directories = {MODEL: directory}
        self.models = {MODEL: VOICES}
        self.reference = reference
        base = directory.parent / BASE
        assets = (base / "model.safetensors", base / "speech_tokenizer/model.safetensors",
                  reference / "reference.wav", reference / "reference.txt")
        self.voices_dir = reference.parent / "voices"
        self.labels = {}
        if all(p.is_file() and p.stat().st_size for p in assets[:2]):
            self.directories[BASE] = base
            self.models[BASE] = ()
            if all(p.is_file() and p.stat().st_size for p in assets[2:]):
                self.models[BASE] = (CLONE,)
                self.labels[CLONE] = "知鲸 · 淘气小女孩"
            for folder in sorted(self.voices_dir.glob("ref_*")):
                try:
                    if (folder / "reference.wav").is_file() and (folder / "reference.txt").is_file():
                        self.labels[folder.name] = (folder / "label.txt").read_text(encoding="utf-8").strip()
                        self.models[BASE] += (folder.name,)
                except (OSError, UnicodeError):
                    continue
        self.active = None
        self.idle = idle
        self.lock = threading.Lock()
        self.proc = self.conn = None
        self.last = 0
        # Only this fixed system phrase is reusable. Never persist user replies.
        self.greetings = {}
        for voice in ("serena", "vivian", CLONE):
            path = Path(__file__).with_name(f"wake-{voice}.pcm")
            if voice == CLONE:
                path = reference / "wake.pcm"
                if CLONE not in self.labels or not path.is_file() or any(
                    p.stat().st_mtime_ns > path.stat().st_mtime_ns for p in assets
                ):
                    continue
            if path.is_file() and 4800 <= path.stat().st_size <= 480000:
                self.greetings[voice] = path.read_bytes()

    def catalog(self):
        return {"data": [dict(id=k, voices=v, voice_upload=k == BASE,
                              voice_labels={key: self.labels[key] for key in v if key in self.labels})
                         for k, v in self.models.items()]}

    def add_voice(self, body):
        if body.get("model") != BASE or BASE not in self.models:
            raise ValueError("Voice upload not supported")
        label, transcript = body["name"].strip(), body["transcript"].strip()
        if not 1 <= len(label) <= 40 or not 1 <= len(transcript) <= 500 or label in self.labels.values():
            raise ValueError("Invalid or duplicate voice")
        audio = base64.b64decode(body["audio"], validate=True)
        with wave.open(io.BytesIO(audio), "rb") as wav:
            frames = wav.getnframes()
            if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) != (1, 2, 24000) or not 24000 <= frames <= 720000:
                raise ValueError("Invalid reference format")
            pcm = wav.readframes(frames)
            if len(pcm) != frames * 2:
                raise ValueError("Truncated reference")
        self.voices_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        key = "ref_" + uuid.uuid4().hex
        folder = self.voices_dir / ("." + key)
        folder.mkdir(mode=0o700)
        try:
            with wave.open(str(folder / "reference.wav"), "wb") as out:
                out.setparams((1, 2, 24000, 0, "NONE", ""))
                out.writeframes(pcm)
            (folder / "reference.txt").write_text(transcript, encoding="utf-8")
            (folder / "label.txt").write_text(label, encoding="utf-8")
            folder.rename(self.voices_dir / key)
        except Exception:
            import shutil
            shutil.rmtree(folder, ignore_errors=True)
            raise
        self.labels[key] = label
        self.models[BASE] += (key,)
        return key

    def status(self):
        p = self.proc
        return dict(model=self.active or MODEL, active_model=self.active,
                    idle_seconds=self.idle, is_sleeping=p is None or not p.is_alive(),
                    busy=self.lock.locked(), worker_pid=p.pid if p else None)

    def unload(self):
        if self.conn:
            self.conn.close()
        if self.proc:
            self.proc.join(timeout=1)
            if self.proc.is_alive():
                self.proc.kill()
                self.proc.join()
        self.proc = self.conn = None
        self.active = None

    def reap(self):
        if self.proc and self.lock.acquire(False):
            try:
                if time.monotonic() - self.last >= self.idle or not self.proc.is_alive():
                    self.unload()
            finally:
                self.lock.release()

    def render(self, model, text, voice, write):
        # Called with lock held. Retire interrupted workers to clear decoder state.
        try:
            if self.active != model or not self.proc or not self.proc.is_alive():
                self.unload()
                ctx = mp.get_context("spawn")
                self.conn, child = ctx.Pipe()
                reference = self.reference if model == BASE else None
                self.proc = ctx.Process(target=worker, args=(child, self.directories[model], reference), daemon=True)
                self.proc.start()
                self.active = model
                child.close()
            self.conn.send((text, voice))
            while self.conn.poll(40):
                chunk = self.conn.recv_bytes(1024 * 1024)
                if not chunk:
                    self.last = time.monotonic()
                    return
                write(chunk)
            raise TimeoutError("Synthesis timeout")
        except Exception:
            self.unload()
            raise


class Server(ThreadingHTTPServer):
    def service_actions(self):
        self.engine.reap()


class Request(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Never log requests or spoken text.

    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def reply(self, data, kind="application/json", status=200):
        if isinstance(data, dict):
            data = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/health":
            self.reply(self.server.engine.status())
        elif self.path == "/v1/models":
            self.reply(self.server.engine.catalog())
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path not in ("/v1/audio/speech", "/v1/audio/voices"):
            return self.send_error(404)
        if self.headers.get("Origin") or self.headers.get("Host") not in (
            f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"
        ):
            return self.send_error(403)
        if self.headers.get_content_type() != "application/json":
            return self.send_error(415)
        engine = self.server.engine
        try:
            size = int(self.headers.get("Content-Length", 0))
            if self.path == "/v1/audio/voices":
                if not 0 < size <= 2 * 1024 * 1024:
                    return self.send_error(413)
                body = json.loads(self.rfile.read(size))
                if not engine.lock.acquire(False):
                    return self.send_error(503, "Busy")
                try:
                    return self.reply({"id": engine.add_voice(body)})
                finally:
                    engine.lock.release()
            if not 0 < size <= 8192:
                return self.send_error(413)
            body = json.loads(self.rfile.read(size))
            text = body["input"].strip()
            voice = body.get("voice", "serena").lower()
            if voice == "dafeiyu":  # Previously saved Base selections.
                voice = CLONE
            fmt = body.get("response_format", "wav")
            model = body.get("model", BASE if voice == CLONE else MODEL)
            if (not 0 < len(text) <= 160 or voice not in engine.models.get(model, ()) or
                    fmt not in ("wav", "pcm")):
                raise ValueError
        except (AttributeError, KeyError, TypeError, ValueError, wave.Error, EOFError):
            return self.send_error(400)
        if not engine.lock.acquire(False):
            return self.send_error(503, "Busy")
        streaming = False
        data = bytearray()

        def emit(chunk):
            nonlocal streaming
            if fmt == "wav":
                data.extend(chunk)
                return
            if not streaming:
                self.send_response(200)
                self.send_header("Content-Type", "audio/pcm")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.send_header("X-Sample-Rate", "24000")
                self.end_headers()
                streaming = True
            self.wfile.write(chunk)

        try:
            if text == WAKE_LINE and voice in engine.greetings:
                emit(engine.greetings[voice])
            else:
                engine.render(model, text, voice, emit)
            if not streaming:
                if not data:
                    raise ValueError("Empty audio")
                buf = io.BytesIO()
                with wave.open(buf, "wb") as out:
                    out.setparams((1, 2, 24000, 0, "NONE", ""))
                    out.writeframes(data)
                self.reply(buf.getvalue(), "audio/wav")
        except (ConnectionError, EOFError, OSError, ValueError, RuntimeError) as exc:
            print("TTS failure:", type(exc).__name__, flush=True)
            if not streaming and not isinstance(exc, ConnectionError):
                self.send_error(503, "Synthesis unavailable")
        finally:
            engine.lock.release()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", type=Path, default=Path.home() / "Models" / MODEL)
    parser.add_argument("--idle-seconds", type=int, default=180)
    args = parser.parse_args()
    if args.idle_seconds < 1 or not (args.model_dir / "model.safetensors").is_file():
        parser.error("Check model directory and idle timeout")
    with Server(("127.0.0.1", 8083), Request) as server:
        server.engine = Engine(args.model_dir, args.idle_seconds)
        server.serve_forever()
