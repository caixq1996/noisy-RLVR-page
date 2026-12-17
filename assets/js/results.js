// Results explorer (dot plot + table) and the robustness charts.
import { DATA } from "./data.js";
import { el, linear, svgRoot, onResize, ticks, niceMax } from "./svg.js";
import { hover, showTip, moveTip, hideTip, rowHTML } from "./tooltip.js";
import { subscribe, tx } from "./state.js";

const BENCH_LABEL = { AIME24: "AIME 2024", AIME25: "AIME 2025", AMC23: "AMC 2023", MATH500: "MATH-500", Minerva: "Minerva MATH", Olympiad: "OlympiadBench", Avg: "Average" };
const MODEL_LABEL = { qwen15: "Qwen2.5-Math-1.5B", deepseek: "DeepSeek-R1-Distill-1.5B", llama: "Llama-3.2-3B-Instruct", qwen7: "Qwen2.5-Math-7B" };

const METHOD = {
  Base: { label: "Base (no RL)", col: "--s-base" },
  Oracle: { label: "Oracle (clean reward)", col: "--s-oracle", ring: true },
  Noise: { label: "Noise (uncorrected)", col: "--s-noise" },
  PGBC: { label: "PGBC (ours)", col: "--s-pgbc", ours: true },
  PGFC: { label: "PGFC (ours)", col: "--s-pgfc", ours: true },
  Rule: { label: "Rule", col: "--s-rule" },
  Judge: { label: "LLM-as-Judge", col: "--s-judge" },
  Appeals: { label: "Appeals", col: "--s-appeals" },
  AppealsPGFC: { label: "Appeals+PGFC (ours)", col: "--s-pgfc", ours: true },
  Stronger: { label: "Stronger checker", col: "--s-rule" },
  StrongerPGFC: { label: "Appeals+PGFC (ours)", col: "--s-pgfc", ours: true },
  LLMVerifier: { label: "LLM-Verifier", col: "--s-judge" },
  CompassAppeals: { label: "Compass Appeals", col: "--s-appeals" },
  CompassPGBC: { label: "Compass Appeals+PGBC (ours)", col: "--s-pgbc", ours: true },
  CompassPGFC: { label: "Compass Appeals+PGFC (ours)", col: "--s-pgfc", ours: true },
};

const SETTINGS = {
  synthetic: {
    label: "Synthetic noise", models: true, metrics: true, modelKeys: () => Object.keys(DATA.synthetic.pass1),
    methods: ["Base", "Oracle", "Noise", "PGBC", "PGFC"], ours: "PGFC", base: "Noise",
    get: (m, k) => DATA.synthetic[k][m],
    desc: "Rewards from a clean checker are corrupted on purpose with <b>\u03c1\u2080 = 0.1, \u03c1\u2081 = 0.2</b>. Base: no RL. Oracle: training on the clean rewards, the ceiling. Noise: training on the corrupted rewards without correction.",
    src: "ICLR 2027 paper, Figures 2 (pass@1) and 3 (pass@8). Values read from the vector figures; mean ± std over 5 seeds.",
  },
  real: {
    label: "Real verifier noise", models: true, metrics: true, modelKeys: () => Object.keys(DATA.real.pass1),
    methods: ["Base", "Rule", "Judge", "Appeals", "AppealsPGFC"], ours: "AppealsPGFC", base: "Appeals",
    get: (m, k) => DATA.real[k][m],
    desc: "No injected noise: the verifiers’ own mistakes. <b>Rule</b>: rule-based checker. <b>LLM-as-Judge</b>: direct LLM-judge rewards. <b>Appeals</b>: rule reward plus TinyV appeals on negatives, no gradient correction. <b>Appeals+PGFC</b>: the same appeals also estimate \\(\\hat\\rho_1\\) online, and PGFC corrects the gradient.",
    src: "ICLR 2027 paper, Table 1 (pass@1) and Table 3 (pass@8). Mean ± std over 5 seeds.",
  },
  noniid: {
    label: "Non-iid noise", models: false, metrics: true, fixedModel: "Qwen2.5-Math-1.5B",
    methods: ["Base", "Noise", "PGBC", "PGFC"], ours: "PGFC", base: "Noise",
    get: (m, k) => DATA.noniid[k],
    desc: "Format-dependent noise that breaks the constant-rate model: FP rate 0.2 everywhere, but FN rate 0.05 for canonical answers and 0.45 for risky formats (decimals, missing \\boxed{}), with flips decided by hashing each sample.",
    src: "ICLR 2027 paper, Table 2 (Qwen2.5-Math-1.5B). The table reports means only.",
  },
  stronger: {
    label: "Stronger checker", models: false, metrics: true, fixedModel: "Qwen2.5-Math-1.5B",
    methods: ["Stronger", "StrongerPGFC"], ours: "StrongerPGFC", base: "Stronger",
    get: (m, k) => DATA.stronger[k],
    desc: "A stronger verifier baseline: Math-Verify parse-and-verify with equivalence checking, under the synthetic rates \u03c1\u2080 = 0.1, \u03c1\u2081 = 0.2. Appeals+PGFC keeps the rule reward as the primary signal and calls Math-Verify only on appealed rule negatives.",
    src: "ICLR 2027 paper, Table 5 (Qwen2.5-Math-1.5B). Means only.",
  },
  compass: {
    label: "CompassVerifier", models: false, metrics: false, fixedModel: "Qwen2.5-Math-1.5B", metricNote: "pass@1",
    methods: ["Rule", "CompassAppeals", "LLMVerifier", "CompassPGBC", "CompassPGFC"], ours: "CompassPGFC", base: "CompassAppeals",
    benches: ["AIME24", "AIME25", "AMC23", "MATH500", "Minerva", "Olympiad"],
    get: () => DATA.compass,
    desc: "CompassVerifier-3B audits both rule negatives and rule positives, so both rates can be estimated: PGBC uses \\(\\hat\\rho_0\\) and \\(\\hat\\rho_1\\), PGFC only \\(\\hat\\rho_1\\). Both beat training on the verifier directly and plain Compass appeals.",
    src: "ICLR 2027 paper, Table 8 in Appendix G.1 (Qwen2.5-Math-1.5B). No average reported.",
  },
  reinforce: {
    label: "Plain REINFORCE", models: false, metrics: false, fixedModel: "Qwen2.5-Math-1.5B", metricNote: "score",
    methods: ["Oracle", "Noise", "PGBC", "PGFC"], ours: "PGFC", base: "Noise",
    benches: ["AIME24", "AIME25", "AMC23", "MATH500", "Minerva", "Olympiad"],
    get: () => DATA.reinforce,
    desc: "Outside GRPO’s clipped surrogate: each response’s coefficient (\\(R^*\\), \\(\\tilde R\\), \\(\\widehat R\\) or \\(\\tilde R-(1-\\hat\\rho_1)\\)) multiplies its score function directly. Both corrections beat the noisy run on every benchmark.",
    src: "ICLR 2027 paper, Table 12 in Appendix G.5 (Qwen2.5-Math-1.5B).",
  },
  general: {
    label: "General capability", models: false, metrics: false, fixedModel: "Llama-3.2-3B-Instruct", metricNote: "accuracy",
    methods: ["Base", "Oracle", "Noise", "PGBC", "PGFC"], ours: "PGFC", base: "Noise",
    benches: DATA.general.benches,
    get: () => Object.fromEntries(["Base", "Oracle", "Noise", "PGBC", "PGFC"].map((k) => [k, DATA.general[k].map((v) => [v, 0])])),
    desc: "Does noisy RLVR on math damage everything else? After training on DeepScaleR with \u03c1\u2080 = 0.1, \u03c1\u2081 = 0.2, the uncorrected run loses 30 points on ARC-Challenge; both corrections stay at the base model’s level.",
    src: "ICLR 2027 paper, Table 6 in Appendix C.5 (Llama-3.2-3B-Instruct). Accuracy (%).",
  },
};

const ex = { setting: "synthetic", model: "qwen15", metric: "pass1", view: "chart", hidden: new Set() };

function segButtons(box, items, current, onPick) {
  box.innerHTML = "";
  for (const [key, label] of items) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.setAttribute("aria-pressed", String(key === current));
    b.addEventListener("click", () => onPick(key));
    box.appendChild(b);
  }
}

export function initResults() {
  const out = document.getElementById("ex-out");
  if (!out) return;
  let width = 0;
  const draw = () => renderExplorer(out, width);
  onResize(out, (w) => { width = w; draw(); });
  const controls = () => {
    const S = SETTINGS[ex.setting];
    segButtons(document.getElementById("ex-setting"), Object.entries(SETTINGS).map(([k, v]) => [k, v.label]), ex.setting, (k) => { ex.setting = k; ex.hidden.clear(); controls(); draw(); });
    document.getElementById("ex-model-grp").style.display = S.models ? "" : "none";
    document.getElementById("ex-metric-grp").style.display = S.metrics ? "" : "none";
    const keys = S.modelKeys ? S.modelKeys() : Object.keys(MODEL_LABEL);
    if (!keys.includes(ex.model)) ex.model = keys[0];
    segButtons(document.getElementById("ex-model"), keys.map((k) => [k, MODEL_LABEL[k]]), ex.model, (k) => { ex.model = k; controls(); draw(); });
    segButtons(document.getElementById("ex-metric"), [["pass1", "pass@1"], ["pass8", "pass@8"]], ex.metric, (k) => { ex.metric = k; controls(); draw(); });
    segButtons(document.getElementById("ex-view"), [["chart", "Chart"], ["table", "Table"]], ex.view, (k) => { ex.view = k; controls(); draw(); });
    const model = S.models ? MODEL_LABEL[ex.model] : S.fixedModel;
    const desc = document.getElementById("ex-desc");
    desc.innerHTML = `<b>${model}</b> · ${S.metrics ? (ex.metric === "pass1" ? "pass@1" : "pass@8") : S.metricNote} (%). ${S.desc}`;
    if (window.renderMathInElement) window.renderMathInElement(desc, { delimiters: [{ left: "\\(", right: "\\)", display: false }], throwOnError: false });
    document.getElementById("ex-src").textContent = S.src;
    renderLegend(draw);
  };
  controls();

  initMisspec(); initSweep(); initRollouts(); initVariance(); initAppealsTable(); initAblation(); initRegrade();
}

function renderLegend(draw) {
  const S = SETTINGS[ex.setting];
  const box = document.getElementById("ex-legend");
  box.innerHTML = "";
  for (const k of S.methods) {
    const M = METHOD[k];
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("aria-pressed", String(!ex.hidden.has(k)));
    b.innerHTML = `<i class="${M.ring ? "ring" : ""}" style="background:var(${M.col})"></i>${M.label}`;
    b.title = "Show or hide";
    b.addEventListener("click", () => {
      if (ex.hidden.has(k)) ex.hidden.delete(k); else if (S.methods.length - ex.hidden.size > 1) ex.hidden.add(k);
      b.setAttribute("aria-pressed", String(!ex.hidden.has(k)));
      draw();
    });
    box.appendChild(b);
  }
  const hint = document.createElement("span");
  hint.className = "hint"; hint.textContent = `shaded bar: ${METHOD[S.ours].label.replace(" (ours)", "")} vs ${METHOD[S.base].label.replace(/ \(.*\)/, "")}`;
  box.appendChild(hint);
}

function currentData() {
  const S = SETTINGS[ex.setting];
  const d = S.models ? S.get(ex.model, ex.metric) : S.metrics ? S.get(null, ex.metric) : S.get();
  const benches = S.benches || DATA.benches;
  return { S, d, benches };
}

function renderExplorer(box, width) {
  if (!width) return;
  const { S, d, benches } = currentData();
  if (ex.view === "table") return renderTable(box, S, d, benches);
  const shown = S.methods.filter((k) => !ex.hidden.has(k));
  const narrow = width < 560;
  const labelW = narrow ? 96 : 128, rightW = narrow ? 70 : 142, rowH = 40, top = 26;
  const H = top + benches.length * rowH + 8;
  let maxV = 0;
  for (const k of shown) d[k].forEach(([v, sd]) => { maxV = Math.max(maxV, v + (sd || 0)); });
  const xMax = Math.min(100, niceMax(maxV * 1.04, 5));
  const svg = svgRoot(box, width, H, `${S.label}: scores per benchmark`);
  const x = linear(0, xMax, labelW, width - rightW - 16);
  for (const t of ticks(0, xMax, narrow ? 4 : 6)) {
    el("line", { x1: x(t), x2: x(t), y1: top - 6, y2: H - 6, style: { stroke: t === 0 ? "var(--axis)" : "var(--grid)" } }, svg);
    el("text", { x: x(t), y: 12, "text-anchor": "middle", class: "num", text: t }, svg);
  }
  const oursOn = shown.includes(S.ours), baseOn = shown.includes(S.base);
  el("text", { x: width - rightW + 6, y: 12, class: "num", text: "ours", style: { fill: "var(--ink-2)", fontWeight: 600 } }, svg);
  if (!narrow) el("text", { x: width, y: 12, "text-anchor": "end", class: "num", text: `\u0394 vs ${METHOD[S.base].label.split(" ")[0]}` }, svg);

  benches.forEach((b, i) => {
    const yy = top + i * rowH, cy = yy + rowH / 2;
    const isAvg = b === "Avg";
    if (isAvg) el("rect", { x: 0, y: yy + 3, width, height: rowH - 6, rx: 4, class: "rowband" }, svg);
    el("text", { x: 4, y: cy + 4, class: isAvg ? "lbl-strong" : "lbl", text: BENCH_LABEL[b] || b }, svg);
    el("line", { x1: x(0), x2: x(xMax), y1: cy, y2: cy, style: { stroke: "var(--rule)" } }, svg);
    if (oursOn && baseOn) {
      const a = d[S.base][i][0], o = d[S.ours][i][0];
      el("rect", { x: x(Math.min(a, o)), y: cy - 5, width: Math.abs(x(o) - x(a)), height: 10, rx: 5, style: { fill: o >= a ? "var(--s-pgfc)" : "var(--flip)", opacity: 0.18 } }, svg);
    }
    // whiskers then dots (ours drawn last so they sit on top)
    const order = [...shown].sort((p, q) => (METHOD[p].ours ? 1 : 0) - (METHOD[q].ours ? 1 : 0));
    for (const k of order) {
      const [v, sd] = d[k][i];
      if (sd) el("line", { x1: x(Math.max(0, v - sd)), x2: x(v + sd), y1: cy, y2: cy, style: { stroke: `var(${METHOD[k].col})`, strokeWidth: 2, opacity: 0.55, strokeLinecap: "round" } }, svg);
    }
    for (const k of order) {
      const M = METHOD[k], v = d[k][i][0];
      if (M.ring) el("circle", { cx: x(v), cy, r: 6, style: { fill: "var(--surface)", stroke: `var(${M.col})`, strokeWidth: 2.4 } }, svg);
      else el("circle", { cx: x(v), cy, r: M.ours ? 6.5 : 5.5, style: { fill: `var(${M.col})`, stroke: "var(--surface)", strokeWidth: 2 } }, svg);
    }
    if (oursOn) {
      const o = d[S.ours][i][0];
      el("text", { x: width - rightW + 6, y: cy + 4, class: "num", text: o.toFixed(1), style: { fill: "var(--ink)", fontWeight: 600, fontSize: "12px" } }, svg);
      if (baseOn && !narrow) {
        const dv = o - d[S.base][i][0];
        el("text", { x: width, y: cy + 4, "text-anchor": "end", class: "num", text: `${dv >= 0 ? "+" : "\u2212"}${Math.abs(dv).toFixed(1)}`, style: { fill: dv >= 0 ? "var(--ink-2)" : "var(--flip)" } }, svg);
      }
    }
    const hit = el("rect", { x: 0, y: yy, width, height: rowH, class: "hit", tabindex: 0, "aria-label": BENCH_LABEL[b] || b }, svg);
    hover(hit, () => `<div class="tt-h">${BENCH_LABEL[b] || b}</div>` + S.methods.map((k) => rowHTML(METHOD[k].col, METHOD[k].label, d[k][i][0].toFixed(1), d[k][i][1], ex.hidden.has(k))).join(""));
  });
}

function renderTable(box, S, d, benches) {
  const best = benches.map((_, i) => Math.max(...S.methods.map((k) => d[k][i][0])));
  const anySd = S.methods.some((k) => d[k].some((c) => c[1]));
  box.innerHTML = `<div class="table-scroll"><table class="data"><thead><tr><th>Method</th>${benches.map((b) => `<th>${BENCH_LABEL[b] || b}</th>`).join("")}</tr></thead><tbody>${S.methods
    .map((k) => `<tr class="${METHOD[k].ours ? "ours" : ""}"><td>${METHOD[k].label}</td>${d[k]
      .map(([v, sd], i) => `<td class="${v === best[i] ? "best" : ""}">${v.toFixed(1)}${anySd ? ` <span class="sd">± ${sd.toFixed(1)}</span>` : ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

/* ---------------- robustness ---------------- */

function lineChart(box, width, cfg) {
  // cfg: {xs:[labels], series:[{key,label,col,vals:[[v,sd]], ring}], yDomain:[lo,hi], height, label, highlight, xTitle}
  const H = cfg.height || 240, m = { l: 36, r: cfg.endLabels ? 86 : 14, t: 14, b: cfg.xTitle ? 44 : 28 };
  const svg = svgRoot(box, width, H, cfg.label);
  const n = cfg.xs.length;
  const xp = (i) => m.l + 14 + (i * (width - m.l - m.r - 28)) / Math.max(1, n - 1);
  const y = linear(cfg.yDomain[0], cfg.yDomain[1], H - m.b, m.t);
  if (cfg.highlight !== undefined && cfg.highlight >= 0) el("rect", { x: xp(cfg.highlight) - 16, y: m.t, width: 32, height: H - m.t - m.b, rx: 4, style: { fill: "var(--accent-soft)" } }, svg);
  for (const t of ticks(cfg.yDomain[0], cfg.yDomain[1], 4)) {
    el("line", { x1: m.l, x2: width - m.r, y1: y(t), y2: y(t), style: { stroke: "var(--grid)" } }, svg);
    el("text", { x: m.l - 6, y: y(t) + 4, "text-anchor": "end", class: "num", text: t }, svg);
  }
  cfg.xs.forEach((lab, i) => {
    el("text", { x: xp(i), y: H - m.b + 16, "text-anchor": "middle", class: "num", text: lab, style: cfg.trueIdx === i ? { fill: "var(--ink)", fontWeight: 600 } : {} }, svg);
  });
  if (cfg.xTitle) el("text", { x: (m.l + width - m.r) / 2, y: H - 6, "text-anchor": "middle", class: "num", text: cfg.xTitle }, svg);
  if (cfg.trueIdx !== undefined) {
    el("line", { x1: xp(cfg.trueIdx), x2: xp(cfg.trueIdx), y1: m.t, y2: H - m.b, style: { stroke: "var(--ink)", strokeWidth: 1, opacity: 0.5 } }, svg);
    el("text", { x: xp(cfg.trueIdx) + 4, y: m.t + 10, class: "num", text: "true", style: { fill: "var(--ink-2)" } }, svg);
  }
  for (const s of cfg.series) {
    const d = s.vals.map(([v], i) => `${i ? "L" : "M"}${xp(i)},${y(v)}`).join("");
    el("path", { d, style: { fill: "none", stroke: `var(${s.col})`, strokeWidth: 2, strokeLinejoin: "round" } }, svg);
    s.vals.forEach(([v, sd], i) => {
      if (sd) el("line", { x1: xp(i), x2: xp(i), y1: y(v - sd), y2: y(v + sd), style: { stroke: `var(${s.col})`, strokeWidth: 1.5, opacity: 0.6 } }, svg);
      el("circle", { cx: xp(i), cy: y(v), r: 4.5, style: s.ring ? { fill: "var(--surface)", stroke: `var(${s.col})`, strokeWidth: 2 } : { fill: `var(${s.col})`, stroke: "var(--surface)", strokeWidth: 2 } }, svg);
    });
  }
  if (cfg.endLabels) {
    // de-collide end labels
    const ends = cfg.series.map((s) => ({ s, y: y(s.vals[n - 1][0]) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
    for (const e of ends) el("text", { x: width - m.r + 10, y: e.y + 4, text: e.s.label, class: "lbl", style: { fontSize: "11.5px" } }, svg);
  }
  // column hit areas
  cfg.xs.forEach((lab, i) => {
    const w = (width - m.l - m.r) / n;
    const hit = el("rect", { x: xp(i) - w / 2, y: m.t, width: w, height: H - m.t - m.b, class: "hit", tabindex: 0 }, svg);
    hover(hit, () => `<div class="tt-h">${cfg.tipTitle ? cfg.tipTitle(i) : lab}</div>` + cfg.series.map((s) => rowHTML(s.col, s.label, s.vals[i][0].toFixed(1), s.vals[i][1])).join(""));
  });
  return svg;
}

function initMisspec() {
  const box = document.getElementById("misspec");
  if (!box) return;
  const panels = [
    ["bc_rho1", `PGBC \u00b7 vary ${tx("\\hat\\rho_1")} (${tx("\\hat\\rho_0=0.1")})`, "--s-pgbc", "PGBC", "\u03c1\u2081"],
    ["bc_rho0", `PGBC \u00b7 vary ${tx("\\hat\\rho_0")} (${tx("\\hat\\rho_1=0.2")})`, "--s-pgbc", "PGBC", "\u03c1\u2080"],
    ["fc_rho1", `PGFC \u00b7 vary ${tx("\\hat\\rho_1")} (no ${tx("\\hat\\rho_0")} needed)`, "--s-pgfc", "PGFC", "\u03c1\u2081"],
  ];
  box.innerHTML = "";
  for (const [key, title, col, label, sym] of panels) {
    const cell = document.createElement("div"); cell.className = "cell";
    cell.innerHTML = `<h4>${title}</h4><div></div>`;
    box.appendChild(cell);
    const D = DATA.misspec[key];
    const target = cell.lastElementChild;
    onResize(target, (w) => lineChart(target, w, {
      xs: D.x.map((v) => String(v)), trueIdx: D.x.indexOf(D.true), height: 210, yDomain: [26, 32],
      series: [{ label, col, vals: D.y.map((v) => [v, 0]) }], label: `${label}, estimated ${sym} varied`, xTitle: `estimated ${sym} given to ${label}`,
      tipTitle: (i) => `estimated ${sym} = ${D.x[i]}${D.x[i] === D.true ? " (true value)" : ""}`,
    }));
  }
}

function initSweep() {
  const box = document.getElementById("sweep-chart");
  if (!box) return;
  let width = 0, hl = -1;
  const series = [
    { key: "Oracle", label: "Oracle", col: "--s-oracle", ring: true },
    { key: "PGFC", label: "PGFC", col: "--s-pgfc" },
    { key: "PGBC", label: "PGBC", col: "--s-pgbc" },
    { key: "Noise", label: "Noise", col: "--s-noise" },
  ].map((s) => ({ ...s, vals: DATA.sweep.map((p) => p[s.key]) }));
  const draw = () => width && lineChart(box, width, {
    xs: DATA.sweep.map((p) => p.c.toFixed(2)), series, yDomain: [0, 35], height: 260, endLabels: true, highlight: hl,
    label: "Average accuracy versus channel information c", xTitle: "c = 1 \u2212 \u03c1\u2080 \u2212 \u03c1\u2081  (more noise \u2192)",
    tipTitle: (i) => `\u03c1\u2080=${DATA.sweep[i].rho0}, \u03c1\u2081=${DATA.sweep[i].rho1} (c=${DATA.sweep[i].c})`,
  });
  onResize(box, (w) => { width = w; draw(); });
  subscribe((s) => {
    const i = DATA.sweep.findIndex((p) => Math.abs(p.rho0 - s.rho0) < 1e-6 && Math.abs(p.rho1 - s.rho1) < 1e-6);
    if (i !== hl) { hl = i; draw(); }
  });
}

function initRollouts() {
  const box = document.getElementById("rollout-chart");
  if (!box) return;
  const R = DATA.rollouts;
  const series = [
    { label: "Oracle", col: "--s-oracle", ring: true, vals: R.Oracle },
    { label: "PGFC", col: "--s-pgfc", vals: R.PGFC },
    { label: "PGBC", col: "--s-pgbc", vals: R.PGBC },
    { label: "Noise", col: "--s-noise", vals: R.Noise },
  ];
  onResize(box, (w) => lineChart(box, w, {
    xs: R.K.map((k) => `K = ${k}`), series, yDomain: [20, 36], height: 240, endLabels: true,
    label: "Average accuracy versus rollouts per prompt", xTitle: "rollouts per prompt (Qwen2.5-Math-1.5B)",
  }));
}

function initVariance() {
  const box = document.getElementById("variance-chart");
  if (!box) return;
  const V = DATA.variance;
  const meths = [["Noise", "--s-noise"], ["PGBC", "--s-pgbc"], ["PGFC", "--s-pgfc"]];
  const groups = [
    [0, "Var(advantage | truly wrong)"], [1, "Var(advantage | truly correct)"], [2, "Gradient covariance trace (\u00d7 Noise)"], [3, "Gradient-norm CV"],
  ];
  onResize(box, (width) => {
    const rowH = 17, gH = 3 * rowH + 30, H = groups.length * gH;
    const svg = svgRoot(box, width, H, "Measured variance statistics");
    const labelW = 56;
    groups.forEach(([gi, title], g) => {
      const top = g * gH;
      el("text", { x: 0, y: top + 13, class: "lbl-strong", text: title, style: { fontSize: "12px" } }, svg);
      const maxV = Math.max(...meths.map(([k]) => V[k][gi]));
      const x = linear(0, maxV, labelW, width - 48);
      meths.forEach(([k, col], j) => {
        const yy = top + 20 + j * rowH, v = V[k][gi];
        el("text", { x: 0, y: yy + 11, class: "num", text: k }, svg);
        el("rect", { x: labelW, y: yy + 2, width: Math.max(2, x(v) - labelW), height: 11, rx: 2, style: { fill: `var(${col})` } }, svg);
        el("text", { x: x(v) + 6, y: yy + 11, class: "num", text: gi === 2 ? `${v.toFixed(3)}\u00d7` : v.toFixed(3), style: { fill: "var(--ink)" } }, svg);
        const hit = el("rect", { x: 0, y: yy, width, height: rowH, class: "hit" }, svg);
        hover(hit, () => `<div class="tt-h">${title}</div>` + rowHTML(col, k, v.toFixed(3)));
      });
    });
  });
}

function initAppealsTable() {
  const box = document.getElementById("appeals-table");
  if (!box) return;
  const rows = DATA.appeals;
  box.innerHTML = `<table class="data"><thead><tr><th>Method</th><th>Avg pass@1</th><th>Avg pass@8</th><th>Appeal rate</th><th>Flip rate</th><th>TinyV calls</th></tr></thead><tbody>${rows
    .map((r) => `<tr class="${r.method.includes("PGFC") ? "ours" : ""}"><td>${r.method}</td><td class="${r.p1[0] === Math.max(...rows.map((q) => q.p1[0])) ? "best" : ""}">${r.p1[0].toFixed(1)} <span class="sd">± ${r.p1[1].toFixed(1)}</span></td><td class="${r.p8[0] === Math.max(...rows.map((q) => q.p8[0])) ? "best" : ""}">${r.p8[0].toFixed(1)} <span class="sd">± ${r.p8[1].toFixed(1)}</span></td><td>${(r.appeal * 100).toFixed(1)}%</td><td>${(r.flip * 100).toFixed(1)}%</td><td>${r.calls.toLocaleString("en-US")}</td></tr>`)
    .join("")}</tbody></table>`;
}


/* ---------------- ICLR 2027 additions: matched ablations and independent re-grading ---------------- */

function initAblation() {
  const box = document.getElementById("ablation-chart");
  if (!box) return;
  const rows = DATA.ablation;
  const colOf = (r) => (r.ours === "PGFC" ? "--s-pgfc" : r.ours === "PGBC" ? "--s-pgbc" : r.ref ? "--s-oracle" : r.group === "base" ? "--s-base" : "--s-noise");
  onResize(box, (width) => {
    const narrow = width < 560;
    const labelW = narrow ? 150 : 270, rowH = 24, gapH = 22;
    let y = 6;
    const layout = [];
    let prevGroup = null;
    for (const r of rows) {
      if (r.group !== prevGroup) { if (r.group !== "base") { layout.push({ head: r.group, y: y + 14 }); y += gapH; } prevGroup = r.group; }
      layout.push({ r, y }); y += rowH;
    }
    const H = y + 24;
    const svg = svgRoot(box, width, H, "Matched advantage-construction ablations: average pass@1");
    const x = linear(0, 35, labelW, width - 48);
    for (const t of [0, 10, 20, 30]) {
      el("line", { x1: x(t), x2: x(t), y1: 0, y2: H - 20, style: { stroke: t ? "var(--grid)" : "var(--axis)" } }, svg);
      el("text", { x: x(t), y: H - 6, "text-anchor": "middle", class: "num", text: t }, svg);
    }
    const oracle = rows.find((r) => r.label === "Oracle GRPO").v[0];
    el("line", { x1: x(oracle), x2: x(oracle), y1: 0, y2: H - 20, style: { stroke: "var(--s-oracle)", strokeWidth: 1 } }, svg);
    el("text", { x: x(oracle) + 5, y: 14, class: "num", text: "Oracle GRPO", style: { fill: "var(--ink-2)" } }, svg);
    for (const L of layout) {
      if (L.head) { el("text", { x: 0, y: L.y, class: "num", text: L.head === "ours" ? "ours" : L.head, style: { fill: "var(--ink-3)", textTransform: "uppercase", letterSpacing: ".05em" } }, svg); continue; }
      const r = L.r, col = colOf(r);
      const lab = narrow ? r.label.replace("REINFORCE, ", "REINF., ").replace(" reward-mean", "").replace("fixed baseline ", "") : r.label;
      el("text", { x: 0, y: L.y + 15, class: r.ours ? "lbl-strong" : "lbl", text: lab }, svg);
      el("rect", { x: x(0), y: L.y + 5, width: Math.max(2, x(r.v[0]) - x(0)), height: 13, rx: 2, style: { fill: `var(${col})`, opacity: r.ref ? 0.55 : 1 } }, svg);
      el("line", { x1: x(r.v[0] - r.v[1]), x2: x(r.v[0] + r.v[1]), y1: L.y + 11.5, y2: L.y + 11.5, style: { stroke: "var(--ink)", strokeWidth: 1, opacity: 0.55 } }, svg);
      el("text", { x: x(r.v[0] + r.v[1]) + 6, y: L.y + 16, class: "num", text: r.v[0].toFixed(1), style: { fill: "var(--ink)" } }, svg);
      const hit = el("rect", { x: 0, y: L.y, width, height: rowH, class: "hit", tabindex: 0 }, svg);
      hover(hit, () => `<div class="tt-h">${r.label}</div><div class="small">coefficient ${tx(r.coef)}</div>` + rowHTML(col, "avg pass@1", r.v[0].toFixed(1), r.v[1]));
    }
  });
}

function initRegrade() {
  const box = document.getElementById("regrade-chart");
  if (!box) return;
  const rows = DATA.regrade;
  const colOf = (r) => ({ Noise: "--s-noise", PGBC: "--s-pgbc", PGFC: "--s-pgfc", Rule: "--s-rule", Appeals: "--s-appeals", "Appeals+PGFC": "--s-pgfc", "LLM-as-Judge": "--s-judge" })[r.row];
  onResize(box, (width) => {
    const narrow = width < 560;
    const labelW = narrow ? 118 : 190, rowH = 26, headH = 22;
    let y = 22;
    const layout = []; let prev = null;
    for (const r of rows) {
      const g = `${r.model} \u00b7 ${r.setting === "synthetic" ? "synthetic noise" : "real verifier noise"}`;
      if (g !== prev) { layout.push({ head: g, y: y + 12 }); y += headH; prev = g; }
      layout.push({ r, y }); y += rowH;
    }
    const H = y + 26;
    const svg = svgRoot(box, width, H, "Six-benchmark average under rule grading and under an independent grader");
    const x = linear(5, 40, labelW, width - 56);
    for (const t of [10, 20, 30, 40]) {
      el("line", { x1: x(t), x2: x(t), y1: 16, y2: H - 20, style: { stroke: "var(--grid)" } }, svg);
      el("text", { x: x(t), y: H - 6, "text-anchor": "middle", class: "num", text: t }, svg);
    }
    // key
    el("circle", { cx: labelW + 6, cy: 8, r: 4.5, style: { fill: "var(--surface)", stroke: "var(--ink-2)", strokeWidth: 1.8 } }, svg);
    el("text", { x: labelW + 15, y: 12, class: "num", text: "rule grading" }, svg);
    el("circle", { cx: labelW + 110, cy: 8, r: 5, style: { fill: "var(--ink-2)" } }, svg);
    el("text", { x: labelW + 119, y: 12, class: "num", text: "independent grader" }, svg);
    for (const L of layout) {
      if (L.head) { el("text", { x: 0, y: L.y, class: "num", text: L.head, style: { fill: "var(--ink-3)" } }, svg); continue; }
      const r = L.r, col = colOf(r), cy = L.y + 13;
      el("text", { x: 0, y: cy + 4, class: r.row.includes("PG") ? "lbl-strong" : "lbl", text: r.row }, svg);
      el("line", { x1: x(r.rule), x2: x(r.ind), y1: cy, y2: cy, style: { stroke: `var(${col})`, strokeWidth: 3, opacity: 0.45, strokeLinecap: "round" } }, svg);
      el("circle", { cx: x(r.rule), cy, r: 5, style: { fill: "var(--surface)", stroke: `var(${col})`, strokeWidth: 2 } }, svg);
      el("circle", { cx: x(r.ind), cy, r: 5.5, style: { fill: `var(${col})`, stroke: "var(--surface)", strokeWidth: 1.5 } }, svg);
      el("text", { x: x(r.ind) + 10, y: cy + 4, class: "num", text: `${r.ind.toFixed(1)} (+${(r.ind - r.rule).toFixed(1)})`, style: { fill: "var(--ink-2)" } }, svg);
      const hit = el("rect", { x: 0, y: L.y, width, height: rowH, class: "hit", tabindex: 0 }, svg);
      hover(hit, () => `<div class="tt-h">${r.row} \u00b7 ${r.model}</div>` + rowHTML(col, "rule grading", r.rule.toFixed(1)) + rowHTML(col, "independent grader", r.ind.toFixed(1)));
    }
  });
}
