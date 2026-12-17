// Lab 2: sample the reward channel and compare what Noise / PGBC / PGFC feed the gradient.
import { state, subscribe, fmt, tx, ICON_OK, ICON_NO } from "./state.js";
import { el, linear, svgRoot, onResize, ticks } from "./svg.js";
import { hover, showTip, moveTip, hideTip, rowHTML } from "./tooltip.js";

const MAX_N = 6000;

export function initBench() {
  const root = document.getElementById("bench-lab");
  if (!root) return;
  const link = document.getElementById("bench-link");
  const h0 = document.getElementById("bench-h0"), h1 = document.getElementById("bench-h1");
  const h0o = document.getElementById("bench-h0-out"), h1o = document.getElementById("bench-h1-out");
  const runBtn = document.getElementById("bench-run");
  const coefBox = document.getElementById("bench-coef");
  const runBox = document.getElementById("bench-run-chart");
  const nOut = document.getElementById("bench-n");
  const checks = document.getElementById("bench-checks");

  let est = { rho0: state.rho0, rho1: state.rho1 };
  let mc, running = false, raf = 0, wCoef = 0, wRun = 0;

  const reset = () => {
    mc = { n: 0, sum: { 1: [0, 0, 0], 0: [0, 0, 0] }, cnt: { 1: 0, 0: 0 }, sR: 0, sB: 0, trace: [] };
  };
  reset();

  // one sample: returns coefficients for (noise, pgbc, pgfc)
  const coefs = (obs) => {
    const ch = 1 - est.rho0 - est.rho1;
    const bc = ch > 0.005 ? (obs - est.rho0) / ch : NaN;
    const fc = obs - (1 - est.rho1);
    return [obs, bc, fc];
  };

  function sample(k) {
    for (let i = 0; i < k && mc.n < MAX_N; i++) {
      const truth = Math.random() < state.p ? 1 : 0;
      const flip = truth ? Math.random() < state.rho1 : Math.random() < state.rho0;
      const obs = flip ? 1 - truth : truth;
      const c = coefs(obs);
      mc.cnt[truth]++;
      for (let j = 0; j < 3; j++) mc.sum[truth][j] += c[j];
      mc.n++; mc.sR += c[0]; mc.sB += c[1];
      const every = mc.n < 400 ? 1 : mc.n < 2000 ? 4 : 10;
      if (mc.n % every === 0) mc.trace.push([mc.n, mc.sR / mc.n, mc.sB / mc.n]);
    }
  }

  const syncEst = () => {
    if (link.checked) est = { rho0: state.rho0, rho1: state.rho1 };
    h0.value = est.rho0; h1.value = est.rho1; h0.disabled = h1.disabled = link.checked;
    h0o.textContent = fmt(est.rho0); h1o.textContent = fmt(est.rho1);
  };

  function render() {
    nOut.textContent = `${mc.n.toLocaleString()} samples drawn${mc.n >= MAX_N ? " (max)" : ""}`;
    if (wCoef) renderCoef(coefBox, wCoef, est, mc);
    if (wRun) renderRun(runBox, wRun, est, mc);
    renderChecks(checks, est);
  }

  function loop() {
    sample(24);
    render();
    if (mc.n >= MAX_N) stop();
    else raf = requestAnimationFrame(loop);
  }
  const stop = () => { running = false; cancelAnimationFrame(raf); runBtn.setAttribute("aria-pressed", "false"); runBtn.textContent = "Stream samples"; };
  const start = () => { if (mc.n >= MAX_N) reset(); running = true; runBtn.setAttribute("aria-pressed", "true"); runBtn.textContent = "Pause"; loop(); };

  runBtn.addEventListener("click", () => (running ? stop() : start()));
  document.getElementById("bench-step").addEventListener("click", () => { sample(256); render(); });
  document.getElementById("bench-reset").addEventListener("click", () => { stop(); reset(); render(); });
  link.addEventListener("change", () => { syncEst(); reset(); render(); });
  [h0, h1].forEach((inp, i) => inp.addEventListener("input", () => { est[i ? "rho1" : "rho0"] = parseFloat(inp.value); syncEst(); reset(); render(); }));

  onResize(coefBox, (w) => { wCoef = w; render(); });
  onResize(runBox, (w) => { wRun = w; render(); });
  subscribe(() => { syncEst(); reset(); render(); });
  // start with a few hundred samples so the charts are not empty
  sample(300); render();
}

// exact conditional moments of a coefficient taking value f1 when R~=1 and f0 when R~=0
function moments(f1, f0, q) { const m = q * f1 + (1 - q) * f0; return [m, Math.sqrt(q * (1 - q)) * Math.abs(f1 - f0)]; }

function methodsFor(est) {
  const ch = 1 - est.rho0 - est.rho1;
  const s = state, c = 1 - s.rho0 - s.rho1;
  const q = { 1: 1 - s.rho1, 0: s.rho0 };
  const rows = [
    { key: 0, name: `noisy reward ${tx("\\tilde R")}`, short: "Noise", col: "--s-noise", f1: 1, f0: 0, target: { 1: 1, 0: 0 } },
    { key: 1, name: `PGBC reward ${tx("\\widehat R")}`, short: "PGBC", col: "--s-pgbc", f1: ch > 0.005 ? (1 - est.rho0) / ch : NaN, f0: ch > 0.005 ? -est.rho0 / ch : NaN, target: { 1: 1, 0: 0 } },
    { key: 2, name: `PGFC weight ${tx("w")}`, short: "PGFC", col: "--s-pgfc", f1: est.rho1, f0: est.rho1 - 1, target: { 1: 0, 0: -c } },
  ];
  for (const r of rows) {
    r.m = {}; r.sd = {};
    for (const t of [1, 0]) { const [m, sd] = moments(r.f1, r.f0, q[t]); r.m[t] = m; r.sd[t] = sd; }
    r.gap = r.m[1] - r.m[0];
  }
  return rows;
}

function renderCoef(box, width, est, mc) {
  const rows = methodsFor(est);
  let lo = -1.2, hi = 1.2;
  for (const r of rows) for (const t of [1, 0]) if (isFinite(r.m[t])) { lo = Math.min(lo, r.m[t] - r.sd[t]); hi = Math.max(hi, r.m[t] + r.sd[t]); }
  lo = Math.max(-4, Math.floor(lo * 2) / 2); hi = Math.min(6, Math.ceil(hi * 2) / 2);
  const labelW = 92, rowH = 22, groupGap = 18, top = 18;
  const H = top + rows.length * (2 * rowH + groupGap) + 8;
  const svg = svgRoot(box, width, H, "Conditional coefficient means and spreads for the three methods");
  const x = linear(lo, hi, labelW + 8, width - 64);
  for (const t of ticks(lo, hi, width < 480 ? 3 : 6)) {
    el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 8, style: { stroke: t === 0 ? "var(--axis)" : "var(--grid)" } }, svg);
    el("text", { x: x(t), y: 10, "text-anchor": "middle", class: "num", text: fmt(t, Number.isInteger(t) ? 0 : 1) }, svg);
  }
  rows.forEach((r, gi) => {
    const gy = top + gi * (2 * rowH + groupGap);
    el("text", { x: 0, y: gy + 12, class: "lbl-strong", text: r.short }, svg);
    el("text", { x: 0, y: gy + 27, class: "num", text: isFinite(r.gap) ? `gap ${fmt(r.gap)}` : "est. c \u2264 0" }, svg);
    [1, 0].forEach((t, k) => {
      const yy = gy + k * rowH + 4;
      el("text", { x: labelW - 4, y: yy + 11, "text-anchor": "end", class: "num", text: t ? "correct" : "wrong" }, svg);
      if (!isFinite(r.m[t])) return;
      const m = r.m[t], sd = r.sd[t];
      const clip = (v) => Math.max(lo, Math.min(hi, v));
      el("rect", { x: Math.min(x(0), x(clip(m))), y: yy + 3, width: Math.max(2, Math.abs(x(clip(m)) - x(0))), height: 11, rx: 2, style: { fill: `var(${r.col})`, opacity: t ? 1 : 0.55 } }, svg);
      el("line", { x1: x(clip(m - sd)), x2: x(clip(m + sd)), y1: yy + 8.5, y2: yy + 8.5, style: { stroke: "var(--ink)", strokeWidth: 1.2 } }, svg);
      for (const e of [m - sd, m + sd]) el("line", { x1: x(clip(e)), x2: x(clip(e)), y1: yy + 4, y2: yy + 13, style: { stroke: "var(--ink)", strokeWidth: 1.2 } }, svg);
      const tg = r.target[t];
      if (tg >= lo && tg <= hi) el("path", { d: `M${x(tg)},${yy - 1} l-4,-5 h8 z`, style: { fill: "var(--ink)" } }, svg);
      const cnt = mc.cnt[t];
      if (cnt > 0) {
        const mcm = mc.sum[t][r.key] / cnt;
        if (isFinite(mcm)) el("circle", { cx: x(clip(mcm)), cy: yy + 8.5, r: 5, style: { fill: "none", stroke: "var(--ink)", strokeWidth: 1.6 } }, svg);
      }
      el("text", { x: width - 60, y: yy + 12, class: "num", text: `${fmt(m)}`, style: { fill: "var(--ink)" } }, svg);
      const hit = el("rect", { x: labelW, y: yy, width: width - labelW, height: rowH - 2, class: "hit", tabindex: 0 }, svg);
      hover(hit, () => {
        const mcm = cnt ? mc.sum[t][r.key] / cnt : NaN;
        return `<div class="tt-h">${r.name} · truly ${t ? "correct" : "wrong"}</div>` +
          rowHTML(r.col, "exact mean", fmt(m)) + rowHTML(r.col, "1-sample std", fmt(sd)) +
          rowHTML("--ink-3", `Monte Carlo (${cnt})`, isFinite(mcm) ? fmt(mcm) : "—") + rowHTML("--ink", "theory target", fmt(tg));
      });
    });
  });
}

function renderRun(box, width, est, mc) {
  const H = 280, m = { l: 40, r: 74, t: 44, b: 30 };
  const svg = svgRoot(box, width, H, "Running mean of the noisy and corrected rewards versus number of samples");
  const s = state, c = 1 - s.rho0 - s.rho1;
  const nMax = Math.max(500, mc.n);
  const x = linear(0, nMax, m.l, width - m.r);
  const y = linear(-0.25, 1.25, H - m.b, m.t);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    el("line", { x1: m.l, x2: width - m.r, y1: y(t), y2: y(t), style: { stroke: "var(--grid)" } }, svg);
    el("text", { x: m.l - 6, y: y(t) + 4, "text-anchor": "end", class: "num", text: t }, svg);
  }
  for (const t of ticks(0, nMax, 4)) el("text", { x: x(t), y: H - 10, "text-anchor": "middle", class: "num", text: t >= 1000 ? `${t / 1000}k` : t }, svg);
  const ref = (v, col, label, dy) => {
    if (v < -0.25 || v > 1.25) return;
    el("line", { x1: m.l, x2: width - m.r, y1: y(v), y2: y(v), style: { stroke: `var(${col})`, strokeWidth: 1.2, opacity: 0.9 } }, svg);
    el("text", { x: width - m.r + 6, y: y(v) + 4 + dy, class: "num", text: label, style: { fill: "var(--ink-2)" } }, svg);
  };
  const obs = s.rho0 + c * s.p;
  const close = Math.abs(obs - s.p) < 0.06;
  ref(s.p, "--ink", `p ${fmt(s.p)}`, close && obs > s.p ? 8 : close ? -6 : 0);
  ref(obs, "--s-noise", `\u03c1\u2080+c\u00b7p ${fmt(obs)}`, close && obs > s.p ? -6 : close ? 8 : 0);
  const clipY = (v) => y(Math.max(-0.25, Math.min(1.25, v)));
  const path = (idx) => mc.trace.map(([n, a, b], i) => `${i ? "L" : "M"}${x(n).toFixed(1)},${clipY(idx ? b : a).toFixed(1)}`).join("");
  if (mc.trace.length > 1) {
    el("path", { d: path(0), style: { fill: "none", stroke: "var(--s-noise)", strokeWidth: 2, strokeLinejoin: "round" } }, svg);
    if (isFinite(mc.trace[mc.trace.length - 1][2])) el("path", { d: path(1), style: { fill: "none", stroke: "var(--s-pgbc)", strokeWidth: 2, strokeLinejoin: "round" } }, svg);
  }
  const lastB = mc.trace.length ? mc.trace[mc.trace.length - 1][2] : NaN;
  if (isFinite(lastB) && (lastB < -0.25 || lastB > 1.25)) {
    el("text", { x: width - m.r - 4, y: lastB < 0 ? H - m.b - 8 : m.t + 12, "text-anchor": "end", class: "num", text: `PGBC mean off the chart: ${fmt(lastB)}`, style: { fill: "var(--s-pgbc)", fontWeight: 600 } }, svg);
  }
  // legend chips inside the plot
  const lg = el("g", { transform: `translate(${m.l},4)` }, svg);
  [["--s-noise", "running mean of the noisy reward"], ["--s-pgbc", "running mean of the PGBC reward"]].forEach(([col, t], i) => {
    el("rect", { x: 0, y: i * 16, width: 12, height: 3, y2: 0, rx: 1.5, transform: `translate(0,4)`, style: { fill: `var(${col})` } }, lg);
    el("text", { x: 18, y: i * 16 + 9, text: t, class: "lbl", style: { fontSize: "11.5px" } }, lg);
  });
  // crosshair
  const cross = el("line", { y1: m.t, y2: H - m.b, style: { stroke: "var(--ink-3)", strokeWidth: 1, opacity: 0 } }, svg);
  const hit = el("rect", { x: m.l, y: m.t, width: width - m.l - m.r, height: H - m.t - m.b, class: "hit" }, svg);
  hit.addEventListener("pointermove", (e) => {
    if (!mc.trace.length) return;
    const r = svg.getBoundingClientRect();
    const n = x.invert(e.clientX - r.left);
    let best = mc.trace[0];
    for (const p of mc.trace) if (Math.abs(p[0] - n) < Math.abs(best[0] - n)) best = p;
    cross.setAttribute("x1", x(best[0])); cross.setAttribute("x2", x(best[0])); cross.style.opacity = 0.7;
    const html = `<div class="tt-h">after ${best[0]} samples</div>` + rowHTML("--s-noise", `mean ${tx("\\tilde R")}`, fmt(best[1], 3)) +
      rowHTML("--s-pgbc", `mean ${tx("\\widehat R")}`, isFinite(best[2]) ? fmt(best[2], 3) : "—") + rowHTML("--ink", "true p", fmt(s.p, 3));
    showTip(html, e); moveTip(e);
  });
  hit.addEventListener("pointerleave", () => { cross.style.opacity = 0; hideTip(); });
}

function renderChecks(box, est) {
  const s = state, c = 1 - s.rho0 - s.rho1, ch = 1 - est.rho0 - est.rho1;
  const items = [];
  const R = tx("\\widehat R"), Rt = tx("\\tilde R");
  if (c <= 0.005) {
    items.push([false, `${tx("c=" + fmt(c))}: the channel is not informative, so neither correction applies`]);
  } else {
    const b1 = ch > 0.005 ? (1 - s.rho1 - est.rho0) / ch : NaN, b0 = ch > 0.005 ? (s.rho0 - est.rho0) / ch : NaN;
    const unb = isFinite(b1) && Math.abs(b1 - 1) < 0.005 && Math.abs(b0) < 0.005;
    items.push([unb, `PGBC: ${tx("\\mathbb E[\\widehat R\\mid R^*{=}1]")} = ${isFinite(b1) ? fmt(b1) : "\u2014"}, ${tx("\\mathbb E[\\widehat R\\mid R^*{=}0]")} = ${isFinite(b0) ? fmt(b0) : "\u2014"} ${unb ? "(unbiased)" : "(biased: wrong rates)"}`]);
    const w1 = est.rho1 - s.rho1;
    items.push([Math.abs(w1) < 0.005, `PGFC: ${tx("\\mathbb E[w\\mid R^*{=}1]")} = ${fmt(w1)} ${Math.abs(w1) < 0.005 ? "(correct samples cancel)" : `(shifted by ${tx("\\hat\\rho_1-\\rho_1")})`}`]);
    items.push([true, `PGFC gap = c = ${fmt(c)} for any ${tx("\\hat\\rho_1")}: a constant shift in ${tx("w")} averages out against the score`]);
    if (ch > 0.005) items.push([ch >= c - 0.005, `PGBC scale ${tx("c/\\hat c")} = ${fmt(c / ch)}; one-sample spread \u00d7${fmt(1 / ch)} vs ${Rt}`]);
  }
  box.innerHTML = items.map(([ok, t]) => `<span class="check ${ok ? "ok" : "no"}"><span class="mk">${ok ? ICON_OK : ICON_NO}</span><span>${t}</span></span>`).join("");
}
