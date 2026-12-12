// Gatilhos › Notas: quadro de notas do estudo das sessões (data/lab-notes.json, gravado pelo robô do fechamento).
// Só direcionamento em linguagem direta; regras e status em assets/lab-notes.js.
import { esc } from "./format.js";
import { fetchJSON } from "./net.js";
import { hooks } from "./state.js";
import { STATUS } from "./lab-notes.js";

const box = { data: null, loading: null, err: null };
const CHIP = { ok: "buy", up: "wait", obs: "", no: "sell" };
const dBR = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");

function load() {
  if (box.data || box.loading) return;
  box.loading = fetchJSON(`data/lab-notes.json?t=${Date.now()}`)
    .then((d) => (box.data = d))
    .catch((e) => (box.err = e.message || String(e)))
    .finally(() => {
      box.loading = null;
      hooks.render();
    });
}

/** Frase do "direcionamento agora": hipóteses confirmadas/se confirmando, mais fortes primeiro. */
export function guideNow(hyps) {
  const order = { ok: 0, up: 1, obs: 2, no: 3 };
  return [...(hyps || [])]
    .filter((h) => h.st === "ok" || h.st === "up")
    .sort((a, b) => order[a.st] - order[b.st]);
}

export function viewLabNotes() {
  load();
  const d = box.data;
  if (!d) return `<section class="card"><h2>Notas do laboratório</h2><p class="muted">${box.err ? `Notas indisponíveis (${esc(box.err)}).` : "Carregando as notas…"}</p></section>`; // prettier-ignore
  const now = guideNow(d.hyps);
  const guide = now.length
    ? `<ol class="ln-guide">${now.map((h) => `<li><b>${esc(h.guide)}</b> <span class="muted">(${h.id} · ${STATUS[h.st]})</span></li>`).join("")}</ol>` // prettier-ignore
    : `<p>Nada se confirmou ainda: opere como antes, sem dar peso a estes sinais.</p>`;
  const hyps = d.hyps
    .map(
      (h) =>
        `<li class="ln-hyp"><span class="tag ${CHIP[h.st]}">${STATUS[h.st]}</span> <b>${h.id}. ${esc(h.title)}</b><br><span class="muted">Hoje: ${esc(h.now)}.</span><br>→ ${esc(h.guide)}</li>`,
    )
    .join("");
  const li = (n) =>
    `<li><span class="muted">${dBR(n.d)}</span> <b>${esc(n.t)}</b><br>${esc(n.x)}</li>`;
  const all = [...d.notes].reverse();
  const older = all.slice(3);
  const notes = all.slice(0, 3).map(li).join("");
  return `<section class="card"><h2>Direcionamento agora</h2><p class="muted">Estudo das sessões (pré, pós, noite × pregão) com ${d.n} pregões, ${dBR(d.from)} a ${dBR(d.to)}. Atualizado sozinho a cada fechamento; nota nova entra quando uma hipótese muda de status.</p>${guide}</section>
<section class="card"><h2>Hipóteses em teste</h2><p class="muted">Regras de confirmação registradas em 08/12/2026 e fixas. Veredito formal a partir de 60 pregões; amostra cheia em 100 (~fim de fev/2027).</p><ul class="ln-list">${hyps}</ul></section>
<section class="card"><h2>Notas</h2><ul class="ln-list">${notes}</ul>${older.length ? `<details class="ln-old"><summary>Histórico: mais ${older.length} nota(s)</summary><ul class="ln-list">${older.map(li).join("")}</ul></details>` : ""}<p class="muted">Material educacional, modo sombra: não gera ordem nem aviso e não é recomendação de investimento.</p></section>`;
}
