# Project page: RL with Verifiable yet Noisy Rewards under Imperfect Verifiers

Project page for **Reinforcement Learning with Verifiable yet Noisy Rewards under Imperfect Verifiers** (ICLR 2027), by Xin-Qiang Cai, Wei Wang, Feng Liu, Tongliang Liu, Gang Niu and Masashi Sugiyama.

- Live page: https://caixq1996.github.io/noisy-RLVR-page/
- Paper (ICLR 2027): https://openreview.net/forum?id=zYUaM9Xm0l · arXiv: https://arxiv.org/abs/2510.00915
- Code: https://github.com/caixq1996/noisy-RLVR

It is a static site with no build step:

- `index.html`: the page
- `assets/css/style.css`: styles, light and dark
- `assets/js/`: vanilla ES modules
  - `main.js`: page shell (theme, math, navigation)
  - `state.js`: the noise rates shared by the hero animation and both labs
  - `stream.js`: the hero animation of rewards passing through a verifier
  - `channel-lab.js`: Lab 1, the channel explorer (closed-form expressions)
  - `bench.js`: Lab 2, a Monte Carlo of the reward channel
  - `stall.js`: the lab on false positives in all-wrong GRPO groups
  - `results.js`: the results explorer, robustness charts and controls, drawn as hand-written SVG
  - `data.js`: every number shown on the page, taken from the ICLR 2027 version on OpenReview. The synthetic-noise bars were read from the paper's vector figures; all other values are copied from its tables.
- `assets/img/`: figures from the paper, the favicon and the social preview card
- `assets/video/`: the explainer video, its captions, chapters and poster
- `tools/video/`: how the video is made. `script.json` holds the narration; `timeline.py` synthesizes it with Kokoro TTS (Apache-2.0), lays out the timeline, writes captions and mixes procedural music; `render.py` captures `video.html` frame by frame with Playwright and muxes everything with ffmpeg.

To preview locally, run `python3 -m http.server` in this folder and open http://localhost:8000. ES modules do not load from `file://`.
