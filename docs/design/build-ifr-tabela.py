# Gera docs/design/ifr-tabela-canvas.png ("Fileira de Guarda"): a seção IFR do menu principal com duas
# tabelas — IFR inteligente (uma linha por ativo acompanhado) e Stops (uma linha por posição) — no
# computador (1440 px) e no celular (390 px), mais quatro detalhes de interação.
# Valores de EXEMPLO (fictícios). Uso: python3 docs/design/build-ifr-tabela.py [pasta das fontes]
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "ifr-tabela-canvas.png")


def font_dir():
    cands = sys.argv[1:2] + [os.path.join(HERE, "fonts"), "/mnt/skills/examples/canvas-design/canvas-fonts", "fonts"]
    for c in cands:
        if os.path.exists(os.path.join(c, "InstrumentSans-Regular.ttf")):
            return c
    sys.exit("Fontes não encontradas (Instrument Sans/Serif, Geist Mono): passe a pasta como argumento.")


FONTS = font_dir()
S = 2
W, H = 2190, 1930

# tema "cofre" (assets/themes.css)
PAGE = (6, 8, 11)
BG = (11, 14, 19)  # --bg
RAIL = (13, 17, 23)  # --rail
SURF = (18, 22, 29)  # --surface
SURF2 = (24, 29, 38)  # --surface-2
SURF3 = (32, 38, 47)  # --surface-3
LINE = (42, 49, 61)  # --line
LINE2 = (58, 67, 82)  # --line-2
TEXT = (233, 236, 242)  # --text
T2 = (166, 174, 188)  # --text-2
T3 = (141, 150, 166)  # --text-3
ACC = (143, 162, 255)  # --accent
ACCS = (28, 34, 64)  # --accent-soft
BUY = (63, 214, 164)  # --buy
BUYS = (15, 42, 36)  # --buy-soft
SELL = (255, 122, 152)  # --sell
SELLS = (52, 22, 31)  # --sell-soft
WAIT = (242, 181, 71)  # --wait
WAITS = (51, 39, 15)  # --wait-soft
GHOST = (36, 44, 76)  # linha fantasma: --surface-3 com um toque de --accent-soft

_fc = {}


def F(name, size):
    k = (name, size)
    if k not in _fc:
        _fc[k] = ImageFont.truetype(os.path.join(FONTS, name), int(size * S))
    return _fc[k]


SERIF = lambda s: F("InstrumentSerif-Regular.ttf", s)  # noqa: E731
SERIFI = lambda s: F("InstrumentSerif-Italic.ttf", s)  # noqa: E731
SANS = lambda s: F("InstrumentSans-Regular.ttf", s)  # noqa: E731
SANSB = lambda s: F("InstrumentSans-Bold.ttf", s)  # noqa: E731
MONO = lambda s: F("GeistMono-Regular.ttf", s)  # noqa: E731
MONOB = lambda s: F("GeistMono-Bold.ttf", s)  # noqa: E731


class Pen:
    def __init__(self, img):
        self.img = img
        self.d = ImageDraw.Draw(img)


P = None


def use(pen):
    global P
    P = pen


def mix(a, b, k):
    return tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))


def tw(s, font):
    return P.d.textlength(s, font=font) / S


def t(x, y, s, font, fill=TEXT, anchor="lm"):
    P.d.text((x * S, y * S), s, font=font, fill=fill, anchor=anchor)
    return x + tw(s, font)


def caps(x, y, s, font, fill=T3, track=1.6):
    for ch in s:
        P.d.text((x * S, y * S), ch, font=font, fill=fill, anchor="lm")
        x += tw(ch, font) + track
    return x


def rr(x0, y0, x1, y1, r, fill=None, outline=None, w=1.0):
    P.d.rounded_rectangle((x0 * S, y0 * S, x1 * S, y1 * S), r * S, fill=fill, outline=outline, width=round(w * S))


def rect(x0, y0, x1, y1, fill):
    P.d.rectangle((x0 * S, y0 * S, x1 * S - 1, y1 * S - 1), fill=fill)


def hline(x0, x1, y, col=LINE, w=1):
    rect(x0, y, x1, y + w, col)


def vline(x, y0, y1, col=LINE, w=1):
    rect(x, y0, x + w, y1, col)


def dot(x, y, r, col):
    P.d.ellipse(((x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S), fill=col)


def ring(x, y, r, col, w=1):
    P.d.ellipse(((x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S), outline=col, width=round(w * S))


def info(x, y):
    ring(x, y, 7, T3)
    t(x, y + 0.5, "i", SANSB(10), T3, "mm")


def check(x, y, col, sz=12, w=2.2):
    pts = [(x, y + sz * 0.55), (x + sz * 0.38, y + sz * 0.92), (x + sz, y + sz * 0.05)]
    P.d.line([(a * S, b * S) for a, b in pts], fill=col, width=round(w * S), joint="curve")


def tri(x, y, up, col, sz=7):
    h = sz * 0.85
    pts = [(x - sz / 2, y + h / 2), (x + sz / 2, y + h / 2), (x, y - h / 2)] if up else [(x - sz / 2, y - h / 2), (x + sz / 2, y - h / 2), (x, y + h / 2)]
    P.d.polygon([(a * S, b * S) for a, b in pts], fill=col)


def diamond(x, y, col, sz=6):
    P.d.polygon([((x) * S, (y - sz / 2) * S), ((x + sz / 2) * S, y * S), (x * S, (y + sz / 2) * S), ((x - sz / 2) * S, y * S)], fill=col)


def grip(x, y, col=LINE2):
    for i in range(3):
        for j in range(2):
            dot(x + j * 5, y - 5 + i * 5, 1.4, col)


def copyic(x, y, col=T3):
    """ícone ⧉ com centro em (x, y)"""
    rr(x - 3, y - 7, x + 7, y + 3, 2, outline=col, w=1.1)
    rr(x - 7, y - 3, x + 3, y + 7, 2, fill=SURF, outline=col, w=1.1)


def lens(x, y, col=T3):
    ring(x - 1.5, y - 1.5, 5.5, col, 1.4)
    P.d.line(((x + 2.5) * S, (y + 2.5) * S, (x + 6.5) * S, (y + 6.5) * S), fill=col, width=round(1.6 * S))


def colsicon(x, y, col=T2):
    for k in range(3):
        rr(x - 7 + k * 5, y - 6, x - 4 + k * 5, y + 6, 1, fill=col)


def chip(x, cy, label, fg, bg, h=26, font=None, pad=10, edge=None):
    font = font or SANSB(13)
    w = tw(label, font) + pad * 2
    rr(x, cy - h / 2, x + w, cy + h / 2, h / 2, fill=bg, outline=edge, w=1)
    t(x + pad, cy, label, font, fg)
    return x + w


def fit(s, font, maxw):
    if tw(s, font) <= maxw:
        return s
    while s and tw(s + "…", font) > maxw:
        s = s[:-1]
    return s + "…"


# ───────────────────────── dados de exemplo ─────────────────────────
ACT = {
    "entrada": ("Bom ponto de entrada", BUY, BUYS),
    "proteger": ("Proteger lucro", SELL, SELLS),
    "reduzir": ("Reduzir", SELL, SELLS),
    "aguardar": ("Aguardar", WAIT, WAITS),
    "naocomprar": ("Não comprar", WAIT, WAITS),
    "manter": ("Manter", T2, SURF3),
}
TONE = {"up": BUY, "down": SELL, "wait": WAIT, "dim": T3}
# sym, preço, ação, estado, tom, 1m, 5m, 15m, 60m, momento, tendência, exaustão, correção, divergência, composto, entrada
IFR = [
    ("TECL", "88.05", "reduzir", "Correção", "down", 24, 28, 36, 44, -46, "baixa", 18, 71, "–", -52, False),
    ("NVDL", "71.40", "proteger", "Exaustão", "down", 81, 78, 74, 69, 12, "alta", 81, 58, "baixa", 9, False),
    ("SOXL", "23.88", "entrada", "Retomada", "up", 45, 42, 47, 53, 38, "alta", 14, 16, "alta", 41, True),
    ("FNGU", "16.72", "naocomprar", "Deterioração", "down", 47, 49, 44, 41, -22, "baixa", 30, 47, "–", -19, False),
    ("UPRO", "92.30", "aguardar", "Atenção", "wait", 74, 72, 66, 61, 28, "alta", 46, 39, "–", 18, False),
    ("TSLL", "14.05", "aguardar", "Normalização", "dim", 52, 51, 50, 49, 3, "lateral", 20, 24, "–", 2, False),
    ("TQQQ", "52.10", "manter", "Normal", "dim", 63, 61, 57, 55, 24, "alta", 33, 27, "–", 22, False),
    ("QQQ", "598.20", "manter", "Normal", "dim", 57, 56, 55, 53, 9, "lateral", 22, 19, "–", 8, False),
]
# degrau: (texto da ordem | None, estado) — estado: ok, subir:<preço>, digitar, naoarma
STOPS = [
    ("TQQQ", "30", "52.10", "44.80", 16.3, "15", False,
     [("Vender 6 @ 48.94", "ok"), ("Vender 9 @ 46.63", "subir:46.90"), (None, "naoarma")], ("Vender 15 @ 40.85", "ok"), ("Ajustar 1", WAIT, WAITS)),
    ("SOXL", "150", "23.88", "25.10", -4.9, "15", False,
     [(None, "naoarma"), (None, "naoarma"), (None, "naoarma")], ("Vender 150 @ 21.40", "ok"), ("Protegida", BUY, BUYS)),
    ("NVDL", "40", "71.40", "52.30", 36.5, "10", True,
     [("Vender 8 @ 68.90", "digitar"), ("Vender 12 @ 66.10", "digitar"), ("Vender 20 @ 63.30", "digitar")], (None, "coberto"), ("Sem stop", SELL, SELLS)),
    ("QQQ", "12", "598.20", "571.00", 4.8, "15", False,
     [("Vender 2 @ 589.40", "ok"), ("Vender 4 @ 580.10", "ok"), (None, "naoarma")], ("Vender 6 @ 549.70", "ok"), ("Protegida", BUY, BUYS)),
]


# ───────────────────────── células ─────────────────────────
def c_ativo(x, cy, sym, f=SANSB(15)):
    e = t(x, cy, sym, f)
    info(e + 12, cy)


def c_ifr(x1, cy, v, big=20, pad=12):
    f = MONOB(big)
    s = str(v)
    w = tw(s, f)
    if v >= 70 or v <= 30:
        fg, bg = (SELL, SELLS) if v >= 70 else (BUY, BUYS)
        rr(x1 - pad - w - 8, cy - 14, x1 - pad + 8, cy + 14, 7, fill=bg)
    else:
        fg = TEXT
    t(x1 - pad, cy + 1, s, f, fg, "rm")


def c_state(x, cy, label, tone, maxw):
    dot(x + 4, cy, 4, TONE[tone])
    t(x + 16, cy, fit(label, SANS(14), maxw - 16), SANS(14), TEXT if tone != "dim" else T2)


def c_momento(x, x1, cy, v, barw=64):
    bx0, bx1 = x + 12, x + 12 + barw
    mid = (bx0 + bx1) / 2
    rr(bx0, cy - 2, bx1, cy + 2, 2, fill=LINE)
    end = mid + (bx1 - bx0) / 2 * v / 100
    col = BUY if v > 0 else SELL if v < 0 else T3
    rr(min(mid, end), cy - 2, max(mid, end), cy + 2, 2, fill=col)
    vline(mid, cy - 6, cy + 6, T3)
    s = ("+" if v > 0 else "−" if v < 0 else "") + str(abs(v))
    t(x1 - 12, cy + 1, s, MONO(15), col if abs(v) >= 30 else T2, "rm")


def c_tend(x, cy, tend):
    if tend == "alta":
        tri(x + 4, cy, True, BUY)
        t(x + 14, cy, "alta", SANS(14), BUY)
    elif tend == "baixa":
        tri(x + 4, cy, False, SELL)
        t(x + 14, cy, "baixa", SANS(14), SELL)
    else:
        diamond(x + 4, cy, T3)
        t(x + 14, cy, "lateral", SANS(14), T3)


def c_gauge(x, x1, cy, v, barw=44):
    col = SELL if v >= 70 else WAIT if v >= 50 else T3
    rr(x + 12, cy - 2, x + 12 + barw, cy + 2, 2, fill=LINE)
    rr(x + 12, cy - 2, x + 12 + max(3, barw * v / 100), cy + 2, 2, fill=col)
    t(x1 - 12, cy + 1, str(v), MONO(15), col if v >= 50 else T2, "rm")


def c_entry(cx, cy, ok):
    if ok:
        rr(cx - 12, cy - 12, cx + 12, cy + 12, 6, fill=BUYS, outline=BUY, w=1)
        check(cx - 6, cy - 6, BUY, 12)
    else:
        t(cx, cy, "–", SANS(15), LINE2, "mm")


def c_action(x, cy, key, maxw=None):
    lab, fg, bg = ACT[key]
    return chip(x, cy, lab, fg, bg, h=26, font=SANSB(13), pad=10)


def btn_digitei(x1, cy):
    w = 66
    rr(x1 - w, cy - 13, x1, cy + 13, 7, outline=ACC, w=1.2)
    t(x1 - w / 2, cy, "Digitei", SANSB(12), ACC, "mm")


def c_degrau(x, x1, cy, order, st):
    pad = 12
    if st == "naoarma":
        t(x + pad, cy - 12, "não arma", SANS(13), T3)
        t(x + pad, cy + 12, "abaixo do PM + custo", SANS(12), T3)
        return
    if st == "coberto":
        t(x + pad, cy - 12, "—", MONO(13), T3)
        t(x + pad, cy + 12, "coberto pelos degraus", SANS(12), T3)
        return
    t(x + pad, cy - 12, order, MONO(13), TEXT)
    copyic(x1 - pad - 6, cy - 12)
    if st == "ok":
        check(x + pad, cy + 7, BUY, 10, 2)
        t(x + pad + 16, cy + 12, "no lugar", SANS(13), BUY)
    elif st.startswith("subir"):
        tri(x + pad + 4, cy + 12, True, ACC, 7)
        t(x + pad + 14, cy + 12, "Subir " + st.split(":")[1], SANS(13), ACC)
        btn_digitei(x1 - pad, cy + 12)
    else:
        dot(x + pad + 4, cy + 12, 3.5, WAIT)
        t(x + pad + 14, cy + 12, "Digitar", SANS(13), WAIT)
        btn_digitei(x1 - pad, cy + 12)


def c_perda(x, cy, v, own):
    rr(x + 12, cy - 18, x + 80, cy + 18, 8, fill=BG, outline=ACC if own else LINE2, w=1.2)
    t(x + 60, cy + 1, v, MONO(16), TEXT, "rm")
    t(x + 64, cy + 1, "%", SANS(13), T3)
    if own:
        t(x + 12, cy + 28, "própria", SANS(11), ACC)


def c_pm(x1, cy, pm, pct):
    t(x1 - 12, cy - 11, pm, MONO(15), TEXT, "rm")
    s = ("+" if pct >= 0 else "−") + f"{abs(pct):.1f}%"
    t(x1 - 12, cy + 12, s, MONO(13), BUY if pct >= 0 else SELL, "rm")


# ───────────────────────── tabela IFR (computador) ─────────────────────────
IFR_COLS = [  # (rótulo, largura, alinhamento)
    ("", 32, "l"), ("Ativo", 118, "l"), ("Preço", 100, "r"), ("O que fazer", 196, "l"), ("Estado", 140, "l"),
    ("IFR 5m", 76, "r"), ("IFR 15m", 76, "r"), ("IFR 60m", 76, "r"), ("Momento", 150, "l"), ("Tendência", 112, "l"),
    ("Exaustão", 118, "l"), ("Correção", 118, "l"), ("Entrada", 64, "c"),
]


def col_x(cols, x0):
    xs, x = [], x0
    for _, w, _ in cols:
        xs.append((x, x + w))
        x += w
    return xs


def ifr_row(xs, cy, r, dim=False):
    sym, price, act, st, tone, r1, r5, r15, r60, mom, tend, ex, co, dv, comp, ent = r
    grip(xs[0][0] + 12, cy, T3 if not dim else LINE2)
    c_ativo(xs[1][0] + 12, cy, sym)
    t(xs[2][1] - 12, cy + 1, price, MONO(15), TEXT, "rm")
    c_action(xs[3][0] + 12, cy, act)
    c_state(xs[4][0] + 12, cy, st, tone, xs[4][1] - xs[4][0] - 24)
    for k, v in zip((5, 6, 7), (r5, r15, r60)):
        c_ifr(xs[k][1], cy, v)
    c_momento(xs[8][0], xs[8][1], cy, mom)
    c_tend(xs[9][0] + 12, cy, tend)
    c_gauge(xs[10][0], xs[10][1], cy, ex)
    c_gauge(xs[11][0], xs[11][1], cy, co)
    c_entry((xs[12][0] + xs[12][1]) / 2, cy, ent)


def header(xs, cols, y, h, sorted_idx=None, f=SANS(13)):
    rect(xs[0][0], y, xs[-1][1], y + h, SURF2)
    hline(xs[0][0], xs[-1][1], y + h - 1, LINE)
    cy = y + h / 2
    for i, ((lab, _, al), (a, b)) in enumerate(zip(cols, xs)):
        if not lab:
            continue
        col = TEXT if i == sorted_idx else T3
        if al == "r":
            e = t(b - 12, cy, lab, f, col, "rm")
            if i == sorted_idx:
                tri(b - 12 - tw(lab, f) - 9, cy, False, ACC, 7)
        elif al == "c":
            t((a + b) / 2, cy, lab, f, col, "mm")
        else:
            e = t(a + 12, cy, lab, f, col)
            if i == sorted_idx:
                tri(e + 9, cy, False, ACC, 7)


def ghost_shadow(x0, y0, x1, y1):
    sh = Image.new("RGBA", P.img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle((x0 * S, (y0 + 8) * S, x1 * S, (y1 + 14) * S), 10 * S, fill=(0, 0, 0, 170))
    sh = sh.filter(ImageFilter.GaussianBlur(12 * S))
    base = P.img.convert("RGBA")
    base.alpha_composite(sh)
    P.img.paste(base.convert("RGB"))
    P.d = ImageDraw.Draw(P.img)


def drop_line(x0, x1, y):
    rect(x0, y - 1, x1, y + 1, ACC)
    ring(x0 + 1, y, 4, ACC, 2)
    dot(x1 - 1, y, 4, ACC)


# ───────────────────────── prancha ─────────────────────────
canvas = Image.new("RGB", (W * S, H * S), PAGE)
use(Pen(canvas))
M = 120

# cabeçalho da prancha
t(M, 112, "Fileira de Guarda", SERIF(80), TEXT, "ls")
t(M + tw("Fileira de Guarda", SERIF(80)) + 22, 112, "seção IFR", SERIFI(40), T3, "ls")
t(M, 158, "Duas tabelas, uma linha por ativo. Bater o olho, saber o que fazer — o resto fica a um toque.", SANS(22), T2)
caps(W - M - tw("PÊNDULO · DESENHO 10/12/2026", SANS(12)) - 28 * 1.6, 112 - 9, "PÊNDULO · DESENHO 10/12/2026", SANS(12), T3)
t(W - M, 158, "valores de exemplo, fictícios", SANS(15), T3, "rm")
hline(M, W - M, 196, LINE)

# ── Fig. 1: computador 1440 px ──
DX, DY, DW = M, 262, 1440
caps(DX, 236, "FIG. 1  ·  COMPUTADOR  ·  1440 PX", SANS(12), T3)
DH = 0  # medido depois dos dois cartões
DH = 128 + (56 + 40 + 16 + 40 + 8 * 48 + 16) + 24 + (56 + 40 + 4 * 76 + 48) + 32
rr(DX, DY, DX + DW, DY + DH, 16, fill=BG, outline=LINE2, w=1)
# barra superior com as seções
rect(DX + 1, DY + 1, DX + DW - 1, DY + 56, RAIL)
hline(DX + 1, DX + DW - 1, DY + 56, LINE)
t(DX + 28, DY + 28, "Pêndulo", SERIF(26), TEXT)
nx = DX + 200
for name in ["Início", "Mercados", "Carteira", "Gatilhos", "IFR"]:
    on = name == "IFR"
    e = t(nx, DY + 28, name, SANSB(15) if on else SANS(15), TEXT if on else T2)
    if on:
        rect(nx - 2, DY + 54, e + 2, DY + 56, ACC)
    nx = e + 34
lens(DX + DW - 220, DY + 28, T2)
dot(DX + DW - 186, DY + 28, 4, BUY)
t(DX + DW - 176, DY + 28, "Pregão · 12:05 NY", SANS(14), T2)

X0, X1 = DX + 32, DX + DW - 32
t(X0, DY + 96, "IFR", SANSB(28), TEXT)
t(X0 + 64, DY + 98, "barras fechadas de 5 min · atualizado 12:05 NY · não envia ordens", SANS(14), T3)

# cartão 1 — IFR inteligente
C1 = DY + 128
C1B = C1 + 56 + 40 + 16 + 40 + 8 * 48 + 16
rr(X0, C1, X1, C1B, 14, fill=SURF, outline=LINE, w=1)
TX0, TX1 = X0 + 1, X1 - 1
caps(X0 + 20, C1 + 30, "IFR INTELIGENTE", SANSB(13), T2)
t(X1 - 20, C1 + 30, "8 ativos acompanhados", SANS(14), T3, "rm")
# barra de filtros
fy = C1 + 56 + 20
rr(X0 + 20, fy - 20, X0 + 256, fy + 20, 10, fill=BG, outline=LINE2, w=1)
lens(X0 + 40, fy, T3)
t(X0 + 56, fy, "Buscar ticker", SANS(14), T3)
cx = X0 + 272
for lab, n, col, on in [("Todos", 8, None, True), ("Entrada", 1, BUY, False), ("Proteger", 1, SELL, False), ("Reduzir", 1, SELL, False),
                        ("Aguardar", 2, WAIT, False), ("Não comprar", 1, WAIT, False), ("Manter", 2, T3, False)]:
    w = tw(lab, SANS(14)) + tw(str(n), MONO(12)) + 30 + (14 if col else 0)
    rr(cx, fy - 20, cx + w, fy + 20, 20, fill=ACCS if on else None, outline=ACC if on else LINE2, w=1)
    xx = cx + 14
    if col:
        dot(xx + 3, fy, 3.5, col)
        xx += 14
    xx = t(xx, fy, lab, SANS(14), TEXT if on else T2)
    t(xx + 6, fy + 1, str(n), MONO(12), ACC if on else T3)
    cx += w + 8
sx1 = X1 - 20
bw = tw("Colunas", SANS(14)) + tw("13/16", MONO(12)) + 50
rr(sx1 - bw, fy - 20, sx1, fy + 20, 10, outline=LINE2, w=1)
colsicon(sx1 - bw + 20, fy)
e = t(sx1 - bw + 34, fy, "Colunas", SANS(14), T2)
t(e + 6, fy + 1, "13/16", MONO(12), T3)
sw = tw("Estado: todos", SANS(14)) + 44
sx0 = sx1 - bw - 8 - sw
rr(sx0, fy - 20, sx0 + sw, fy + 20, 10, outline=LINE2, w=1)
t(sx0 + 14, fy, "Estado: todos", SANS(14), T2)
tri(sx0 + sw - 16, fy, False, T3, 8)

# tabela
ty = C1 + 56 + 40 + 16
xs = col_x(IFR_COLS, TX0)
header(xs, IFR_COLS, ty, 40, sorted_idx=3)
RH = 48
rows_y = ty + 40
HOVER, DRAG, GAP = 1, 7, 3  # linha sob o ponteiro, linha arrastada (QQQ), vão aberto onde vai soltar
order = [r for i, r in enumerate(IFR) if i != DRAG]
order.insert(GAP, None)
for i, r in enumerate(order):
    y = rows_y + i * RH
    if r is None:
        rect(TX0, y, TX1, y + RH, mix(SURF, BG, 0.55))
        continue
    if i == HOVER:
        rect(TX0, y, TX1, y + RH, SURF2)
        rect(TX0, y, TX0 + 2, y + RH, ACC)
    ifr_row(xs, y + RH / 2, r)
    if i < len(order) - 1 and order[i + 1] is not None:
        hline(TX0, TX1, y + RH - 1, LINE)
# linha fantasma erguida no vão + faixa de soltura de 2 px
dy_ = rows_y + GAP * RH
drop_line(TX0 + 4, TX1 - 4, dy_)
gy0 = dy_ + 7
gx0, gx1 = TX0 + 18, TX1 - 10
ghost_shadow(gx0, gy0, gx1, gy0 + RH - 6)
rr(gx0, gy0, gx1, gy0 + RH - 6, 10, fill=GHOST, outline=ACC, w=1)
gxs = col_x(IFR_COLS, gx0 - 1)
ifr_row([(a, min(b, gx1)) for a, b in gxs], gy0 + (RH - 6) / 2, IFR[DRAG])
grip(gxs[0][0] + 12, gy0 + (RH - 6) / 2, ACC)

# cartão 2 — Stops
C2 = C1B + 24
SRH = 76
C2B = C2 + 56 + 40 + 4 * SRH + 48
rr(X0, C2, X1, C2B, 14, fill=SURF, outline=LINE, w=1)
caps(X0 + 20, C2 + 30, "STOPS", SANSB(13), T2)
t(X1 - 20, C2 + 30, "degraus 20/30/50% em máx − 1.5 / 2.5 / 3.5 ATR · sobem com a máxima, nunca descem", SANS(14), T3, "rm")
ST_COLS = [("Ativo", 104, "l"), ("Qtd", 60, "r"), ("Preço", 92, "r"), ("PM", 116, "r"), ("Perda máx.", 104, "l"),
           ("Degrau 1 · 20%", 196, "l"), ("Degrau 2 · 30%", 196, "l"), ("Degrau 3 · 50%", 196, "l"), ("Hard stop", 196, "l"), ("Situação", 116, "l")]
sxs = col_x(ST_COLS, TX0)
sty = C2 + 56
header(sxs, ST_COLS, sty, 40)
info(sxs[4][0] + 12 + tw("Perda máx.", SANS(13)) + 12, sty + 20)
for i, (sym, q, p, pm, pct, lmax, own, degs, hard, sit) in enumerate(STOPS):
    y = sty + 40 + i * SRH
    cy = y + SRH / 2
    if sit[0] == "Sem stop":
        rect(TX0, y, TX0 + 2, y + SRH, SELL)
    c_ativo(sxs[0][0] + 12, cy, sym)
    t(sxs[1][1] - 12, cy + 1, q, MONO(15), TEXT, "rm")
    t(sxs[2][1] - 12, cy + 1, p, MONO(15), TEXT, "rm")
    c_pm(sxs[3][1], cy, pm, pct)
    c_perda(sxs[4][0], cy - (6 if own else 0), lmax, own)
    for k, (order, st) in enumerate(degs):
        c_degrau(sxs[5 + k][0], sxs[5 + k][1], cy, order, st)
    c_degrau(sxs[8][0], sxs[8][1], cy, hard[0], hard[1])
    chip(sxs[9][0] + 12, cy, sit[0], sit[1], sit[2], h=26, font=SANSB(13), pad=10)
    for k in range(5, 9):
        vline(sxs[k][0], y + 10, y + SRH - 10, mix(LINE, SURF, 0.45))
    hline(TX0, TX1, y + SRH - 1, LINE)
# rodapé (tfoot)
fy2 = sty + 40 + 4 * SRH
rect(TX0, fy2, TX1, C2B - 14, SURF2)
rr(TX0, C2B - 28, TX1, C2B - 1, 13, fill=SURF2)
fcy = fy2 + 24
t(sxs[0][0] + 12, fcy, "4 posições", SANSB(14), T2)
e = t(sxs[5][0] + 12, fcy, "Se todos os stops dispararem:", SANS(14), T2)
t(e + 10, fcy + 1, "−US$ 2,184 · 3.1% da conta", MONOB(14), SELL)
t(sxs[9][1] - 12, fcy, "1 sem stop", SANSB(14), SELL, "rm")

# ── Fig. 2: celular 390 px ──
PX, PY = DX + DW + 80, 262
caps(PX, 236, "FIG. 2  ·  CELULAR  ·  390 PX", SANS(12), T3)
PW, PH = 390, 844
rr(PX, PY, PX + PW + 24, PY + PH + 24, 54, fill=(4, 5, 8), outline=LINE2, w=1.5)
phone = Image.new("RGB", (PW * S, PH * S), BG)
use(Pen(phone))
t(26, 22, "12:05", SANSB(14))
rr(PW - 50, 16, PW - 26, 28, 3, outline=T2, w=1.2)
rect(PW - 48, 18, PW - 34, 26, T2)
t(16, 66, "IFR", SANSB(26))
t(66, 68, "12:05 NY · barras fechadas", SANS(13), T3)
lens(PW - 26, 66, T2)
# busca + colunas
rr(12, 92, PW - 64, 132, 10, fill=SURF, outline=LINE2, w=1)
lens(32, 112, T3)
t(48, 112, "Buscar ticker", SANS(14), T3)
rr(PW - 56, 92, PW - 12, 132, 10, outline=LINE2, w=1)
colsicon(PW - 34, 112)
# fichas de filtro (rolam de lado)
cx = 12
for lab, col, on in [("Todos", None, True), ("Entrada", BUY, False), ("Proteger", SELL, False), ("Reduzir", SELL, False), ("Aguardar", WAIT, False)]:
    w = tw(lab, SANS(14)) + 28 + (14 if col else 0)
    rr(cx, 140, cx + w, 180, 20, fill=ACCS if on else None, outline=ACC if on else LINE2, w=1)
    xx = cx + 14
    if col:
        dot(xx + 3, 160, 3.5, col)
        xx += 14
    t(xx, 160, lab, SANS(14), TEXT if on else T2)
    cx += w + 8
# esmaecer à direita: refaz a faixa misturando com o fundo
strip = phone.crop(((PW - 44) * S, 138 * S, PW * S, 182 * S))
fade = Image.new("RGB", strip.size, BG)
mask = Image.linear_gradient("L").rotate(90, expand=True).resize(strip.size)
phone.paste(Image.composite(fade, strip, mask), ((PW - 44) * S, 138 * S))


def phone_table(y, title, count, cols, rows, rh, draw_row, sticky_w, scroll_frac):
    """cartão com tabela de rolagem lateral e 1ª coluna fixa."""
    cx0, cx1 = 8, PW - 8
    h = 44 + 36 + len(rows) * rh + 22
    rr(cx0, y, cx1, y + h, 14, fill=SURF, outline=LINE, w=1)
    caps(cx0 + 14, y + 22, title, SANSB(12), T2)
    t(cx1 - 14, y + 22, count, SANS(13), T3, "rm")
    ty_ = y + 44
    xs_ = col_x(cols, cx0 + 1)
    header(xs_, cols, ty_, 36, f=SANS(12))
    for i, r in enumerate(rows):
        yy = ty_ + 36 + i * rh
        draw_row(xs_, yy + rh / 2, r)
        hline(cx0 + 1, cx1 + 200, yy + rh - 1, LINE)
    # 1ª coluna fixa: redesenha por cima e projeta sombra
    sx_ = cx0 + 1 + sticky_w
    rect(cx0 + 1, ty_, sx_, ty_ + 36, SURF2)
    t(cx0 + 13, ty_ + 18, cols[0][0], SANS(12), T3)
    for i, r in enumerate(rows):
        yy = ty_ + 36 + i * rh
        rect(cx0 + 1, yy, sx_, yy + rh - 1, SURF)
        c_ativo(cx0 + 13, yy + rh / 2, r[0], SANSB(14))
    hline(cx0 + 1, sx_, ty_ + 35, LINE)
    for k in range(10):
        vline(sx_ + k, ty_, ty_ + 36 + len(rows) * rh - 1, mix((0, 0, 0), SURF, 0.62 + 0.038 * k))
    vline(sx_, ty_, ty_ + 36 + len(rows) * rh - 1, LINE2)
    # corta o que passa da borda do cartão e refaz o contorno
    rect(cx1, y, PW, y + h + 1, BG)
    rr(cx0, y, cx1, y + h, 14, outline=LINE, w=1)
    # barra de rolagem lateral
    by = y + h - 11
    rr(cx0 + 14, by - 1.5, cx1 - 14, by + 1.5, 2, fill=LINE)
    rr(cx0 + 14, by - 1.5, cx0 + 14 + (cx1 - cx0 - 28) * scroll_frac, by + 1.5, 2, fill=T3)
    return y + h


PIFR = [("Ativo", 92, "l"), ("O que fazer", 168, "l"), ("IFR 5m", 64, "r"), ("IFR 15m", 70, "r"), ("IFR 60m", 70, "r")]


def p_ifr_row(xs_, cy, r):
    c_action(xs_[1][0] + 10, cy, r[2])
    c_ifr(xs_[2][1], cy, r[6], big=18, pad=10)
    c_ifr(xs_[3][1], cy, r[7], big=18, pad=10)
    c_ifr(xs_[4][1], cy, r[8], big=18, pad=10)


yb = phone_table(192, "IFR INTELIGENTE", "8 ativos", PIFR, IFR[:5], 48, p_ifr_row, 92, 0.42)
PST = [("Ativo", 92, "l"), ("Qtd", 50, "r"), ("Preço", 76, "r"), ("Degrau 1 · 20%", 196, "l")]


def p_st_row(xs_, cy, r):
    sym, q, p, pm, pct, lmax, own, degs, hard, sit = r
    t(xs_[1][1] - 10, cy + 1, q, MONO(14), TEXT, "rm")
    t(xs_[2][1] - 10, cy + 1, p, MONO(14), TEXT, "rm")
    c_degrau(xs_[3][0], xs_[3][1], cy, degs[0][0], degs[0][1])


phone_table(yb + 12, "STOPS", "4 posições", PST, STOPS[:3], 68, p_st_row, 92, 0.30)
# dock (cobre o fim da página, que continua rolando por baixo)
rect(0, PH - 76, PW, PH, RAIL)
hline(0, PW, PH - 76, LINE)
for k, name in enumerate(["Início", "Mercados", "Carteira", "Gatilhos", "IFR"]):
    cxk = PW / 5 * (k + 0.5)
    on = name == "IFR"
    col = ACC if on else T3
    if on:
        rr(cxk - 22, PH - 66, cxk + 22, PH - 40, 13, fill=ACCS)
    ring(cxk, PH - 53, 7, col, 1.6) if not on else dot(cxk, PH - 53, 6, ACC)
    t(cxk, PH - 26, name, SANSB(11) if on else SANS(11), TEXT if on else T3, "mm")
rr(PW / 2 - 60, PH - 9, PW / 2 + 60, PH - 5, 2, fill=T2)
# máscara de cantos e cola no aparelho
pm_ = Image.new("L", phone.size, 0)
ImageDraw.Draw(pm_).rounded_rectangle((0, 0, phone.size[0] - 1, phone.size[1] - 1), 42 * S, fill=255)
canvas.paste(phone, ((PX + 12) * S, (PY + 12) * S), pm_)
use(Pen(canvas))

# regras do celular, sob o aparelho
ry = PY + PH + 24 + 44
for k, (a, b) in enumerate([
    ("1ª coluna fixa", "o ticker nunca sai da tela"),
    ("Rolagem lateral", "sombra de 10 px na borda da coluna fixa"),
    ("Linha 48 px", "o toque na linha abre o ativo"),
    ("Arrastar linha", "segurar 0,35 s na alça e arrastar"),
]):
    yy = ry + k * 46
    dot(PX + 4, yy - 8, 3, ACC)
    t(PX + 16, yy - 8, a, SANSB(15), TEXT)
    t(PX + 16, yy + 12, b, SANS(14), T3)

# ── Fig. 3–6: detalhes ──
FY = DY + DH + 64
caps(M, FY, "FIG. 3–6  ·  DETALHES", SANS(12), T3)
PY0 = FY + 24
PNL_H = 312
pw_ = (W - 2 * M - 3 * 24) / 4
panels = [M + k * (pw_ + 24) for k in range(4)]
for k, x in enumerate(panels):
    rr(x, PY0, x + pw_, PY0 + PNL_H, 14, fill=BG, outline=LINE, w=1)

# 3 — arrastar linha
x = panels[0]
t(x + 20, PY0 + 28, "Arrastar linha", SANSB(16))
t(x + 20, PY0 + 50, "fantasma erguido · faixa de 2 px onde solta", SANS(13), T3)
for k, sym in enumerate(["SOXL", "FNGU", None, "UPRO"]):
    yy = PY0 + 80 + k * 42
    if sym is None:
        rect(x + 1, yy, x + pw_ - 1, yy + 42, mix(SURF, BG, 0.55))
        continue
    rect(x + 1, yy, x + pw_ - 1, yy + 42, SURF)
    grip(x + 18, yy + 21, T3)
    c_ativo(x + 40, yy + 21, sym, SANSB(14))
    if k != 1:
        hline(x + 1, x + pw_ - 1, yy + 41, LINE)
drop_line(x + 10, x + pw_ - 10, PY0 + 80 + 84)
gy = PY0 + 80 + 84 + 6
ghost_shadow(x + 22, gy, x + pw_ - 12, gy + 36)
rr(x + 22, gy, x + pw_ - 12, gy + 36, 9, fill=GHOST, outline=ACC, w=1)
grip(x + 36, gy + 18, ACC)
c_ativo(x + 58, gy + 18, "QQQ", SANSB(14))
c_action(x + 150, gy + 18, "manter")
t(x + 20, PY0 + PNL_H - 26, "Ao soltar, a ordem vira manual.", SANS(13), T2)

# 4 — arrastar coluna
x = panels[1]
t(x + 20, PY0 + 28, "Arrastar coluna", SANSB(16))
t(x + 20, PY0 + 50, "pelo cabeçalho · faixa vertical de 2 px", SANS(13), T3)
hx = [("Ativo", 110), ("IFR 5m", 96), ("IFR 15m", 96), ("IFR 60m", 96)]
xx = x + 14
hy = PY0 + 112
for k, (lab, w) in enumerate(hx):
    src = lab == "IFR 60m"
    rect(xx, hy, xx + w, hy + 36 + 3 * 36, mix(SURF, BG, 0.55) if src else SURF)
    if src:
        xx += w
        continue
    rect(xx, hy, xx + w, hy + 36, SURF2)
    t(xx + 10, hy + 18, lab, SANS(13), T3)
    for j in range(3):
        hline(xx, xx + w, hy + 71 + j * 36, LINE)
        if lab == "Ativo":
            t(xx + 10, hy + 54 + j * 36, ["SOXL", "TQQQ", "QQQ"][j], SANSB(13))
        else:
            c_ifr(xx + w, hy + 54 + j * 36, [[42, 61, 56], [47, 57, 55]][k - 1][j], big=16, pad=10)
    xx += w
rect(x + 14 + 110 - 1, hy - 4, x + 14 + 111, hy + 144, ACC)
dot(x + 14 + 110, hy - 4, 4, ACC)
gx = x + 14 + 110 + 14
ghost_shadow(gx, hy - 40, gx + 84, hy - 8)
rr(gx, hy - 40, gx + 84, hy - 8, 8, fill=GHOST, outline=ACC, w=1)
t(gx + 42, hy - 24, "IFR 60m", SANS(13), TEXT, "mm")
t(x + 20, PY0 + PNL_H - 26, "Ativo fica sempre na frente.", SANS(13), T2)

# 5 — menu Colunas
x = panels[2]
t(x + 20, PY0 + 28, "Colunas", SANSB(16))
t(x + 20, PY0 + 50, "mostrar, esconder, reordenar", SANS(13), T3)
items = [("Ativo", None), ("O que fazer", True), ("Estado", True), ("IFR 1m", False), ("IFR 5m", True),
         ("Divergência", False), ("Composto", False)]
for k, (lab, on) in enumerate(items):
    yy = PY0 + 82 + k * 28
    grip(x + 24, yy, LINE2 if on is None else T3)
    if on is None:
        rr(x + 40, yy - 8, x + 56, yy + 8, 4, fill=SURF3)
        t(x + 66, yy, lab, SANS(13), T3)
        t(x + pw_ - 20, yy, "fixa", SANS(12), T3, "rm")
        continue
    rr(x + 40, yy - 8, x + 56, yy + 8, 4, fill=ACC if on else None, outline=ACC if on else LINE2, w=1.2)
    if on:
        check(x + 43.5, yy - 4.5, (11, 14, 19), 9, 1.8)
    t(x + 66, yy, lab, SANS(13), TEXT if on else T3)
t(x + 20, PY0 + PNL_H - 26, "Restaurar padrão", SANSB(13), ACC)

# 6 — cor = sentido
x = panels[3]
t(x + 20, PY0 + 28, "Uma cor = um sentido", SANSB(16))
t(x + 20, PY0 + 50, "nunca verde para fechado", SANS(13), T3)
yy = PY0 + 88
for key, txt in [("entrada", "entrar · alta"), ("proteger", "proteger · queda"), ("aguardar", "atenção"), ("manter", "neutro")]:
    e = c_action(x + 20, yy, key)
    t(x + pw_ - 20, yy, txt, SANS(13), T3, "rm")
    yy += 36
yy += 6
for k, v in enumerate([74, 52, 27]):
    c_ifr(x + 20 + 62 * (k + 1), yy + 4, v, big=20)
t(x + pw_ - 20, yy + 4, "≥70 · meio · ≤30", MONO(12), T3, "rm")

# legenda
t(M, H - 46, "Tema Cofre (padrão): chão --bg, superfícies --surface/-2/-3, contorno --line, acento --accent; verde --buy, rosado --sell, âmbar --wait. Números em Geist Mono tabular, alinhados à direita.", SANS(15), T3)
canvas.save(OUT, optimize=True)
print("ok:", OUT)
