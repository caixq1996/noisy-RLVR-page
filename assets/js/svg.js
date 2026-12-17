// Tiny SVG + scale helpers. Colors are CSS variables, so charts follow the theme without redraws.
export const NS = "http://www.w3.org/2000/svg";

export function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === "text") n.textContent = v;
    else if (k === "style" && typeof v === "object") Object.assign(n.style, v);
    else n.setAttribute(k, v);
  }
  if (parent) parent.appendChild(n);
  return n;
}

export function svgRoot(container, width, height, label) {
  container.innerHTML = "";
  const s = el("svg", { class: "chart", width, height, viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": label || "" });
  container.appendChild(s);
  return s;
}

export function linear(d0, d1, r0, r1) {
  const f = (v) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);
  f.invert = (px) => d0 + ((px - r0) / (r1 - r0 || 1)) * (d1 - d0);
  f.domain = [d0, d1];
  f.range = [r0, r1];
  return f;
}

export function niceStep(span, count) {
  const raw = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

export function ticks(lo, hi, count = 5) {
  const step = niceStep(hi - lo, count);
  const out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

export function niceMax(v, count = 5) { const s = niceStep(v, count); return Math.ceil(v / s - 1e-9) * s; }

export const color = (cssVar) => `var(${cssVar})`;

// Re-render on container width change (debounced to the next frame).
export function onResize(node, fn) {
  let w = 0, raf = 0;
  const ro = new ResizeObserver((entries) => {
    const nw = Math.round(entries[0].contentRect.width);
    if (nw === w || nw === 0) return;
    w = nw; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => fn(nw));
  });
  ro.observe(node);
}
