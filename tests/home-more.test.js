import { describe, it, expect } from "vitest";
import { foldParts, moreOpen } from "../assets/home-view.js";

describe("Início: gavetas", () => {
  it("moreOpen respeita prefs e cai na largura", () => {
    expect(moreOpen({ homeMore: false }, true)).toBe(false);
    expect(moreOpen({ homeMore: true }, false)).toBe(true);
    expect(moreOpen({}, true)).toBe(true);
    expect(moreOpen({}, false)).toBe(false);
  });
  it("foldParts recolhe a coluna dos módulos", () => {
    const h = `<details><summary>x</summary><div class="hm-dcol"><div class="hm-dg">a</div>\n    </div><span>b</span></details>`;
    const out = foldParts(h);
    expect(out).toContain('<details class="hm-dmods">');
    expect(out).toMatch(/<\/div><\/details><span>b<\/span>/);
    expect(foldParts("<p>sem</p>")).toBe("<p>sem</p>");
  });
});
