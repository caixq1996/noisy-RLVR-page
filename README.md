# Project page: RL with Verifiable yet Noisy Rewards under Imperfect Verifiers

Project page for **Reinforcement Learning with Verifiable yet Noisy Rewards under Imperfect Verifiers** (ICLR 2027), by Xin-Qiang Cai, Wei Wang, Feng Liu, Tongliang Liu, Gang Niu and Masashi Sugiyama.

- Live page: https://caixq1996.github.io/noisy-RLVR-page/
- Paper: https://arxiv.org/abs/2510.00915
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
  - `results.js`: the results explorer and robustness charts, drawn as hand-written SVG
  - `data.js`: every number shown on the page, taken from arXiv 2510.00915v4. The synthetic-noise bars were read from the paper's vector figures; all other values are copied from its tables.
- `assets/img/`: figures from the paper, the favicon and the social preview card

To preview locally, run `python3 -m http.server` in this folder and open http://localhost:8000. ES modules do not load from `file://`.
