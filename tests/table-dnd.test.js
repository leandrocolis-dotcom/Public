// Tabela customizável: contas puras (ordem, mover, ordenar, ciclo do clique) e o gesto de arrastar com o
// mouse num DOM mínimo de mentira (o vitest roda em node, sem jsdom).
import { describe, expect, it, vi } from "vitest";
import {
  dndBusy,
  initTableDnd,
  manualOrder,
  moveItem,
  nextSort,
  orderCols,
  sortRows,
} from "../assets/table-dnd.js";

describe("orderCols / manualOrder", () => {
  it("segue a ordem salva, ignora ids que sumiram e põe os novos no fim", () => {
    expect(orderCols(["a", "b", "c", "d"], ["c", "x", "a"])).toEqual(["c", "a", "b", "d"]);
    expect(orderCols(["a", "b"], null)).toEqual(["a", "b"]);
    expect(orderCols(["a", "b"], ["b", "b", "a"])).toEqual(["b", "a"]);
    expect(manualOrder(["r1", "r2", "r3"], ["r3"])).toEqual(["r3", "r1", "r2"]);
  });
});

describe("moveItem", () => {
  const L = ["a", "b", "c", "d"];
  it("antes e depois do alvo", () => {
    expect(moveItem(L, "d", "b")).toEqual(["a", "d", "b", "c"]);
    expect(moveItem(L, "a", "c", true)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(L, "a", "d", true)).toEqual(["b", "c", "d", "a"]);
  });
  it("ids iguais ou inexistentes devolvem cópia igual", () => {
    for (const r of [moveItem(L, "a", "a"), moveItem(L, "x", "a"), moveItem(L, "a", "x")]) {
      expect(r).toEqual(L);
      expect(r).not.toBe(L);
    }
  });
});

describe("sortRows", () => {
  const rows = [
    { s: "b", v: 2 },
    { s: "a", v: null },
    { s: "c", v: 5 },
    { s: "d", v: NaN },
    { s: "e", v: 2 },
    { s: "f", v: undefined },
  ];
  it("sem valor sempre no fim, nas duas direções, e estável nos empates", () => {
    expect(sortRows(rows, (r) => r.v).map((r) => r.s)).toEqual(["c", "b", "e", "a", "d", "f"]);
    expect(sortRows(rows, (r) => r.v, "asc").map((r) => r.s)).toEqual([
      "b",
      "e",
      "c",
      "a",
      "d",
      "f",
    ]);
  });
  it("texto em pt-BR (acento junto da letra) e não muda a lista original", () => {
    const t = [{ n: "Óleo" }, { n: "abacate" }, { n: "Zebra" }, { n: "ácido" }];
    expect(sortRows(t, (r) => r.n, "asc").map((r) => r.n)).toEqual([
      "abacate",
      "ácido",
      "Óleo",
      "Zebra",
    ]);
    expect(t[0].n).toBe("Óleo");
  });
});

describe("nextSort", () => {
  it("ciclo: maior primeiro → menor primeiro → ordem manual", () => {
    expect(nextSort(null, "p")).toEqual({ key: "p", dir: "desc" });
    expect(nextSort({ key: "q", dir: "asc" }, "p")).toEqual({ key: "p", dir: "desc" });
    expect(nextSort({ key: "p", dir: "desc" }, "p")).toEqual({ key: "p", dir: "asc" });
    expect(nextSort({ key: "p", dir: "asc" }, "p")).toEqual({ key: "manual", dir: "asc" });
  });
});

// ---------- DOM mínimo ----------

function matchOne(el, s) {
  const m = /^([a-z]*)((?:\[[^\]]+\])*)$/.exec(s);
  if (!m) throw new Error(`seletor não suportado: ${s}`);
  if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
  return [...m[2].matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)].every(([, n, v]) =>
    v == null ? n in el.attrs : el.attrs[n] === v,
  );
}

class El {
  constructor(tag, attrs = {}, kids = []) {
    this.tagName = tag.toUpperCase();
    this.attrs = { ...attrs };
    this.children = [];
    this.parentElement = null;
    this.cls = new Set();
    this.classList = {
      add: (...c) => c.forEach((x) => this.cls.add(x)),
      remove: (...c) => c.forEach((x) => this.cls.delete(x)),
      contains: (c) => this.cls.has(c),
    };
    this.rect = { left: -1, top: -1, width: 0, height: 0 };
    this.textContent = attrs.text ?? "";
    kids.forEach((k) => this.append(k));
  }
  append(k) {
    k.parentElement = this;
    this.children.push(k);
  }
  getAttribute(n) {
    return n in this.attrs ? this.attrs[n] : null;
  }
  matches(sel) {
    return sel.split(",").some((s) => matchOne(this, s.trim()));
  }
  closest(sel) {
    for (let e = this; e; e = e.parentElement) if (e.matches(sel)) return e;
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (e) =>
      e.children.forEach((c) => {
        if (c.matches(sel)) out.push(c);
        walk(c);
      });
    walk(this);
    return out;
  }
  getBoundingClientRect() {
    const r = this.rect;
    return { ...r, right: r.left + r.width, bottom: r.top + r.height };
  }
}

/** Tabela 3 colunas × 3 linhas; linha i ocupa y 20(i+1)..20(i+2), coluna j ocupa x 100j..100(j+1). */
function montar() {
  const ids = ["A", "B", "C"];
  const cols = ["sym", "px", "pct"];
  const head = new El(
    "tr",
    {},
    cols.map((c) => new El("th", { "data-col-id": c, "data-sort": c, text: c })),
  );
  const rows = ids.map(
    (id) =>
      new El("tr", { "data-row-id": id }, [
        new El("td", {}, [new El("span", { class: "dnd-grip", "data-dnd-row": "" })]),
        new El("td"),
        new El("td", {}, [new El("button")]),
      ]),
  );
  [head, ...rows].forEach((tr, i) => {
    tr.rect = { left: 0, top: 20 * i, width: 300, height: 20 };
    tr.children.forEach((c, j) => {
      c.rect = { left: 100 * j, top: 20 * i, width: 100, height: 20 };
      c.children.forEach((k) => (k.rect = { left: 100 * j, top: 20 * i, width: 20, height: 20 }));
    });
  });
  const table = new El("table", { "data-dnd": "ifr" }, [
    new El("thead", {}, [head]),
    new El("tbody", {}, rows),
  ]);
  const body = new El("body", {}, [table]);
  const ls = {};
  const doc = {
    body,
    addEventListener: (t, fn) => (ls[t] ??= []).push(fn),
    dispatchEvent: (ev) => (ls[ev.type] ?? []).forEach((fn) => fn(ev)),
    querySelectorAll: (s) => body.querySelectorAll(s),
    elementFromPoint(x, y) {
      let hit = null;
      const walk = (e) =>
        e.children.forEach((c) => {
          const r = c.getBoundingClientRect();
          if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) hit = c;
          walk(c);
        });
      walk(body);
      return hit;
    },
  };
  const fire = (type, props = {}) => {
    const ev = {
      type,
      button: 0,
      pointerType: "mouse",
      pointerId: 1,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      stopImmediatePropagation: vi.fn(),
      ...props,
    };
    (ls[type] ?? []).forEach((fn) => fn(ev));
    return ev;
  };
  const drops = [];
  doc.addEventListener("tabledrop", (e) => drops.push(e.detail));
  return { doc, fire, drops, head, rows, ls };
}

describe("initTableDnd (mouse)", () => {
  it("arrasta a linha C para antes da A e o clique seguinte é suprimido", () => {
    const { doc, fire, drops, rows } = montar();
    initTableDnd(doc);
    initTableDnd(doc); // idempotente
    const grip = rows[2].children[0].children[0];
    fire("pointerdown", { target: grip, clientX: 5, clientY: 65 });
    fire("pointermove", { clientX: 6, clientY: 63 }); // < 6 px: ainda não arrasta
    expect(dndBusy()).toBe(false);
    fire("pointermove", { clientX: 150, clientY: 25 }); // metade de cima da linha A
    expect(dndBusy()).toBe(true);
    expect(rows[2].cls.has("dnd-dragging")).toBe(true);
    expect(rows[0].cls.has("dnd-before")).toBe(true);
    expect(doc.body.cls.has("dnd-active")).toBe(true);
    fire("pointerup", { clientX: 150, clientY: 25 });
    expect(dndBusy()).toBe(false);
    expect(drops).toEqual([
      { table: "ifr", kind: "row", from: "C", to: "A", after: false, order: ["C", "A", "B"] },
    ]);
    expect(rows[0].cls.size + rows[2].cls.size + doc.body.cls.size).toBe(0);
    const click = fire("click");
    expect(click.preventDefault).toHaveBeenCalled();
    expect(fire("click").preventDefault).not.toHaveBeenCalled();
  });

  it("arrasta a coluna sym para depois de pct, marcando as células da coluna alvo", () => {
    const { doc, fire, drops, head, rows } = montar();
    initTableDnd(doc);
    fire("pointerdown", { target: head.children[0], clientX: 50, clientY: 10 });
    fire("pointermove", { clientX: 280, clientY: 50 }); // sobre um td da coluna pct, metade direita
    expect(head.children[2].cls.has("dnd-after")).toBe(true);
    expect(rows[1].children[2].cls.has("dnd-after")).toBe(true);
    expect(rows[1].children[0].cls.has("dnd-dragging")).toBe(true);
    fire("pointerup");
    expect(drops.at(-1)).toEqual({
      table: "ifr",
      kind: "col",
      from: "sym",
      to: "pct",
      after: true,
      order: ["px", "pct", "sym"],
    });
    expect(rows[1].children[2].cls.size + rows[1].children[0].cls.size).toBe(0);
    fire("click");
  });

  it("Esc, soltar fora e início em botão/sem alça não disparam o evento", () => {
    const { fire, drops, rows, doc } = montar();
    initTableDnd(doc);
    const grip = rows[0].children[0].children[0];
    fire("pointerdown", { target: grip, clientX: 5, clientY: 25 });
    fire("pointermove", { clientX: 150, clientY: 55 });
    fire("keydown", { key: "Escape" });
    fire("pointerup");
    expect(dndBusy()).toBe(false);
    expect(rows[1].cls.size).toBe(0);
    fire("click");
    fire("pointerdown", { target: grip, clientX: 5, clientY: 25 });
    fire("pointermove", { clientX: 500, clientY: 500 }); // fora da tabela
    fire("pointerup");
    fire("click");
    fire("pointerdown", { target: rows[0].children[2].children[0], clientX: 210, clientY: 25 });
    fire("pointermove", { clientX: 150, clientY: 55 });
    expect(dndBusy()).toBe(false);
    fire("pointerup");
    fire("pointerdown", { target: rows[0].children[1], clientX: 150, clientY: 25 });
    fire("pointermove", { clientX: 150, clientY: 55 });
    expect(dndBusy()).toBe(false);
    fire("pointerup");
    expect(drops).toEqual([]);
  });
});
