// Hero: binary rewards of sampled answers flow through a verifier gate and some get flipped.
import { state, subscribe, fmt } from "./state.js";

const LANES = 3;
const R = 10;

export function initStream() {
  const canvas = document.getElementById("stream");
  const ctr = document.getElementById("stream-ctr");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, dpr = 1, gateX = 0, speed = 70;
  let tokens = [], tally = { n: 0, fn: 0, fp: 0, obs1: 0, true1: 0 };
  let visible = true, last = 0, raf = 0;
  const gaps = Array.from({ length: LANES }, () => 30 + Math.random() * 40);
  let pal = {};

  const readPalette = () => {
    const cs = getComputedStyle(document.documentElement);
    const g = (k) => cs.getPropertyValue(k).trim();
    pal = { ink: g("--ink"), ink3: g("--ink-3"), paper: g("--surface"), rule: g("--rule"), axis: g("--axis"), s2: g("--surface-2"), flip: g("--flip"), accent: g("--accent") };
  };

  const laneY = (i) => H * (0.30 + 0.22 * i);

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(280, r.width); H = r.height || 210;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gateX = W * 0.5;
    speed = Math.max(48, W / 13);
  }

  function makeToken(x, lane) {
    const truth = Math.random() < state.p ? 1 : 0;
    return { x, lane, truth, obs: null, flipped: false, age: 0 };
  }

  function seed() {
    tokens = [];
    for (let l = 0; l < LANES; l++) {
      let x = -R - Math.random() * 40;
      while (x < W + 40) { tokens.push(pass(makeToken(x, l))); x += 30 + Math.random() * 34; }
    }
  }

  // apply the channel when a token crosses the gate
  function pass(t) {
    if (t.obs === null && t.x >= gateX) {
      const flip = t.truth === 1 ? Math.random() < state.rho1 : Math.random() < state.rho0;
      t.obs = flip ? 1 - t.truth : t.truth;
      t.flipped = flip;
      t.age = 0;
      tally.n++; tally.true1 += t.truth; tally.obs1 += t.obs;
      if (flip && t.truth === 1) tally.fn++;
      if (flip && t.truth === 0) tally.fp++;
    }
    return t;
  }

  function step(dt) {
    const lastX = new Array(LANES).fill(Infinity);
    for (const t of tokens) {
      t.x += speed * dt; t.age += dt;
      pass(t);
      lastX[t.lane] = Math.min(lastX[t.lane], t.x);
    }
    tokens = tokens.filter((t) => t.x < W + 30);
    for (let l = 0; l < LANES; l++) {
      if (lastX[l] > -R - 4 + gaps[l]) { tokens.push(makeToken(-R - 4, l)); gaps[l] = 30 + Math.random() * 40; }
    }
  }

  function drawToken(t) {
    const y = laneY(t.lane);
    const shown = t.obs === null ? t.truth : t.obs;
    ctx.lineWidth = 1.8;
    if (t.flipped) {
      // ring + fill in the flip colour; fading label
      ctx.beginPath(); ctx.arc(t.x, y, R + 4, 0, Math.PI * 2); ctx.strokeStyle = pal.flip; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(t.x, y, R, 0, Math.PI * 2);
      if (shown === 1) { ctx.fillStyle = pal.flip; ctx.fill(); }
      else { ctx.fillStyle = pal.paper; ctx.fill(); ctx.strokeStyle = pal.flip; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.fillStyle = shown === 1 ? pal.paper : pal.flip;
    } else {
      ctx.beginPath(); ctx.arc(t.x, y, R, 0, Math.PI * 2);
      if (shown === 1) { ctx.fillStyle = pal.ink; ctx.fill(); ctx.fillStyle = pal.paper; }
      else { ctx.fillStyle = pal.paper; ctx.fill(); ctx.strokeStyle = pal.ink; ctx.stroke(); ctx.fillStyle = pal.ink; }
    }
    ctx.font = "600 11px 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(shown), t.x, y + 0.5);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // lanes
    ctx.strokeStyle = pal.rule; ctx.lineWidth = 1;
    for (let l = 0; l < LANES; l++) { ctx.beginPath(); ctx.moveTo(0, laneY(l)); ctx.lineTo(W, laneY(l)); ctx.stroke(); }
    // region labels
    ctx.font = "500 11px 'IBM Plex Mono', monospace"; ctx.fillStyle = pal.ink3; ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left"; ctx.fillText("TRUTH  R*", 14, 22);
    ctx.textAlign = "right"; ctx.fillText("R", W - 14, 22);
    const rw = ctx.measureText("R").width;
    ctx.fillText(W >= 560 ? "VERIFIER SAYS  " : "SAYS  ", W - 14 - rw, 22);
    ctx.beginPath(); ctx.strokeStyle = pal.ink3; ctx.lineWidth = 1.2;
    const tx0 = W - 14 - rw, ty = 10.5;
    ctx.moveTo(tx0, ty + 1.5); ctx.quadraticCurveTo(tx0 + rw * 0.25, ty - 1.5, tx0 + rw * 0.5, ty + 0.5); ctx.quadraticCurveTo(tx0 + rw * 0.75, ty + 2.5, tx0 + rw, ty - 0.5); ctx.stroke();
    for (const t of tokens) drawToken(t);
    // gate
    const gw = 46, top = 34, bot = H - 14;
    ctx.fillStyle = pal.s2; ctx.strokeStyle = pal.axis; ctx.lineWidth = 1;
    roundRect(gateX - gw / 2, top, gw, bot - top, 6); ctx.fill(); ctx.stroke();
    // teeth
    ctx.strokeStyle = pal.axis;
    for (let y = top + 10; y < bot - 6; y += 9) { ctx.beginPath(); ctx.moveTo(gateX - gw / 2 + 8, y); ctx.lineTo(gateX + gw / 2 - 8, y); ctx.stroke(); }
    ctx.save(); ctx.translate(gateX, (top + bot) / 2); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = pal.s2; ctx.fillRect(-46, -9, 92, 18);
    ctx.fillStyle = pal.ink; ctx.font = "600 11px 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("VERIFIER", 0, 1); ctx.restore();
    ctx.fillStyle = pal.ink3; ctx.font = "500 11px 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    if (W >= 560) ctx.fillText(`\u03c1\u2080=${fmt(state.rho0)}  \u03c1\u2081=${fmt(state.rho1)}`, gateX, 22);
    // flip labels on top of everything, fading out
    ctx.font = "600 10px 'IBM Plex Mono', monospace"; ctx.fillStyle = pal.flip; ctx.textAlign = "center";
    for (const t of tokens) {
      if (!t.flipped || t.age >= 1.6) continue;
      ctx.globalAlpha = Math.max(0, 1 - t.age / 1.6);
      ctx.fillText(t.truth === 1 ? "FN" : "FP", Math.max(t.x, gateX + 32), laneY(t.lane) - R - 7);
    }
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function updateCounter() {
    if (!ctr) return;
    const n = tally.n || 1;
    ctr.innerHTML = `checked <b>${tally.n}</b> · <span class="fl">FN <b class="fl">${tally.fn}</b> · FP <b class="fl">${tally.fp}</b></span> · accept rate <b>${(tally.obs1 / n).toFixed(2)}</b> vs truly correct <b>${(tally.true1 / n).toFixed(2)}</b>`;
  }

  function frame(ts) {
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    step(dt); draw();
    if (Math.floor(ts / 250) !== Math.floor((ts - dt * 1000) / 250)) updateCounter();
    raf = visible && !document.hidden ? requestAnimationFrame(frame) : 0;
  }
  const start = () => { if (!raf && !reduce) { last = 0; raf = requestAnimationFrame(frame); } };

  readPalette(); resize(); seed(); draw(); updateCounter();
  window.addEventListener("resize", () => { resize(); seed(); draw(); });
  document.addEventListener("themechange", () => { readPalette(); draw(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && visible) start(); });
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) start(); }, { threshold: 0.05 }).observe(canvas);
  let prev = null;
  subscribe((s) => {
    const key = `${s.rho0}|${s.rho1}|${s.p}`;
    if (prev !== null && key !== prev) { tally = { n: 0, fn: 0, fp: 0, obs1: 0, true1: 0 }; if (reduce) { seed(); } draw(); updateCounter(); }
    prev = key;
  });
  // fonts may arrive after the first paint
  if (document.fonts) document.fonts.ready.then(draw);
  start();
}
