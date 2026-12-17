// Lab: what one false positive does to an all-wrong GRPO group (Appendix L of the paper). Exact for K = 8.
import { subscribe, fmt, tx } from "./state.js";
import { DATA } from "./data.js";

const K = 8;

export function initStall() {
  const body = document.getElementById("stall-body");
  if (!body) return;
  // advantage of the single accepted answer, with the sample standard deviation (ddof = 1)
  const zFP = (1 - 1 / K) * Math.sqrt(K);
  const zRest = -(1 / K) * Math.sqrt(K);
  const E = DATA.energy;
  subscribe((s) => {
    const pAny = 1 - Math.pow(1 - s.rho0, K);
    const dots = Array.from({ length: K }, (_, i) => {
      const fp = i === 5;
      return `<div class="sdot ${fp ? "fp" : ""}"><span class="d">${fp ? 1 : 0}</span><span class="a">${fp ? "+" + fmt(zFP) : fmt(zRest)}</span></div>`;
    }).join("");
    body.innerHTML = `
      <div class="stall-grid">
        <div>
          <h4>A group of ${K} wrong answers, one accepted by mistake</h4>
          <div class="sdots">${dots}</div>
          <p class="note" style="margin:8px 0 0">Digit: the verifier’s reward. Below it: the GRPO advantage after z-scoring the group. With clean rewards all eight would be 0.</p>
          <div class="readouts">
            <div class="ro"><div class="k">all-wrong groups with ≥ 1 false positive at ${tx("\\rho_0=" + fmt(s.rho0))}</div><div class="v">${(pAny * 100).toFixed(1)}%</div><div class="s">${tx("1-(1-\\rho_0)^8")}</div></div>
            <div class="ro"><div class="k">advantage of the false positive</div><div class="v">+${fmt(zFP)}</div><div class="s">+${fmt(1 - 1 / K)} without standardization; 0 with clean rewards</div></div>
          </div>
        </div>
        <div>
          <h4>Measured on Qwen2.5-Math-1.5B (${tx("\\rho_0=0.1,\\ \\rho_1=0.2")})</h4>
          <div class="table-scroll"><table class="data">
            <thead><tr><th>${tx("\\textstyle\\sum_i a_i^2")} per group</th><th>Clean</th><th>Noise</th><th>Noise, no std</th></tr></thead>
            <tbody>
              <tr><td>all 8 wrong (no signal)</td><td>${E.calc.allWrong.clean.toFixed(1)}</td><td class="best">${E.calc.allWrong.noise.toFixed(1)}</td><td>${E.calc.allWrong.nostd.toFixed(1)}</td></tr>
              <tr><td>2 of 8 correct (informative)</td><td>${E.calc.informative.clean.toFixed(1)}</td><td>${E.calc.informative.noise.toFixed(1)}</td><td>${E.calc.informative.nostd.toFixed(1)}</td></tr>
            </tbody>
          </table></div>
          <p class="note" style="margin:6px 0 0">Expected sum of squared advantages per group under GRPO (Table 17).</p>
          <p class="stall-claim"><b>25.3%</b> of the update energy of uncorrected GRPO comes from all-wrong groups, and it ends at <b>20.4</b> average pass@1, level with the base model’s <b>20.3</b> (Tables 17–18).</p>
        </div>
      </div>`;
  });
}
