import { describe, expect, it } from "vitest";
import { exportedAt, parseBtgTrader } from "../assets/btg-trader.js";

// Mesmo formato do ExportCustodyPOS do BTG Trader, com valores inventados
const HEAD =
  "Ativo,Peso,Qtd Online,PM,PM Proventos,Preço atual,Proventos,DY On Cost,Recomendação,Preço Alvo BTG,Upside,Valor Investido,Volume,Res. Dia,Res. Dia(%),Res. Total,Res. Total(%),Res. Proventos,Res. Proventos(%),Qtd Inicial,Qtd(D+1),Qtd(D+2),Qtd liberada,Qtd. Bloq.,Qtd C. Aberta,Qtd C. Exec,Qtd V. Aberta,Qtd V. Exec";
const row = (sym, qty, pm, px) =>
  `${sym},%,${qty},${pm},0,${px},0,0,,0,0,${(qty * pm).toFixed(2)},${(qty * px).toFixed(2)},0,0,0,0,0,0,0,0,0,${qty},0,0,0,0,0`;
const FOOT =
  "\n\n\nOuvidoria BTG – 0800-000-0000 | Das 9h às 18h\nAdicional – ouvidoria@exemplo.com\n";
const CSV = "﻿" + [HEAD, row("QQQ", 10, 500, 510), row("TQQQ", 2.5, 80.1, 82), row("BRK.B", 1, 400, 410)].join("\r\n") + FOOT; // prettier-ignore

describe("BTG Trader (custódia em CSV)", () => {
  it("lê ativo, quantidade online, PM, preço e volume; para no rodapé", () => {
    const r = parseBtgTrader(CSV);
    expect(r.warnings).toEqual([]);
    expect(r.holdings).toEqual([
      { sym: "QQQ", qty: 10, avg: 500, invPrice: 510, invValue: 5100 },
      { sym: "TQQQ", qty: 2.5, avg: 80.1, invPrice: 82, invValue: 205 },
      { sym: "BRK.B", qty: 1, avg: 400, invPrice: 410, invValue: 410 },
    ]);
  });
  it("ignora quantidade zero e avisa repetidos e volume incoerente", () => {
    const bad = [HEAD, row("QQQ", 10, 500, 510), row("ZERO", 0, 10, 10), row("QQQ", 1, 1, 1)].join(
      "\n",
    );
    const r = parseBtgTrader(bad.replace(",5100.00,", ",9999.00,"));
    expect(r.holdings.map((h) => h.sym)).toEqual(["QQQ"]);
    expect(r.ignored).toEqual(["ZERO"]);
    expect(r.warnings.join(" ")).toMatch(/duas vezes/);
    expect(r.warnings.join(" ")).toMatch(/volume do arquivo/);
  });
  it("arquivo errado: sem cabeçalho, sem posições", () => {
    expect(parseBtgTrader("a,b,c\n1,2,3").holdings).toEqual([]);
    expect(parseBtgTrader("a,b,c\n1,2,3").warnings[0]).toMatch(/cabeçalho/);
  });
  it("separador ; com vírgula decimal", () => {
    const br = "Ativo;Qtd Online;PM;Preço atual;Volume\nSPY;1,5;700,10;710,00;1.065,00\n";
    expect(parseBtgTrader(br).holdings[0]).toEqual({ sym: "SPY", qty: 1.5, avg: 700.1, invPrice: 710, invValue: 1065 }); // prettier-ignore
  });
  it("data da exportação pelo nome do arquivo (Brasília)", () => {
    expect(exportedAt("ExportCustodyPOS-01-12-2026-09-52-43.csv")).toBe(
      "2026-12-01T09:52:43-03:00",
    );
    expect(exportedAt("outro.csv")).toBeNull();
  });
});
