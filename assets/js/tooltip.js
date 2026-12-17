// One floating tooltip for every chart on the page.
const tip = () => document.getElementById("tooltip");

export function showTip(html, evt) {
  const t = tip(); if (!t) return;
  t.innerHTML = html;
  t.classList.add("on");
  moveTip(evt);
}

export function moveTip(evt) {
  const t = tip(); if (!t || !evt) return;
  const pad = 14, w = t.offsetWidth, h = t.offsetHeight;
  let x = evt.clientX + pad, y = evt.clientY + pad;
  if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
  if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
  t.style.left = Math.max(8, x) + "px";
  t.style.top = Math.max(8, y) + "px";
}

export function hideTip() { const t = tip(); if (t) t.classList.remove("on"); }

export function rowHTML(colorVar, label, value, sd, dim) {
  const sdTxt = sd ? ` <span class="sd">± ${sd.toFixed(1)}</span>` : "";
  return `<div class="tt-r${dim ? " dim" : ""}"><i style="background:var(${colorVar})"></i><span>${label}</span><b>${value}${sdTxt}</b></div>`;
}

// Attach hover behaviour to an SVG hit target.
export function hover(node, htmlFn) {
  node.addEventListener("pointerenter", (e) => showTip(htmlFn(), e));
  node.addEventListener("pointermove", moveTip);
  node.addEventListener("pointerleave", hideTip);
  node.addEventListener("focus", () => { const r = node.getBoundingClientRect(); showTip(htmlFn(), { clientX: r.right, clientY: r.top }); });
  node.addEventListener("blur", hideTip);
}
