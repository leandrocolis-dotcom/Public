# Gera docs/design/ls-simples-canvas.png ("Dois Gestos"): modo simples da aba Long & Short (30/11/2026).
# Coluna de celular: status → ① Plano do dia → ② Ordens agora → ▸ Mais detalhes (fechado).
# Valores de EXEMPLO (fictícios). Uso: python3 docs/design/build-ls-simples.py <pasta das fontes>
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = sys.argv[1] if len(sys.argv) > 1 else "fonts"
S = 2
W, H = 760, 1360
M = 40  # margem externa
G = 84  # início da coluna de conteúdo (à esquerda ficam os numerais do ritual)
R = W - M  # borda direita
BG = (7, 10, 18)
SURF = (15, 21, 36)
SURF2 = (21, 28, 47)
LINE = (31, 42, 68)
TEXT = (232, 237, 248)
T2 = (154, 167, 194)
T3 = (121, 134, 163)
ACC = (140, 155, 255)
ACCD = (40, 46, 92)
BUY = (61, 220, 151)
SELL = (255, 112, 136)
SELLD = (52, 24, 36)
GRAY = (104, 116, 142)

img = Image.new("RGB", (W * S, H * S), BG)
d = ImageDraw.Draw(img)


def f(name, size):
    return ImageFont.truetype(f"{FONTS}/{name}", size * S)


SERIF = lambda s: f("InstrumentSerif-Regular.ttf", s)  # noqa: E731
SERIFI = lambda s: f("InstrumentSerif-Italic.ttf", s)  # noqa: E731
SANS = lambda s: f("InstrumentSans-Regular.ttf", s)  # noqa: E731
SANSB = lambda s: f("InstrumentSans-Bold.ttf", s)  # noqa: E731
MONO = lambda s: f("GeistMono-Regular.ttf", s)  # noqa: E731
MONOB = lambda s: f("GeistMono-Bold.ttf", s)  # noqa: E731


def t(x, y, s, font, fill=TEXT, anchor="la"):
    d.text((x * S, y * S), s, font=font, fill=fill, anchor=anchor)


def tw(s, font):
    return d.textlength(s, font=font) / S


def caps(x, y, s, size=10, fill=T3, track=1.6, anchor="l"):
    """Versalete espaçado: letra a letra, para os rótulos que sussurram."""
    font = SANSB(size)
    total = sum(tw(c, font) for c in s) + track * (len(s) - 1)
    if anchor == "r":
        x -= total
    elif anchor == "m":
        x -= total / 2
    for c in s:
        t(x, y, c, font, fill)
        x += tw(c, font) + track
    return total


def rr(x0, y0, x1, y1, r, fill=None, outline=None, w=1):
    d.rounded_rectangle((x0 * S, y0 * S, x1 * S, y1 * S), r * S, fill=fill, outline=outline, width=round(w * S))


def rect(x0, y0, x1, y1, fill):
    d.rectangle((x0 * S, y0 * S, x1 * S - 1, y1 * S - 1), fill=fill)


def hline(x0, x1, y, fill=LINE):
    rect(x0, y, x1, y + 1, fill)


def dashed_rr(x0, y0, x1, y1, r, color, dash=6, gap=5):
    """Borda tracejada (bloqueado): segmentos retos + cantos inteiros."""
    rr(x0, y0, x1, y1, r, fill=SURF)
    for y in (y0, y1):
        x = x0 + r
        while x < x1 - r:
            rect(x, y, min(x + dash, x1 - r), y + 1, color)
            x += dash + gap
    for x in (x0, x1 - 1):
        y = y0 + r
        while y < y1 - r:
            rect(x, y, x + 1, min(y + dash, y1 - r), color)
            y += dash + gap
    for cx, cy, a0 in ((x0, y0, 180), (x1 - 2 * r, y0, 270), (x1 - 2 * r, y1 - 2 * r, 0), (x0, y1 - 2 * r, 90)):
        d.arc((cx * S, cy * S, (cx + 2 * r) * S, (cy + 2 * r) * S), a0, a0 + 90, fill=color, width=S)


def glyph(kind, cx, cy, r, color, w=2):
    """Símbolos desenhados (as fontes da casa não têm ▼ ▲ ⊘ ✓ ↥ ▸): mesmo sentido, traço único."""
    P = lambda pts: [(x * S, yy * S) for x, yy in pts]  # noqa: E731
    if kind == "down":
        d.polygon(P([(cx - r, cy - r * 0.6), (cx + r, cy - r * 0.6), (cx, cy + r * 0.8)]), fill=color)
    elif kind == "up":
        d.polygon(P([(cx - r, cy + r * 0.6), (cx + r, cy + r * 0.6), (cx, cy - r * 0.8)]), fill=color)
    elif kind == "eq":
        rect(cx - r, cy - r * 0.45, cx + r, cy - r * 0.45 + w, color)
        rect(cx - r, cy + r * 0.35, cx + r, cy + r * 0.35 + w, color)
    elif kind == "block":
        d.ellipse(((cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S), outline=color, width=round(w * S))
        k = r * 0.7
        d.line(P([(cx - k, cy + k), (cx + k, cy - k)]), fill=color, width=round(w * S))
    elif kind == "raise":
        rect(cx - r, cy - r, cx + r, cy - r + w, color)
        d.line(P([(cx, cy + r), (cx, cy - r * 0.55)]), fill=color, width=round(w * S))
        d.line(P([(cx - r * 0.6, cy - r * 0.05), (cx, cy - r * 0.6), (cx + r * 0.6, cy - r * 0.05)]), fill=color, width=round(w * S), joint="curve") # fmt: skip
    elif kind == "check":
        d.line(P([(cx - r, cy), (cx - r * 0.3, cy + r * 0.7), (cx + r, cy - r * 0.7)]), fill=color, width=round(w * S), joint="curve") # fmt: skip
    elif kind == "chev":
        d.line(P([(cx - r * 0.4, cy - r), (cx + r * 0.5, cy), (cx - r * 0.4, cy + r)]), fill=color, width=round(w * S), joint="curve") # fmt: skip


def numeral(y, s):
    """Numeral do ritual na margem esquerda, alinhado ao título da seção."""
    t(M + 14, y, s, SERIF(40), ACC, "ma")


def button(x0, y0, x1, label, filled=True, h=40):
    if filled:
        rr(x0, y0, x1, y0 + h, 10, fill=ACC)
        t((x0 + x1) / 2, y0 + h / 2, label, SANSB(14), BG, "mm")
    else:
        rr(x0, y0, x1, y0 + h, 10, outline=ACC, w=1)
        t((x0 + x1) / 2, y0 + h / 2, label, SANSB(14), ACC, "mm")


# ───────── cabeçalho ─────────
y = 44
caps(G, y, "CARTEIRA  ›  LONG & SHORT", 10, T3)
t(G, y + 22, "O que eu faço agora?", SERIF(34), TEXT)
# alternância Simples × Completo
sx1 = R
sx0 = sx1 - 196
rr(sx0, y + 26, sx1, y + 62, 18, fill=SURF, outline=LINE)
rr(sx0 + 3, y + 29, sx0 + 98, y + 59, 15, fill=ACCD, outline=ACC)
t(sx0 + 50.5, y + 44, "Simples", SANSB(13), ACC, "mm")
t(sx0 + 147, y + 44, "Completo", SANS(13), T3, "mm")

# ───────── faixa de status ─────────
y = 142
rr(G, y, R, y + 48, 12, fill=SURF, outline=LINE)
rr(G + 12, y + 12, G + 104, y + 36, 12, fill=SURF2)
d.ellipse(((G + 22) * S, (y + 20) * S, (G + 30) * S, (y + 28) * S), fill=T2)
t(G + 36, y + 24, "REGULAR", MONOB(11), T2, "lm")
t(G + 118, y + 24, "10:15 ET · 12:15 BRT", MONO(13), TEXT, "lm")
chips = ["travas", "limite do dia"]
cx = R - 12
for c in reversed(chips):
    w = tw(c, SANS(12)) + 40
    rr(cx - w, y + 12, cx, y + 36, 12, fill=SURF2)
    glyph("check", cx - w + 17, y + 24, 5, T2, 1.5)
    t(cx - w + 28, y + 24, c, SANS(12), T2, "lm")
    cx -= w + 8

# ───────── ① Plano do dia ─────────
y = 236
numeral(y - 6, "1")
t(G, y, "Plano do dia", SERIF(30), TEXT)
t(G + tw("Plano do dia", SERIF(30)) + 14, y + 13, "antes de operar", SERIFI(17), T2)
y += 52
card0 = y
CH = 404
rr(G, y, R, y + CH, 16, fill=SURF, outline=LINE)
px = G + 24
y += 22
caps(px, y, "CAPITAL DO DIA", 10)
t(R - 24, y - 2, "já vem preenchido", SANS(12), T3, "ra")
y += 22
rr(px, y, R - 24, y + 44, 10, fill=SURF2, outline=LINE)
t(px + 16, y + 22, "US$  25,000", MONO(17), TEXT, "lm")
y += 66
hline(px, R - 24, y)
y += 18
t(px, y, "SOXL", MONOB(15), TEXT)
t(px + tw("SOXL", MONOB(15)) + 8, y + 1, "×", SANS(15), T3)
t(px + tw("SOXL ×", MONOB(15)) + 16, y, "SQQQ", MONOB(15), TEXT)
t(R - 24, y + 1, "sua dupla", SANS(12), T3, "ra")
y += 34
caps(px, y, "O QUE VOCÊ ACHA HOJE", 10)
y += 20
opts = [("up", "alta", True), ("down", "baixa", False), ("eq", "neutro", False)]
ow = (R - 24 - px - 16) / 3
for i, (g, lab, on) in enumerate(opts):
    x0 = px + i * (ow + 8)
    col, font = (ACC, SANSB(14)) if on else (T2, SANS(14))
    rr(x0, y, x0 + ow, y + 42, 10, fill=ACCD if on else SURF2, outline=ACC if on else LINE)
    lx = x0 + ow / 2 - (tw(lab, font) + 16) / 2
    glyph(g, lx + 5, y + 21, 5, col, 1.5)
    t(lx + 16, y + 21, lab, font, col, "lm")
y += 60
caps(px, y, "O QUE ME FARIA COMPRAR", 10)
caps(R - 24, y, "DIRECIONAL", 10, anchor="r")
y += 20
gx1 = R - 24 - 112
rr(px, y, gx1, y + 44, 10, fill=SURF2, outline=LINE)
t(px + 16, y + 22, "SOXX acima de 250", SANS(15), TEXT, "lm")
rr(gx1 + 12, y, R - 24, y + 44, 10, fill=SURF2, outline=LINE)
t((gx1 + 12 + R - 24) / 2, y + 22, "0", MONO(17), TEXT, "mm")
t(R - 24, y + 52, "0 = não sei / neutro", SANS(11), T3, "ra")
y += 76
button(px, y, R - 24, "Salvar plano de hoje", True, 44)
assert y + 44 + 22 <= card0 + CH + 1

# ───────── ② Ordens agora ─────────
y = card0 + CH + 54
numeral(y - 6, "2")
t(G, y, "Ordens agora", SERIF(30), TEXT)
t(G + tw("Ordens agora", SERIF(30)) + 14, y + 13, "de cima para baixo", SERIFI(17), T2)
y += 56


def order(y, n, g, verb, qty, sym, line2, color, kind="solid", h=118, btn=True):
    if kind == "dashed":
        dashed_rr(G, y, R, y + h, 14, GRAY)
    else:
        rr(G, y, R, y + h, 14, fill=SELLD if color == SELL else SURF, outline=LINE)
        rect(G, y + 14, G + 4, y + h - 14, color)
    # índice da sequência
    t(G + 24, y + 22, f"{n:02d}", MONO(11), T3)
    tx = G + 58
    glyph(g, tx + 9, y + 32, 9, color, 2)
    head = verb
    t(tx + 28, y + 14, head, SERIF(30), color)
    x = tx + 28 + tw(head, SERIF(30)) + 12
    t(x, y + 22, qty, MONOB(22), TEXT if kind != "dashed" else T2)
    x += tw(qty, MONOB(22)) + 8 if qty else 0
    t(x, y + 22, sym, MONOB(22), TEXT if kind != "dashed" else T2)
    t(tx, y + 60, line2, MONO(13), T2)
    if btn:
        button(R - 136, y + h - 54, R - 18, "Executei", False, 38)
    return y + h + 12


y = order(y, 1, "down", "VENDER", "92", "SQQQ", "limite 19.70 · tira risco da perdedora", SELL)
y = order(y, 2, "raise", "SUBIR STOP", "", "SOXL", "novo stop 30.36 · na corretora", T2, h=104, btn=False)
y = order(y, 3, "block", "COMPRAR", "46", "SOXL", "aguarda a venda acima · libera sozinha", GRAY, "dashed", h=104, btn=False) # fmt: skip

# ───────── ▸ Mais detalhes ─────────
y += 22
rr(G, y, R, y + 74, 14, fill=BG, outline=LINE)
glyph("chev", G + 25, y + 24, 6, ACC, 2)
t(G + 44, y + 24, "Mais detalhes", SANSB(16), TEXT, "lm")
t(G + 44, y + 50, "números da carteira · pares · alertas · parâmetros · como usar", SANS(12), T3, "lm")
y += 74

# ───────── rodapé ─────────
hline(G, R, H - 74)
caps(G, H - 56, "DOIS GESTOS", 10, T3)
t(G + 112, H - 58, "declarar  ·  obedecer", SERIFI(14), T2)
t(R, H - 58, "valores de exemplo · não é recomendação", SANS(11), T3, "ra")
assert y < H - 90, y

img.save(sys.argv[2] if len(sys.argv) > 2 else "ls-simples-canvas.png", optimize=True)
print("ok", y)
