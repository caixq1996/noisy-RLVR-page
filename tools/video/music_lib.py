"""Procedural background music (numpy/scipy only). Each video gets its own style; sections follow the video's scenes.
Everything here is synthesised from scratch, so there are no licensing questions."""
import numpy as np
from scipy import signal

SR = 44100
RNG = np.random.default_rng(7)
NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8,
        'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
QUAL = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11], 'sus2': [0, 2, 7],
        'sus4': [0, 5, 7], 'add9': [0, 4, 7, 14], 'm9': [0, 3, 7, 10, 14], 'dim': [0, 3, 6]}


def chord(name, octave=4):
    """'Am7' -> list of midi notes rooted at the given octave."""
    root = name[:2] if len(name) > 1 and name[1] in '#b' else name[:1]
    q = name[len(root):]
    base = 12 * (octave + 1) + NOTE[root]
    return [base + i for i in QUAL[q]], base


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def env_adsr(n, a=0.01, d=0.1, s=0.7, r=0.2, sr=SR):
    t = np.arange(n) / sr
    dur = n / sr
    e = np.where(t < a, t / max(a, 1e-4), np.where(t < a + d, 1 - (1 - s) * (t - a) / max(d, 1e-4), s))
    rel = np.clip((dur - t) / max(r, 1e-4), 0, 1)
    return e * rel


# ---------------- instruments (return mono float arrays) ----------------
def piano(m, dur, vel=0.5):
    n = int((dur + 1.2) * SR); t = np.arange(n) / SR; f = hz(m)
    out = np.zeros(n)
    for k, a in enumerate([1, .45, .25, .14, .08, .05], 1):
        fk = f * k * (1 + 0.0004 * k * k)
        if fk > SR / 2.2: break
        out += a * np.sin(2 * np.pi * fk * t + RNG.uniform(0, 6.28)) * np.exp(-t * (1.2 + 0.9 * k) * (f / 440) ** 0.3)
    att = np.clip(t / 0.004, 0, 1)
    rel = np.clip((dur + 1.2 - t) / 0.3, 0, 1)
    return vel * out * att * rel * 0.35


def pluck(m, dur, vel=0.5, bright=0.5):
    f = hz(m); N = int(SR / f); n = int((dur + 0.8) * SR)
    x = np.zeros(n); burst = RNG.uniform(-1, 1, N)
    burst = signal.lfilter([bright, 1 - bright], [1], burst)
    x[:N] = burst
    g = 0.996
    a = np.zeros(N + 2); a[0] = 1; a[N] = -g / 2; a[N + 1] = -g / 2
    y = signal.lfilter([1], a, x)
    rel = np.clip((dur + 0.8 - np.arange(n) / SR) / 0.25, 0, 1)
    return vel * y * rel * 0.5


def pad(ms, dur, vel=0.3, cutoff=1800, attack=1.2, release=1.5):
    n = int((dur + release) * SR); t = np.arange(n) / SR
    out = np.zeros(n)
    for m in ms:
        for det in (-0.07, 0.0, 0.07):
            f = hz(m + det)
            for k in range(1, 10):
                if f * k > cutoff * 2.5: break
                out += np.sin(2 * np.pi * f * k * t + RNG.uniform(0, 6.28)) / k
    b, a = signal.butter(2, min(cutoff / (SR / 2), 0.99))
    out = signal.lfilter(b, a, out)
    e = env_adsr(n, attack, 0.5, 0.85, release)
    return vel * out * e / (3 * len(ms))


def bass(m, dur, vel=0.5):
    n = int((dur + 0.2) * SR); t = np.arange(n) / SR; f = hz(m)
    y = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t) + 0.1 * np.tanh(3 * np.sin(2 * np.pi * f * t))
    return vel * y * env_adsr(n, 0.008, 0.15, 0.6, 0.12) * 0.5


def kick(vel=0.6):
    n = int(0.45 * SR); t = np.arange(n) / SR
    f = 45 + 80 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return vel * np.sin(ph) * np.exp(-t * 7) * 0.9


def hat(vel=0.25, decay=40.0):
    n = int(0.12 * SR); t = np.arange(n) / SR
    b, a = signal.butter(2, 7000 / (SR / 2), 'high')
    return vel * signal.lfilter(b, a, RNG.normal(0, 1, n)) * np.exp(-t * decay) * 0.35


def clap(vel=0.3):
    n = int(0.25 * SR); t = np.arange(n) / SR
    b, a = signal.butter(2, [900 / (SR / 2), 2500 / (SR / 2)], 'band')
    env = np.exp(-t * 18) * (1 + 0.6 * (np.sin(2 * np.pi * 90 * t) > 0))
    return vel * signal.lfilter(b, a, RNG.normal(0, 1, n)) * env * 0.5


def tick(m=96, vel=0.2):
    n = int(0.06 * SR); t = np.arange(n) / SR
    return vel * np.sin(2 * np.pi * hz(m) * t) * np.exp(-t * 90)


def noise_bed(dur, vel=0.08, center=3000, q_lfo=0.13):
    n = int(dur * SR); x = RNG.normal(0, 1, n)
    b, a = signal.butter(2, [max(200, center * 0.5) / (SR / 2), min(center * 1.6, 15000) / (SR / 2)], 'band')
    y = signal.lfilter(b, a, x)
    t = np.arange(n) / SR
    return vel * y * (0.6 + 0.4 * np.sin(2 * np.pi * q_lfo * t)) * env_adsr(n, 1.5, 0.1, 1.0, 1.5)


def riser(dur, vel=0.12):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 200 * (8 ** (t / dur))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return vel * (0.5 * np.sin(ph) + 0.5 * signal.lfilter(*signal.butter(2, 3000 / (SR / 2)), RNG.normal(0, 0.5, n))) * (t / dur) ** 2


# ---------------- mixing ----------------
class Track:
    def __init__(self, total):
        self.L = np.zeros(int((total + 4) * SR)); self.R = np.zeros_like(self.L)

    def add(self, x, at, pan=0.0, gain=1.0):
        i = int(at * SR)
        if i < 0:
            x = x[-i:]; i = 0
        if i >= len(self.L) or len(x) == 0: return
        x = x[: len(self.L) - i] * gain
        self.L[i:i + len(x)] += x * np.sqrt((1 - pan) / 2)
        self.R[i:i + len(x)] += x * np.sqrt((1 + pan) / 2)


def reverb(L, R, wet=0.25, rt=1.8):
    n = int(rt * SR); t = np.arange(n) / SR
    out = []
    for ch, seed in ((L, 1), (R, 2)):
        ir = np.random.default_rng(seed).normal(0, 1, n) * np.exp(-6.9 * t / rt)
        b, a = signal.butter(1, 5000 / (SR / 2)); ir = signal.lfilter(b, a, ir); ir /= np.sqrt((ir ** 2).sum())
        out.append((1 - wet) * ch + wet * signal.fftconvolve(ch, ir)[: len(ch)])
    return out


# ---------------- composition ----------------
def render(style, sections, total):
    """sections: list of (start, end, mood). Returns stereo (n, 2) float array, roughly peak-normalised."""
    st = STYLES[style]
    bpm = st['bpm']; beat = 60.0 / bpm; bar = beat * st['beats']
    tr = Track(total); dry = Track(total)
    nbars = int(np.ceil((total + 2) / bar))

    def mood_at(t):
        for s, e, m in sections:
            if s <= t < e: return m
        return sections[-1][2]

    counts = {}
    for b in range(nbars):
        t0 = b * bar
        if t0 > total + 1: break
        mood = mood_at(t0 + 0.01)
        M = st['moods'][mood]
        k = counts.get(mood, 0); counts[mood] = k + 1
        prog = M['prog']; cname = prog[k % len(prog)]
        notes, root = chord(cname, M.get('oct', 4))
        fade = 1.0
        if t0 > total - 3 * bar: fade = max(0.0, (total + bar - t0) / (4 * bar))
        g = M.get('gain', 1.0) * fade
        if 'pad' in M:
            tr.add(pad(notes, bar, vel=M['pad'] * g, cutoff=M.get('cut', 1800)), t0, pan=0.0)
        if 'piano_arp' in M:
            pat = M['piano_arp']; step = bar / len(pat)
            for i, idx in enumerate(pat):
                if idx is None: continue
                mm = (notes + [n + 12 for n in notes] + [n + 24 for n in notes])[idx]
                v = M.get('arp_vel', 0.5) * g * (1.0 if i % st['beats'] == 0 else 0.8) * RNG.uniform(0.85, 1.0)
                tr.add(piano(mm, step * 1.8, v), t0 + i * step + RNG.normal(0, 0.004), pan=0.25 * np.sin(i))
        if 'pluck_arp' in M:
            pat = M['pluck_arp']; step = bar / len(pat)
            for i, idx in enumerate(pat):
                if idx is None: continue
                mm = (notes + [n + 12 for n in notes] + [n + 24 for n in notes])[idx]
                tr.add(pluck(mm, step * 1.5, M.get('pluck_vel', 0.4) * g, bright=0.45), t0 + i * step, pan=-0.3 + 0.6 * (i % 2))
        if 'bass' in M:
            pat = M['bass']; step = bar / len(pat)
            for i, on in enumerate(pat):
                if on: dry.add(bass(root - 12 + (7 if on == 5 else 0), step * 0.9, M['bass_vel'] * g if 'bass_vel' in M else 0.5 * g), t0 + i * step)
        if 'drums' in M:
            d = M['drums']; step = bar / len(d['k'])
            for i in range(len(d['k'])):
                if d['k'][i]: dry.add(kick(0.55 * g * d.get('kv', 1)), t0 + i * step)
                if d.get('h') and d['h'][i]: dry.add(hat(0.22 * g * d.get('hv', 1)), t0 + i * step, pan=0.3)
                if d.get('c') and d['c'][i]: tr.add(clap(0.3 * g), t0 + i * step, pan=-0.1)
        if M.get('ticks'):
            lam = M['ticks']  # Poisson events per second: literal "events"
            tt = t0 + np.cumsum(RNG.exponential(1 / lam, int(lam * bar * 3)))
            for x in tt[tt < t0 + bar]:
                tr.add(tick(RNG.choice([91, 93, 96, 98, 100]), 0.12 * g), x, pan=RNG.uniform(-0.7, 0.7))
        if M.get('noise'):
            tr.add(noise_bed(bar + 0.5, M['noise'] * g, center=M.get('noise_center', 3000)), t0, pan=RNG.uniform(-0.3, 0.3))
        if M.get('drone'):
            tr.add(pad([root - 12, root - 5], bar, vel=M['drone'] * g, cutoff=600, attack=0.4, release=1.0), t0)
        if M.get('riser') and k % 2 == 1:
            tr.add(riser(bar, 0.1 * g), t0)
    L, R = reverb(tr.L, tr.R, wet=st.get('wet', 0.28))
    L = L + dry.L; R = R + dry.R
    y = np.stack([L, R], 1)[: int((total + 1.5) * SR)]
    y /= max(1e-6, np.abs(y).max())
    return y * 0.9


A = [0, 1, 2, 3, 4, 3, 2, 1]
STYLES = {
    # Noise vs clarity: A minor that resolves to C major; hiss fades out once the method appears.
    'misspath': {'bpm': 84, 'beats': 4, 'wet': 0.3, 'moods': {
        'intro': {'prog': ['Am', 'F', 'C', 'G'], 'pad': 0.35, 'piano_arp': [0, 2, 4, 2, 3, 2, 4, 2], 'arp_vel': 0.45, 'cut': 1500},
        'problem': {'prog': ['Am', 'Dm', 'E', 'Am'], 'pad': 0.3, 'piano_arp': [0, None, 2, None, 4, None, 2, None], 'arp_vel': 0.4,
                    'noise': 0.10, 'noise_center': 2500, 'bass': [1, 0, 0, 0, 1, 0, 0, 0], 'bass_vel': 0.35, 'cut': 1200},
        'theory': {'prog': ['Fmaj7', 'G', 'Em7', 'Am'], 'pad': 0.35, 'piano_arp': [0, 2, 4, 6, 4, 2, 4, 2], 'arp_vel': 0.4,
                   'noise': 0.03, 'drums': {'k': [0] * 8, 'h': [0, 0, 1, 0, 0, 0, 1, 0], 'hv': 0.6}},
        'method': {'prog': ['C', 'G', 'Am', 'F'], 'pad': 0.3, 'pluck_arp': [0, 2, 4, 5, 4, 2, 4, 5], 'pluck_vel': 0.35,
                   'bass': [1, 0, 0, 1, 1, 0, 0, 0], 'bass_vel': 0.4, 'drums': {'k': [1, 0, 0, 0, 1, 0, 0, 0], 'h': [0, 1, 0, 1, 0, 1, 0, 1], 'kv': 0.7, 'hv': 0.6}},
        'results': {'prog': ['F', 'G', 'C', 'Am'], 'pad': 0.35, 'pluck_arp': [0, 2, 4, 5, 6, 5, 4, 2], 'pluck_vel': 0.38,
                    'piano_arp': [4, None, None, 5, None, None, 6, None], 'arp_vel': 0.35, 'bass': [1, 0, 1, 0, 1, 0, 1, 0], 'bass_vel': 0.4,
                    'drums': {'k': [1, 0, 0, 0, 1, 0, 0, 0], 'h': [1, 1, 1, 1, 1, 1, 1, 1], 'c': [0, 0, 1, 0, 0, 0, 1, 0], 'hv': 0.5}},
        'outro': {'prog': ['C', 'Fmaj7', 'Am', 'G'], 'pad': 0.3, 'piano_arp': [0, 2, 4, 2, 5, 4, 2, 0], 'arp_vel': 0.4, 'gain': 0.9},
    }},
    # Events and scores: Poisson ticks are literal events; the arpeggio "collapses" onto one note in the median scene.
    'eventflow': {'bpm': 100, 'beats': 4, 'wet': 0.22, 'moods': {
        'intro': {'prog': ['Dm7', 'G7', 'Dm7', 'G7'], 'pad': 0.25, 'pluck_arp': [0, 2, 4, 2, 3, 2, 4, 3], 'pluck_vel': 0.35, 'ticks': 2.0},
        'protocol': {'prog': ['Dm7', 'G7', 'Bbmaj7', 'A7'], 'pad': 0.25, 'pluck_arp': [0, 2, 4, 2, 3, 2, 4, 3], 'pluck_vel': 0.35,
                     'ticks': 2.5, 'bass': [1, 0, 0, 1, 0, 0, 1, 0], 'bass_vel': 0.4},
        'insight': {'prog': ['Dm', 'Bb', 'F', 'C'], 'pad': 0.3, 'pluck_arp': [0, 1, 2, 3, 4, 3, 2, 1], 'pluck_vel': 0.35, 'ticks': 1.5,
                    'drums': {'k': [1, 0, 0, 0, 1, 0, 0, 0], 'h': [0, 0, 1, 0, 0, 0, 1, 0], 'kv': 0.6, 'hv': 0.6}},
        'collapse': {'prog': ['Dm', 'Dm', 'Bb', 'A'], 'pad': 0.28, 'pluck_arp': [2, 2, 2, 2, 2, 2, 2, 2], 'pluck_vel': 0.3, 'drone': 0.25, 'riser': True},
        'proper': {'prog': ['Bbmaj7', 'F', 'C', 'Dm'], 'pad': 0.35, 'piano_arp': [0, 2, 4, 6, 4, 2, 4, 2], 'arp_vel': 0.38, 'ticks': 1.2},
        'drive': {'prog': ['Gm', 'Dm', 'A', 'Dm'], 'pad': 0.25, 'pluck_arp': [0, 2, 4, 2, 0, 2, 4, 5], 'pluck_vel': 0.38, 'ticks': 3.0,
                  'bass': [1, 0, 1, 1, 0, 1, 1, 0], 'bass_vel': 0.42, 'drums': {'k': [1, 0, 0, 1, 1, 0, 0, 0], 'h': [1] * 8, 'c': [0, 0, 1, 0, 0, 0, 1, 0], 'hv': 0.5}},
        'recipe': {'prog': ['F', 'C', 'Dm', 'Bb'], 'pad': 0.3, 'pluck_arp': [0, 2, 4, 5, 4, 2, 4, 5], 'pluck_vel': 0.35, 'ticks': 1.0,
                   'piano_arp': [4, None, 5, None, 6, None, 5, None], 'arp_vel': 0.3, 'bass': [1, 0, 0, 0, 1, 0, 0, 0], 'bass_vel': 0.35,
                   'drums': {'k': [1, 0, 0, 0, 1, 0, 0, 0], 'h': [0, 1, 0, 1, 0, 1, 0, 1], 'hv': 0.5}},
    }},
    # Flow and momentum: triplet arpeggios (12 per bar), sparse "creeping" diagnosis, a riser at the stability limit.
    'flaps': {'bpm': 72, 'beats': 4, 'wet': 0.32, 'moods': {
        'intro': {'prog': ['Eb', 'Bb', 'Cm', 'Ab'], 'pad': 0.3, 'piano_arp': [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1], 'arp_vel': 0.35},
        'cost': {'prog': ['Eb', 'Bb', 'Cm', 'Ab'], 'pad': 0.3, 'piano_arp': [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1], 'arp_vel': 0.33,
                 'ticks': 3.0, 'bass': [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], 'bass_vel': 0.35},
        'creep': {'prog': ['Cm', 'Ab', 'Cm', 'Ab'], 'pad': 0.35, 'piano_arp': [0, None, None, None, None, None, 2, None, None, None, None, None],
                  'arp_vel': 0.35, 'cut': 900},
        'limit': {'prog': ['Fm', 'G7', 'Fm', 'G7'], 'pad': 0.3, 'piano_arp': [0, 2, 0, 2, 0, 2, 1, 3, 1, 3, 1, 3], 'arp_vel': 0.33, 'riser': True,
                  'bass': [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], 'bass_vel': 0.4},
        'momentum': {'prog': ['Eb', 'Bb', 'Cm', 'Ab'], 'pad': 0.3, 'pluck_arp': [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 5], 'pluck_vel': 0.35,
                     'bass': [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], 'bass_vel': 0.42,
                     'drums': {'k': [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], 'h': [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 'hv': 0.5}},
        'results': {'prog': ['Ab', 'Bb', 'Eb', 'Cm'], 'pad': 0.35, 'pluck_arp': [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 5], 'pluck_vel': 0.35,
                    'piano_arp': [4, None, None, None, None, None, 5, None, None, None, None, None], 'arp_vel': 0.35,
                    'bass': [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0], 'bass_vel': 0.42,
                    'drums': {'k': [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], 'h': [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1], 'c': [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0], 'hv': 0.45}},
        'scope': {'prog': ['Cm', 'Ab', 'Eb', 'Bb'], 'pad': 0.3, 'piano_arp': [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1], 'arp_vel': 0.3, 'cut': 1200},
        'outro': {'prog': ['Eb', 'Ab', 'Eb', 'Bb'], 'pad': 0.3, 'piano_arp': [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 2, 1], 'arp_vel': 0.33, 'gain': 0.9},
    }},
}


def duck_and_mix(voice, music, music_db=-17.0, duck=0.55):
    """voice, music: (n,2) arrays at SR. Music sits ~music_db below a full-scale voice and dips under speech."""
    n = max(len(voice), len(music))
    v = np.zeros((n, 2)); v[: len(voice)] = voice
    m = np.zeros((n, 2)); m[: len(music)] = music
    mono = np.abs(v).mean(1)
    # envelope follower: fast attack, slow release
    env = signal.lfilter([0.02], [1, -0.98], mono)
    b, a = signal.butter(1, 3 / (SR / 2)); env = signal.filtfilt(b, a, env)
    env = np.clip(env / max(1e-6, np.percentile(env, 98)), 0, 1)
    gain = 10 ** (music_db / 20) * (1 - duck * env)
    out = v + m * gain[:, None]
    out = np.tanh(out * 1.1) / np.tanh(1.1)
    return out / max(1e-6, np.abs(out).max()) * 0.95
