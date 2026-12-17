"""Render the explainer: frames from video.html (Playwright), audio from timeline.py, then mux with captions."""
import asyncio, json, os, subprocess, sys
import imageio_ffmpeg
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('VIDEO_BUILD_DIR', HERE)
OUT = os.path.join(ROOT, 'out')
FF = imageio_ffmpeg.get_ffmpeg_exe()
FPS = 30


async def worker(idx, t0, t1, tl, html):
    path = os.path.join(OUT, f'chunk{idx:02d}.mp4')
    enc = subprocess.Popen([FF, '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                            '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
                            '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-colorspace', 'bt709', '-color_primaries', 'bt709',
                            '-color_trc', 'bt709', '-color_range', 'tv', '-r', str(FPS), path], stdin=subprocess.PIPE)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
        await pg.add_init_script(f'window.__TL = {json.dumps(tl)};')
        await pg.goto('file://' + html, wait_until='networkidle')
        await pg.evaluate('window.init()')
        f0, f1 = round(t0 * FPS), round(t1 * FPS)
        for f in range(f0, f1):
            await pg.evaluate(f'renderAt({f / FPS})')
            enc.stdin.write(await pg.screenshot(type='jpeg', quality=93))
            if (f - f0) % 300 == 0: print(f'w{idx} {f - f0}/{f1 - f0}', flush=True)
        await b.close()
    enc.stdin.close(); enc.wait()
    return path


async def frames(tl, html, workers, only=None):
    total = tl['total']
    cuts = [round(total * i / workers * FPS) / FPS for i in range(workers + 1)]
    jobs = [worker(i, cuts[i], cuts[i + 1], tl, html) for i in range(workers)]
    return await asyncio.gather(*jobs)


async def stills(tl, html, times, prefix):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
        await pg.add_init_script(f'window.__TL = {json.dumps(tl)};')
        await pg.goto('file://' + html, wait_until='networkidle')
        await pg.evaluate('window.init()')
        for t in times:
            await pg.evaluate(f'renderAt({t})')
            await pg.screenshot(path=f'{prefix}_{t:06.1f}.jpg', type='jpeg', quality=90)
        await b.close()


if __name__ == '__main__':
    tl = json.load(open(os.path.join(OUT, 'timeline.json')))
    html = os.path.join(HERE, 'video.html')
    if sys.argv[1] == 'stills':
        os.makedirs(os.path.join(OUT, 'stills'), exist_ok=True)
        asyncio.run(stills(tl, html, [float(x) for x in sys.argv[2:]], os.path.join(OUT, 'stills', 's')))
    elif sys.argv[1] == 'full':
        chunks = asyncio.run(frames(tl, html, int(sys.argv[2]) if len(sys.argv) > 2 else 4))
        lst = os.path.join(OUT, 'chunks.txt')
        open(lst, 'w').write(''.join(f"file '{c}'\n" for c in chunks))
        silent = os.path.join(OUT, 'video_silent.mp4')
        subprocess.run([FF, '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', silent], check=True)
        final = os.path.join(OUT, 'noisy-RLVR_explainer.mp4')
        subprocess.run([FF, '-y', '-loglevel', 'error', '-i', silent, '-i', os.path.join(OUT, 'audio.wav'), '-i', os.path.join(OUT, 'noisy-RLVR_explainer.vtt'),
                        '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-c:s', 'mov_text',
                        '-metadata:s:a:0', 'language=eng', '-metadata:s:s:0', 'language=eng', '-t', f"{tl['total']:.3f}", '-movflags', '+faststart', final], check=True)
        subprocess.run([FF, '-y', '-loglevel', 'error', '-ss', '4.0', '-i', final, '-frames:v', '1', '-q:v', '3', os.path.join(OUT, 'poster.jpg')], check=True)
        print('FINAL', final, flush=True)
