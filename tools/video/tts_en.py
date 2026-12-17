"""English narration with Kokoro-82M (Apache-2.0), CPU only. Caches one wav per (voice, speed, text)."""
import hashlib, os, sys
import numpy as np, soundfile as sf

SR = 24000
_PIPE = {}


def _pipeline():
    if 'a' not in _PIPE:
        from kokoro import KPipeline
        _PIPE['a'] = KPipeline(lang_code='a', repo_id='hexgrad/Kokoro-82M')
    return _PIPE['a']


def synth(text, out_dir, voice='af_heart', speed=1.0):
    key = hashlib.sha1(f'en|{voice}|{speed}|{text}'.encode()).hexdigest()[:16]
    path = os.path.join(out_dir, f'{key}.wav')
    if os.path.exists(path):
        return path
    os.makedirs(out_dir, exist_ok=True)
    chunks = []
    for res in _pipeline()(text, voice=voice, speed=speed, split_pattern=r'\n+'):
        a = res.audio if hasattr(res, 'audio') else res[2]
        if a is None:
            continue
        chunks.append(np.asarray(a, dtype=np.float32))
    audio = np.concatenate(chunks) if chunks else np.zeros(int(0.3 * SR), np.float32)
    thr = 0.01 * max(1e-6, np.abs(audio).max())
    idx = np.where(np.abs(audio) > thr)[0]
    if len(idx):
        audio = audio[max(0, idx[0] - int(0.05 * SR)): min(len(audio), idx[-1] + int(0.08 * SR))]
    sf.write(path + '.tmp.wav', audio, SR)
    os.replace(path + '.tmp.wav', path)
    return path


if __name__ == '__main__':
    out = sys.argv[1]
    for v in sys.argv[2:]:
        p = synth("Verifiers make mistakes in two directions. We model them as a noisy channel, with a false-positive rate rho zero and a false-negative rate rho one, and correct the policy gradient with P G B C or P G F C.", out, voice=v)
        a, sr = sf.read(p)
        print(v, p, round(len(a) / sr, 2), 's', flush=True)
