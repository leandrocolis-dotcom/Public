import { describe, it, expect, afterEach } from "vitest";
import { plainNum, setDecimalSep } from "../assets/format.js";

describe("plainNum: número para colar em outro sistema", () => {
  afterEach(() => setDecimalSep(","));
  it("sem separador de milhar, sem zeros à direita", () => {
    setDecimalSep(".");
    expect(plainNum(1234, 6)).toBe("1234");
    expect(plainNum(1234.5, 4)).toBe("1234.5");
    expect(plainNum(12.345678, 4)).toBe("12.3457");
    expect(plainNum(0.1 + 0.2, 4)).toBe("0.3");
  });
  it("segue o separador decimal escolhido no app", () => {
    setDecimalSep(",");
    expect(plainNum(1234.5, 4)).toBe("1234,5");
  });
  it("vazio quando não é número", () => {
    expect(plainNum(undefined)).toBe("");
    expect(plainNum(NaN)).toBe("");
  });
});
