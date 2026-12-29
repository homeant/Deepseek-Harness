"""Optional offline alignment of synthesized speech, over private stdio."""
import base64
import json
import sys
from pathlib import Path

import numpy as np
from mlx_audio.stt import load


def main():
    directory = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / 'Models/Qwen3-ForcedAligner-0.6B-8bit'
    model = load(str(directory.resolve(strict=True)))
    if sys.argv[2:] == ['--check']:
        result = model.generate(audio=np.zeros(16000, dtype='float32'), text='知鲸', language='Chinese')
        if len(result.items) != 2:
            raise RuntimeError('Alignment check failed')
        print('ready')
        return
    print('ready', flush=True)
    for line in sys.stdin:
        try:
            job = json.loads(line)
            pcm = np.frombuffer(base64.b64decode(job['pcm']), dtype='<i2')
            samples = np.interp(np.arange(0, pcm.size, job['rate'] / 16000),
                                np.arange(pcm.size), pcm).astype('float32') / 32768
            result = model.generate(audio=samples, text=job['text'], language='Chinese')
            times = [[item.start_time, item.end_time] for item in result.items]
            del pcm, samples, result, job
        except Exception:
            times = []
        line = None
        print(json.dumps(times), flush=True)


if __name__ == '__main__':
    main()
