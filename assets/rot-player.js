// Fluxo › Rotação relativa: ▶ Play (estado da animação, laço de quadros, botão, barra e relógio).
// Extraído de flow-view.js; o gráfico em curso se registra por setRotCur.
import { playStart, playStep } from "./rot-intraday.js";

// animação: play (quadro f na linha do tempo; null = completo) e transição entre janelas
export const rotAnim = { key: null, f: null, playing: false, last: 0, raf: 0 };
/** ▶ Play da rotação em curso (o redesenho por cotação nova espera o play terminar). */
export const rotPlaying = () => rotAnim.playing;
let rotCur = null; // gráfico atual: { chart, apply, timeline }
export const setRotCur = (c) => (rotCur = c);

function playLoop(now) {
  rotAnim.raf = 0;
  if (!rotAnim.playing || !rotCur) return;
  if (!rotCur.chart.ctx || !document.getElementById("rotChart")) {
    rotAnim.playing = false; // saiu da aba: o gráfico já não existe
    return;
  }
  const L = rotCur.timeline.length;
  // velocidade do player (−1x volta no tempo; 0,5x, 1x, 2x para frente)
  const st = playStep(rotAnim.f, L, (now - rotAnim.last) / 1000, rotAnim.speed ?? 1);
  rotAnim.last = now;
  rotAnim.f = st.f;
  rotAnim.playing = st.playing;
  rotCur.apply(rotAnim.f);
  if (rotAnim.playing) rotAnim.raf = requestAnimationFrame(playLoop);
}

/** Relógio do player: "Agora · rótulo" no quadro completo, senão "rótulo · n/L". keys: momento → rótulo. */
export function playerTime(f, timeline, keys) {
  const L = timeline.length;
  if (!L) return "";
  if (f == null) return `Agora · ${keys.get(timeline.at(-1)) ?? ""}`;
  return `${keys.get(timeline[Math.min(L - 1, Math.round(f))]) ?? ""} · ${Math.round(f) + 1}/${L}`;
}

/** Liga botão ▶/⏸ e barra ao gráfico em curso; se já tocava (gráfico refeito por cotação nova), o laço segue. */
export function bindPlayer({ btn, scrub, L, syncPlay }) {
  if (btn)
    btn.onclick = () => {
      if (rotAnim.playing) {
        rotAnim.playing = false;
        syncPlay(rotAnim.f);
        return;
      }
      if (L < 2) return;
      rotAnim.f = playStart(rotAnim.f, L, rotAnim.speed ?? 1);
      rotAnim.playing = true;
      rotAnim.last = performance.now();
      rotCur.apply(rotAnim.f);
      if (!rotAnim.raf) rotAnim.raf = requestAnimationFrame(playLoop);
    };
  if (scrub)
    scrub.oninput = () => {
      rotAnim.playing = false;
      const v = Number(scrub.value);
      rotAnim.f = v >= 1000 || L < 2 ? null : (v / 1000) * (L - 1);
      rotCur.apply(rotAnim.f);
    };
  if (rotAnim.playing && !rotAnim.raf) {
    rotAnim.last = performance.now();
    rotAnim.raf = requestAnimationFrame(playLoop);
  }
}
