// Lab 1: the (rho0, rho1) pad, transition matrix, reward squeeze, coefficients and the nearest measured setting.
import { state, setState, subscribe, fmt, tx } from "./state.js";
import { el, linear, svgRoot, onResize } from "./svg.js";
import { hover, rowHTML } from "./tooltip.js";
import { DATA } from "./data.js";

const M = { l: 40, r: 12, t: 12, b: 38 };
const SIZE = 300;

export function initChannelLab() {
  const pad = document.getElementById("pad");
  if (!pad) return;
  const x = linear(0, 1, M.l, SIZE - M.r);
  const y = linear(0, 1, SIZE - M.b, M.t);
  buildPad(pad, x, y);
  buildPresets();

  const handle = pad.querySelector(".handle");
  const guides = pad.querySelectorAll(".guide");
  const setFromEvent = (e) => {
    const pt = pad.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const loc = pt.matrixTransform(pad.getScreenCTM().inverse());
    setState({ rho0: x.invert(loc.x), rho1: y.invert(loc.y) }, pad);
  };
  let drag = false;
  pad.addEventListener("pointerdown", (e) => { drag = true; pad.setPointerCapture(e.pointerId); setFromEvent(e); });
  pad.addEventListener("pointermove", (e) => { if (drag) setFromEvent(e); });
  pad.addEventListener("pointerup", () => { drag = false; });
  pad.addEventListener("keydown", (e) => {
    const d = e.shiftKey ? 0.05 : 0.01;
    const m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
    if (!m) return;
    e.preventDefault();
    setState({ rho0: state.rho0 + m[0], rho1: state.rho1 + m[1] }, pad);
  });

  onResize(document.getElementById("squeeze"), () => renderSqueeze(state));
  const mini = document.getElementById("sweep-mini");
  let miniW = 0;
  onResize(mini, (w) => { miniW = w; renderMini(mini, miniW); });

  subscribe((s) => {
    const hx = x(s.rho0), hy = y(s.rho1);
    handle.setAttribute("transform", `translate(${hx},${hy})`);
    guides[0].setAttribute("x1", hx); guides[0].setAttribute("x2", hx); guides[0].setAttribute("y1", hy);
    guides[1].setAttribute("y1", hy); guides[1].setAttribute("y2", hy); guides[1].setAttribute("x2", hx);
    pad.setAttribute("aria-valuetext", `FP rate ${fmt(s.rho0)}, FN rate ${fmt(s.rho1)}, c ${fmt(1 - s.rho0 - s.rho1)}`);
    document.querySelectorAll("#presets button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.r0 === s.rho0 && +b.dataset.r1 === s.rho1)));
    renderMatrix(s); renderSqueeze(s); renderReadouts(s);
    if (miniW) renderMini(mini, miniW);
  });
}

function buildPad(svg, x, y) {
  // regions
  el("polygon", { points: `${x(0)},${y(0)} ${x(1)},${y(0)} ${x(0)},${y(1)}`, style: { fill: "var(--accent-soft)" } }, svg);
  el("polygon", { points: `${x(1)},${y(0)} ${x(1)},${y(1)} ${x(0)},${y(1)}`, style: { fill: "var(--warn-soft)" } }, svg);
  // iso-c lines
  for (const c of [0.8, 0.6, 0.4, 0.2]) {
    const s = 1 - c;
    el("line", { x1: x(s), y1: y(0), x2: x(0), y2: y(s), style: { stroke: "var(--axis)", strokeWidth: 0.8, opacity: 0.7 } }, svg);
    el("text", { x: x(s / 2) + 3, y: y(s / 2) - 3, class: "num", text: `c=${c}`, style: { fill: "var(--ink-3)", fontSize: "9.5px", fontFamily: "var(--font-mono)" } }, svg);
  }
  el("line", { x1: x(1), y1: y(0), x2: x(0), y2: y(1), style: { stroke: "var(--flip)", strokeWidth: 1.5 } }, svg);
  el("text", { x: x(0.56), y: y(0.47), text: "c = 0", transform: `rotate(45 ${x(0.56)} ${y(0.47)})`, style: { fill: "var(--flip)", fontSize: "11px", fontFamily: "var(--font-mono)", fontWeight: 600 } }, svg);
  el("text", { x: x(0.30), y: y(0.03), text: "informative", style: { fill: "var(--accent)", fontSize: "11px", fontFamily: "var(--font-mono)", paintOrder: "stroke", stroke: "var(--accent-soft)", strokeWidth: 4 } }, svg);
  el("text", { x: x(0.96), y: y(0.92), "text-anchor": "end", text: "anti-informative", style: { fill: "var(--flip)", fontSize: "11px", fontFamily: "var(--font-mono)" } }, svg);
  // frame + ticks
  el("rect", { x: x(0), y: y(1), width: x(1) - x(0), height: y(0) - y(1), style: { fill: "none", stroke: "var(--axis)" } }, svg);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    el("text", { x: x(t), y: y(0) + 14, "text-anchor": "middle", text: t, style: { fill: "var(--ink-3)", fontSize: "10px", fontFamily: "var(--font-mono)" } }, svg);
    el("text", { x: x(0) - 6, y: y(t) + 3, "text-anchor": "end", text: t, style: { fill: "var(--ink-3)", fontSize: "10px", fontFamily: "var(--font-mono)" } }, svg);
  }
  el("text", { x: (x(0) + x(1)) / 2, y: SIZE - 6, "text-anchor": "middle", text: "FP rate \u03c1\u2080 \u2192", style: { fill: "var(--ink-2)", fontSize: "11.5px", fontFamily: "var(--font-mono)" } }, svg);
  el("text", { x: 11, y: (y(0) + y(1)) / 2, "text-anchor": "middle", transform: `rotate(-90 11 ${(y(0) + y(1)) / 2})`, text: "FN rate \u03c1\u2081 \u2192", style: { fill: "var(--ink-2)", fontSize: "11.5px", fontFamily: "var(--font-mono)" } }, svg);
  // measured settings
  for (const p of DATA.sweep) {
    el("circle", { cx: x(p.rho0), cy: y(p.rho1), r: 4.5, style: { fill: "var(--surface)", stroke: "var(--ink-2)", strokeWidth: 1.5 } }, svg);
  }
  // guides + handle
  el("line", { class: "guide", x1: 0, x2: 0, y1: 0, y2: y(0), style: { stroke: "var(--ink-3)", strokeWidth: 1, opacity: 0.6 } }, svg);
  el("line", { class: "guide", x1: x(0), x2: 0, y1: 0, y2: 0, style: { stroke: "var(--ink-3)", strokeWidth: 1, opacity: 0.6 } }, svg);
  const h = el("g", { class: "handle" }, svg);
  el("circle", { r: 13, style: { fill: "var(--ink)", opacity: 0.12 } }, h);
  el("circle", { r: 7, style: { fill: "var(--ink)", stroke: "var(--surface)", strokeWidth: 2 } }, h);
}

function buildPresets() {
  const box = document.getElementById("presets");
  const items = [{ rho0: 0, rho1: 0, label: "clean" }, ...DATA.sweep.map((p) => ({ rho0: p.rho0, rho1: p.rho1, label: `c=${p.c.toFixed(2)}` }))];
  for (const it of items) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chipbtn"; b.dataset.r0 = it.rho0; b.dataset.r1 = it.rho1;
    b.textContent = it.label === "clean" ? "clean verifier" : `${it.rho0.toFixed(2)} / ${it.rho1.toFixed(2)}`;
    b.title = it.label === "clean" ? "No noise" : `\u03c1\u2080=${it.rho0}, \u03c1\u2081=${it.rho1}, ${it.label}`;
    b.addEventListener("click", () => setState({ rho0: it.rho0, rho1: it.rho1 }, b));
    box.appendChild(b);
  }
}

function renderMatrix(s) {
  const m = document.getElementById("matrix");
  m.innerHTML = `
    <div class="h">truth \\ verifier</div><div class="h">${tx("\\tilde R=1")} accept</div><div class="h">${tx("\\tilde R=0")} reject</div>
    <div class="h">${tx("R^*=1")} correct</div><div>${fmt(1 - s.rho1)}</div><div class="${s.rho1 > 0 ? "err" : ""}">${fmt(s.rho1)} <span class="small">FN</span></div>
    <div class="h">${tx("R^*=0")} wrong</div><div class="${s.rho0 > 0 ? "err" : ""}">${fmt(s.rho0)} <span class="small">FP</span></div><div>${fmt(1 - s.rho0)}</div>`;
}

function renderSqueeze(s) {
  const svg = document.getElementById("squeeze");
  svg.innerHTML = "";
  const W = Math.max(280, Math.round(svg.getBoundingClientRect().width) || 640), narrow = W < 480;
  svg.setAttribute("viewBox", `0 0 ${W} 118`);
  const x = linear(0, 1, narrow ? 62 : 78, W - 14);
  const c = 1 - s.rho0 - s.rho1;
  const yTop = 30, yBot = 74;
  const lo = s.rho0, hi = 1 - s.rho1, obs = s.rho0 + c * s.p;
  const mono = (extra) => ({ fill: "var(--ink-3)", fontSize: "11px", fontFamily: "var(--font-mono)", ...extra });
  el("text", { x: 0, y: yTop + 4, text: "clean R*", style: mono({ fill: "var(--ink-2)", fontSize: "12px" }) }, svg);
  el("text", { x: 0, y: yBot + 4, text: "verifier", style: mono({ fill: "var(--ink-2)", fontSize: "12px" }) }, svg);
  el("polygon", { points: `${x(0)},${yTop} ${x(1)},${yTop} ${x(hi)},${yBot} ${x(lo)},${yBot}`, style: { fill: c > 0 ? "var(--accent-soft)" : "var(--warn-soft)", opacity: 0.9 } }, svg);
  el("line", { x1: x(0), x2: x(1), y1: yTop, y2: yTop, style: { stroke: "var(--ink)", strokeWidth: 3, strokeLinecap: "round" } }, svg);
  el("line", { x1: x(Math.min(lo, hi)), x2: x(Math.max(lo, hi)), y1: yBot, y2: yBot, style: { stroke: "var(--flip)", strokeWidth: 3, strokeLinecap: "round" } }, svg);
  el("text", { x: x(0), y: yTop - 9, "text-anchor": "middle", text: "0", style: mono() }, svg);
  el("text", { x: x(1), y: yTop - 9, "text-anchor": "middle", text: "1", style: mono() }, svg);
  el("line", { x1: x(s.p), x2: x(obs), y1: yTop, y2: yBot, style: { stroke: "var(--ink-3)", strokeWidth: 1 } }, svg);
  el("circle", { cx: x(s.p), cy: yTop, r: 6, style: { fill: "var(--surface)", stroke: "var(--ink)", strokeWidth: 2 } }, svg);
  el("circle", { cx: x(obs), cy: yBot, r: 6, style: { fill: "var(--surface)", stroke: "var(--flip)", strokeWidth: 2 } }, svg);
  const pLeft = s.p > 0.75;
  el("text", { x: x(s.p) + (pLeft ? -10 : 10), y: yTop - 9, "text-anchor": pLeft ? "end" : "start", text: `${narrow ? "" : "mean "}p = ${fmt(s.p)}`, style: mono({ fill: "var(--ink)" }) }, svg);
  const oLeft = obs > 0.7;
  el("text", { x: x(obs) + (oLeft ? -10 : 10), y: yBot + 19, "text-anchor": oLeft ? "end" : "start", text: `${narrow ? "" : "mean "}\u03c1\u2080 + c\u00b7p = ${fmt(obs)}`, style: mono({ fill: "var(--flip)" }) }, svg);
  el("text", { x: 0, y: yBot + 40, text: c > 0 ? (narrow ? `[0, 1] \u2192 [${fmt(lo)}, ${fmt(hi)}], width c = ${fmt(c)}` : `the verifier squeezes [0, 1] into [${fmt(lo)}, ${fmt(hi)}], a band of width c = ${fmt(c)}`) : (narrow ? `c = ${fmt(c)}: reversed band` : `c = ${fmt(c)}: the band is reversed, so a reward of 1 is evidence of a wrong answer`), style: mono() }, svg);
}

function renderReadouts(s) {
  const c = 1 - s.rho0 - s.rho1;
  const box = document.getElementById("ch-readouts");
  const ok = c > 0.005, zero = Math.abs(c) <= 0.005;
  const bc0 = ok ? fmt(-s.rho0 / c) : "\u2014", bc1 = ok ? fmt((1 - s.rho0) / c) : "\u2014";
  box.innerHTML = `
    <div class="ro"><div class="k">information ${tx("c=1-\\rho_0-\\rho_1")}</div><div class="v ${ok ? "" : "bad"}">${fmt(c)}</div><div class="s">${ok ? "channel is invertible" : zero ? "rewards carry no information" : `complement first: ${tx("\\tilde R' = 1-\\tilde R")}`}</div></div>
    <div class="ro"><div class="k">PGBC reward ${tx("\\widehat R")} if ${tx("\\tilde R")} = 0 / 1</div><div class="v">${bc0} / ${bc1}</div><div class="s">${ok ? `per-sample spread \u00d7${fmt(1 / c, 2)} vs ${tx("\\tilde R")}` : "undefined when c \u2264 0"}</div></div>
    <div class="ro"><div class="k">PGFC weight ${tx("w")} if ${tx("\\tilde R")} = 0 / 1</div><div class="v">${fmt(s.rho1 - 1)} / ${fmt(s.rho1)}</div><div class="s">always within [\u22121, 1]</div></div>`;
}

function renderMini(box, width) {
  const s = state;
  let best = DATA.sweep[0], bd = Infinity;
  for (const p of DATA.sweep) { const d = Math.hypot(p.rho0 - s.rho0, p.rho1 - s.rho1); if (d < bd) { bd = d; best = p; } }
  const rows = [["Noise", "--s-noise", "Noise (uncorrected)"], ["PGBC", "--s-pgbc", "PGBC"], ["PGFC", "--s-pgfc", "PGFC"], ["Oracle", "--s-oracle", "Oracle (clean reward)"]];
  const rowH = 26, top = 22, H = top + rows.length * rowH + 8;
  const svg = svgRoot(box, width, H, `Average accuracy at the measured setting rho0 ${best.rho0}, rho1 ${best.rho1}`);
  const labelW = 150, x = linear(0, 35, labelW, width - 56);
  el("text", { x: 0, y: 12, text: `measured at \u03c1\u2080=${best.rho0.toFixed(2)}, \u03c1\u2081=${best.rho1.toFixed(2)} (c=${best.c.toFixed(2)})${bd > 0.005 ? " · nearest to your point" : ""}`, style: { fill: "var(--ink-3)", fontSize: "11px", fontFamily: "var(--font-mono)" } }, svg);
  rows.forEach(([k, col, label], i) => {
    const [v, sd] = best[k];
    const yy = top + i * rowH;
    el("text", { x: 0, y: yy + 15, text: label, class: "lbl" }, svg);
    el("rect", { x: x(0), y: yy + 5, width: Math.max(2, x(v) - x(0)), height: 14, rx: 2, style: { fill: `var(${col})` } }, svg);
    el("line", { x1: x(v - sd), x2: x(v + sd), y1: yy + 12, y2: yy + 12, style: { stroke: "var(--ink)", strokeWidth: 1, opacity: 0.6 } }, svg);
    el("text", { x: x(v + sd) + 6, y: yy + 16, text: v.toFixed(1), class: "num", style: { fill: "var(--ink)" } }, svg);
    const hit = el("rect", { x: 0, y: yy, width, height: rowH, class: "hit", tabindex: 0 }, svg);
    hover(hit, () => `<div class="tt-h">\u03c1\u2080=${best.rho0}, \u03c1\u2081=${best.rho1}</div>` + rowHTML(col, label, v.toFixed(1), sd));
  });
  el("line", { x1: x(0), x2: x(0), y1: top, y2: H - 6, style: { stroke: "var(--axis)" } }, svg);
}
