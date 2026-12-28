"""Local voice storage regression tests. No MLX model or network needed."""
import base64
import io
from pathlib import Path
import sys
import tempfile
import unittest
import wave

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tts"))
from server import BASE, CLONE, MODEL, Engine


class Voices(unittest.TestCase):
    def test_upload_and_restart(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / BASE / "speech_tokenizer").mkdir(parents=True)
            for name in ("model.safetensors", "speech_tokenizer/model.safetensors"):
                (root / BASE / name).write_bytes(b"x")
            audio = io.BytesIO()
            with wave.open(audio, "wb") as stream:
                stream.setparams((1, 2, 24000, 0, "NONE", ""))
                stream.writeframes(bytes(48000))
            body = dict(model=BASE, audio=base64.b64encode(audio.getvalue()).decode(),
                        name="测试", transcript="一段台词")
            engine = Engine(root / MODEL, 180, root / CLONE)
            capabilities = {row["id"]: row["voice_upload"] for row in engine.catalog()["data"]}
            self.assertEqual(capabilities, {MODEL: False, BASE: True})
            self.assertEqual(engine.models[BASE], ())
            key = engine.add_voice(body)
            for patch in ({"model": MODEL}, {"audio": "AAAA", "name": "bad"}, {}):
                with self.assertRaises((ValueError, EOFError, wave.Error)):
                    engine.add_voice({**body, **patch})
            restarted = Engine(root / MODEL, 180, root / CLONE)
            self.assertEqual(restarted.labels, {key: "测试"})
            self.assertEqual(restarted.models[BASE], (key,))
            self.assertTrue(restarted.status()["is_sleeping"])


if __name__ == "__main__":
    unittest.main()
