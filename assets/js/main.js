// Page shell: theme, math, scroll-spy, reveal, BibTeX copy, and the interactive modules.
import { bindControls } from "./state.js";
import { initStream } from "./stream.js";
import { initChannelLab } from "./channel-lab.js";
import { initBench } from "./bench.js";
import { initResults } from "./results.js";

const root = document.documentElement;

function theme() {
  const dark = () => root.getAttribute("data-theme") === "dark" || (!root.getAttribute("data-theme") && matchMedia("(prefers-color-scheme: dark)").matches);
  const label = () => document.querySelectorAll("[data-theme-label]").forEach((n) => { n.textContent = dark() ? "Light" : "Dark"; });
  document.querySelectorAll("[data-theme-toggle]").forEach((b) => b.addEventListener("click", () => {
    const next = dark() ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("nrlvr-theme", next); } catch (e) {}
    label();
    document.dispatchEvent(new Event("themechange"));
  }));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { label(); document.dispatchEvent(new Event("themechange")); });
  label();
}

function math() {
  if (!window.renderMathInElement) return;
  window.renderMathInElement(document.body, {
    delimiters: [{ left: "$$", right: "$$", display: true }, { left: "\\(", right: "\\)", display: false }],
    ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code", "svg"],
    throwOnError: false,
  });
}

function spy() {
  const links = [...document.querySelectorAll("nav[data-spy] a")];
  const ids = [...new Set(links.map((a) => a.getAttribute("href").slice(1)))];
  const sections = ids.map((id) => document.getElementById(id)).filter(Boolean);
  const setActive = (id) => links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + id));
  let prev;
  const onScroll = () => {
    const y = window.scrollY + window.innerHeight * 0.3;
    let cur = null;
    for (const s of sections) if (s.offsetTop <= y) cur = s.id;
    if (cur === prev) return;
    prev = cur;
    setActive(cur);
    // keep the active chip visible in the narrow top bar without touching the page scroll
    const top = document.querySelector(".topbar nav a.active");
    const nav = top && top.parentElement;
    if (nav && nav.scrollWidth > nav.clientWidth) nav.scrollLeft += top.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - top.offsetWidth) / 2;
  };
  let t = 0;
  window.addEventListener("scroll", () => { cancelAnimationFrame(t); t = requestAnimationFrame(onScroll); }, { passive: true });
  onScroll();
}

function reveal() {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".reveal").forEach((n) => io.observe(n));
}

function bib() {
  const btn = document.getElementById("copy-bib");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    const text = document.getElementById("bibtex").textContent;
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const r = document.createRange(); r.selectNodeContents(document.getElementById("bibtex"));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand("copy"); s.removeAllRanges();
    }
    const span = btn.querySelector("span"); span.textContent = "Copied"; setTimeout(() => { span.textContent = "Copy"; }, 1600);
  });
}

function safe(fn, name) { try { fn(); } catch (e) { console.error(`[${name}]`, e); } }

safe(theme, "theme");
safe(math, "math");
safe(bindControls, "controls");
safe(initStream, "stream");
safe(initChannelLab, "channel");
safe(initBench, "bench");
safe(initResults, "results");
safe(spy, "spy");
safe(reveal, "reveal");
safe(bib, "bib");
