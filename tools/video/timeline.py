"""Synthesize narration, lay out the timeline, write captions/chapters, and build the mixed audio track."""
import json, os, re, sys, textwrap
import numpy as np, soundfile as sf
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('VIDEO_BUILD_DIR', HERE)
sys.path.insert(0, HERE)
import tts_en, music_lib as M

GAP = 0.38       # pause between narration lines (s)
SR_OUT = 48000


def build():
    sc = json.load(open(os.path.join(HERE, 'script.json')))
    t = 0.0
    scenes, cues = [], []
    for s in sc['scenes']:
        start = t
        t += s['lead']
        lines = []
        for ln in s['lines']:
            wav = tts_en.synth(ln['say'], os.path.join(ROOT, 'tts'), voice=sc['voice'], speed=sc['speed'])
            a, sr = sf.read(wav)
            dur = len(a) / sr
            lines.append({'start': round(t - start, 3), 'end': round(t - start + dur, 3), 'cap': ln['cap'], 'wav': wav})
            cues.append({'start': t, 'end': t + dur, 'cap': ln['cap']})
            t += dur + GAP
        t += s['tail'] - GAP
        scenes.append({'id': s['id'], 'chapter': s['chapter'], 'mood': s['mood'], 'start': round(start, 3), 'end': round(t, 3),
                       'lines': [{k: v for k, v in l.items() if k != 'wav'} for l in lines], '_wavs': [(start + l['start'], l['wav']) for l in lines]})
    total = round(t, 3)
    return sc, scenes, cues, total


def vtt_time(x):
    m, s = divmod(x, 60)
    return f'{int(m):02d}:{s:06.3f}'


def split_cue(c, maxc=84):
    """Split a long caption at sentence/clause boundaries into pieces of <= ~2 lines, timed by character share."""
    text = c['cap']
    if len(text) <= maxc:
        return [c]
    parts = re.split(r'(?<=[.!?:;])\s+|(?<=,)\s+(?=\S)', text)
    pieces, cur = [], ''
    for p in parts:
        if cur and len(cur) + 1 + len(p) > maxc:
            pieces.append(cur); cur = p
        else:
            cur = (cur + ' ' + p).strip()
    if cur: pieces.append(cur)
    total = sum(len(p) for p in pieces)
    out, t0 = [], c['start']
    for p in pieces:
        d = (c['end'] - c['start']) * len(p) / total
        out.append({'start': t0, 'end': t0 + d, 'cap': p}); t0 += d
    return out


def write_meta(scenes, cues, total, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    lines = ['WEBVTT', '']
    for c in cues:
        for p in split_cue(c):
            lines += [f"{vtt_time(p['start'])} --> {vtt_time(p['end'] - 0.02)}", '\n'.join(textwrap.wrap(p['cap'], 46)), '']
    open(os.path.join(out_dir, 'noisy-RLVR_explainer.vtt'), 'w').write('\n'.join(lines))
    chapters, seen = [], set()
    for s in scenes:
        if s['chapter'] not in seen:
            chapters.append({'start': s['start'], 'title': s['chapter']}); seen.add(s['chapter'])
    json.dump(chapters, open(os.path.join(out_dir, 'chapters.json'), 'w'), indent=1)
    json.dump({'total': total, 'scenes': [{k: v for k, v in s.items() if k != '_wavs'} for s in scenes]},
              open(os.path.join(out_dir, 'timeline.json'), 'w'), indent=1)


STYLE = {'bpm': 84, 'beats': 4, 'wet': 0.3, 'moods': {
    # A minor, with band-limited hiss while the verifier misleads; the hiss leaves once the corrections arrive.
    'intro': {'prog': ['Am', 'F', 'C', 'G'], 'pad': 0.33, 'piano_arp': [0, 2, 4, 2, 3, 2, 4, 2], 'arp_vel': 0.42, 'cut': 1500},
    'problem': {'prog': ['Am', 'Dm', 'E', 'Am'], 'pad': 0.3, 'piano_arp': [0, None, 2, None, 4, None, 2, None], 'arp_vel': 0.38,
                'noise': 0.09, 'noise_center': 2500, 'bass': [1, 0, 0, 0, 1, 0, 0, 0], 'bass_vel': 0.32, 'cut': 1200},
    'theory': {'prog': ['Fmaj7', 'G', 'Em7', 'Am'], 'pad': 0.33, 'piano_arp': [0, 2, 4, 6, 4, 2, 4, 2], 'arp_vel': 0.38,
               'noise': 0.03, 'drums': {'k': [0] * 8, 'h': [0, 0, 1, 0, 0, 0, 1, 0], 'hv': 0.5}},
    'method': {'prog': ['C', 'G', 'Am', 'F'], 'pad': 0.3, 'pluck_arp': [0, 2, 4, 5, 4, 2, 4, 5], 'pluck_vel': 0.33,
               'bass': [1, 0, 0, 1, 1, 0, 0, 0], 'bass_vel': 0.36, 'drums': {'k': [1, 0, 0, 0, 1, 0, 0, 0], 'h': [0, 1, 0, 1, 0, 1, 0, 1], 'kv': 0.6, 'hv': 0.5}},
    'results': {'prog': ['F', 'G', 'C', 'Am'], 'pad': 0.33, 'pluck_arp': [0, 2, 4, 5, 6, 5, 4, 2], 'pluck_vel': 0.35,
                'piano_arp': [4, None, None, 5, None, None, 6, None], 'arp_vel': 0.32, 'bass': [1, 0, 1, 0, 1, 0, 1, 0], 'bass_vel': 0.36,
                'drums': {'k': [1, 0, 0, 0, 1, 0, 0, 0], 'h': [1, 1, 1, 1, 1, 1, 1, 1], 'c': [0, 0, 1, 0, 0, 0, 1, 0], 'hv': 0.42}},
    'outro': {'prog': ['C', 'Fmaj7', 'Am', 'G'], 'pad': 0.3, 'piano_arp': [0, 2, 4, 2, 5, 4, 2, 0], 'arp_vel': 0.38, 'gain': 0.9},
}}


def build_audio(scenes, total, out_wav):
    M.STYLES['noisyrlvr'] = STYLE
    sec = [(s['start'], s['end'], s['mood']) for s in scenes]
    music = M.render('noisyrlvr', sec, total)            # (n, 2) at 44.1 kHz
    n = int((total + 1.5) * M.SR)
    voice = np.zeros((n, 2))
    for s in scenes:
        for t0, wav in s['_wavs']:
            a, sr = sf.read(wav)
            a = signal.resample_poly(a, M.SR, sr)
            i = int(t0 * M.SR)
            seg = a[: max(0, n - i)]
            voice[i:i + len(seg)] += seg[:, None] * np.array([1.0, 1.0])
    voice /= max(1e-6, np.abs(voice).max())
    mix = M.duck_and_mix(voice * 0.95, music, music_db=-19.0, duck=0.6)
    mix = mix[: int((total + 0.2) * M.SR)]
    fade = int(1.5 * M.SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
    mix = signal.resample_poly(mix, SR_OUT, M.SR)
    sf.write(out_wav, mix.astype(np.float32), SR_OUT)


if __name__ == '__main__':
    out = os.path.join(ROOT, 'out')
    sc, scenes, cues, total = build()
    write_meta(scenes, cues, total, out)
    print('total', total, 's;', len(cues), 'lines;', ', '.join(f"{s['id']} {s['end'] - s['start']:.1f}s" for s in scenes), flush=True)
    if '--audio' in sys.argv:
        build_audio(scenes, total, os.path.join(out, 'audio.wav'))
        print('audio done', flush=True)
