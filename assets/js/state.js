// Shared noise state: the hero stream and both labs read and write it.
const listeners = new Set();
export const state = { rho0: 0.10, rho1: 0.20, p: 0.50 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r2 = (v) => Math.round(v * 100) / 100;

export function setState(patch, source) {
  if ("rho0" in patch) patch.rho0 = r2(clamp(+patch.rho0, 0, 0.95));
  if ("rho1" in patch) patch.rho1 = r2(clamp(+patch.rho1, 0, 0.95));
  if ("p" in patch) patch.p = r2(clamp(+patch.p, 0, 1));
  let changed = false;
  for (const k in patch) if (state[k] !== patch[k]) { state[k] = patch[k]; changed = true; }
  if (changed) listeners.forEach((f) => f(state, source));
}

export function subscribe(fn) { listeners.add(fn); fn(state, "init"); return () => listeners.delete(fn); }

export const cOf = (s = state) => r2(1 - s.rho0 - s.rho1);
export const fmt = (v, d = 2) => (Object.is(v, -0) ? 0 : v).toFixed(d).replace("-", "\u2212");

// Wire every <input data-bind="key"> and <output data-out="key"> on the page.
export function bindControls(root = document) {
  const inputs = root.querySelectorAll("input[data-bind]");
  inputs.forEach((inp) => {
    const key = inp.dataset.bind;
    inp.addEventListener("input", () => setState({ [key]: parseFloat(inp.value) }, inp));
  });
  subscribe((s) => {
    inputs.forEach((inp) => { const v = s[inp.dataset.bind]; if (document.activeElement !== inp || +inp.value !== v) inp.value = v; });
    root.querySelectorAll("output[data-out]").forEach((o) => { o.textContent = fmt(s[o.dataset.out]); });
  });
}

// KaTeX for small labels built in JS (falls back to the raw string if KaTeX did not load).
export const tx = (s) => (window.katex ? window.katex.renderToString(s, { throwOnError: false }) : s);
export const ICON_OK = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7"/></svg>';
export const ICON_NO = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
