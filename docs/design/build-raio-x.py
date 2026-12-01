# Gera docs/design/raio-x-canvas.png ("Alavanca Visível"): o cartão Contas BTG como Raio-X da carteira.
# Valores de EXEMPLO (fictícios). Uso: python3 docs/design/build-raio-x.py <pasta das fontes> [saída]
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = sys.argv[1] if len(sys.argv) > 1 else "fonts"
OUT = sys.argv[2] if len(sys.argv) > 2 else "docs/design/raio-x-canvas.png"
S = 2
W, H = 1600, 1920
BG = (7, 10, 18)
SURF = (15, 21, 36)
SURF2 = (21, 28, 47)
LINE = (31, 42, 68)
LINE2 = (45, 59, 94)
TEXT = (232, 237, 248)
T2 = (154, 167, 194)
T3 = (121, 134, 163)
ACC = (140, 155, 255)
INFO = (108, 180, 255)
VIOLET = (183, 156, 255)
MUTE = (58, 70, 102)

img = Image.new("RGB", (W * S, H * S), BG)
d = ImageDraw.Draw(img)


def f(name, size):
    return ImageFont.truetype(f"{FONTS}/{name}", int(size * S))


SERIF = lambda s: f("InstrumentSerif-Regular.ttf", s)  # noqa: E731
SERIFI = lambda s: f("InstrumentSerif-Italic.ttf", s)  # noqa: E731
SANS = lambda s: f("InstrumentSans-Regular.ttf", s)  # noqa: E731
SANSB = lambda s: f("InstrumentSans-Bold.ttf", s)  # noqa: E731
MONO = lambda s: f("GeistMono-Regular.ttf", s)  # noqa: E731
MONOB = lambda s: f("GeistMono-Bold.ttf", s)  # noqa: E731


def tw(s, font):
    return d.textlength(s, font=font) / S


def t(x, y, s, font, fill=TEXT, anchor="la", spacing=0.0):
    if spacing:
        for ch in s:
            d.text((x * S, y * S), ch, font=font, fill=fill, anchor=anchor)
            x += tw(ch, font) + spacing
        return x
    d.text((x * S, y * S), s, font=font, fill=fill, anchor=anchor)
    return x + tw(s, font)


def rr(x0, y0, x1, y1, r, fill=None, outline=None, w=1):
    d.rounded_rectangle((x0 * S, y0 * S, x1 * S, y1 * S), r * S, fill=fill, outline=outline, width=int(w * S))


def line(x0, y0, x1, y1, fill=LINE, w=1):
    d.line((x0 * S, y0 * S, x1 * S, y1 * S), fill=fill, width=int(w * S))


def mix(a, b, k):
    return tuple(round(a[i] * (1 - k) + b[i] * k) for i in range(3))


# ── moldura: título do movimento ────────────────────────────────────────────────────────────────────────────────
M = 96
t(M, 92, "ALAVANCA VISÍVEL", MONO(13), T3, spacing=3.2)
t(M, 118, "Raio-X da carteira", SERIF(58), TEXT)
t(M, 190, "o que o dinheiro empurra, não só o que ele vale", SERIFI(24), T2)
line(M, 238, W - M, 238, LINE)

# ── cartão (largura de celular: 390 pt, desenhado 1:1.6) ────────────────────────────────────────────────────────
K = 1.6
CX, CY = M, 290
CW = 390 * K
y = CY


def X(px):
    return CX + px * K


rr(CX, CY, CX + CW, CY + 1500, 26, fill=SURF, outline=LINE)
P = 20  # padding do cartão (pt)

# cabeçalho
yy = CY + 22 * K
t(X(P), yy, "CONTAS BTG", MONO(11 * K * 0.62), T2, spacing=2.4)
t(X(P), yy + 26, "Atualizado 01/12, 18:25", SANS(13 * K * 0.62), T3)
bw = 118 * K
for i, lab in enumerate(["BTG Trader", "Atualizar BTG"]):
    x1 = CX + CW - P * K - i * (bw + 10 * K)
    x0 = x1 - bw
    rr(x0, yy - 6, x1, yy - 6 + 40 * K, 14, fill=SURF2, outline=LINE2)
    t((x0 + x1) / 2, yy - 6 + 20 * K, lab, SANS(13 * K * 0.66), TEXT, anchor="mm")

# 1. exposição do exterior
yy = CY + 104 * K
t(X(P), yy, "EXPOSIÇÃO DO EXTERIOR", MONO(10 * K * 0.62), T3, spacing=2.2)
t(X(P), yy + 22, "+2,3x", SERIF(64 * K * 0.62), TEXT)
t(X(P) + tw("+2,3x", SERIF(64 * K * 0.62)) + 14, yy + 62, "comprado · US$ 23,2 mil empurrando US$ 10,0 mil", SANS(12 * K * 0.62), T2) # noqa: E501

# balança em torno do zero
by = yy + 130
bx0, bx1 = X(P), CX + CW - P * K
zero = bx0 + (bx1 - bx0) * 0.25  # 1x de espaço para o lado vendido, 3x para o comprado
unit = (bx1 - zero) / 3
line(bx0, by + 9, bx1, by + 9, LINE, 1)
for k in range(-1, 4):
    xk = zero + k * unit
    line(xk, by - 4, xk, by + 22, LINE2 if k else T2, 1 if k else 1.5)
    t(xk, by + 30, "0" if k == 0 else f"{'−' if k < 0 else ''}{abs(k)}x", MONO(10 * K * 0.62), T3, anchor="ma")
# comprado: SOXL 1,5x (azul cheio) + CRWU 0,82x (azul mais claro)
seg = [(1.5, INFO), (0.82, mix(INFO, SURF, 0.42))]
xc = zero
for v, c in seg:
    rr(xc + 1, by, xc + v * unit - 1, by + 18, 4, fill=c)
    xc += v * unit
# vendido: nada (fiel vazio)
rr(zero - unit, by + 6, zero - 2, by + 12, 3, fill=mix(VIOLET, SURF, 0.86))
t(zero - unit, by - 22, "vendido", SANS(10 * K * 0.62), T3)
t(bx1, by - 22, "comprado", SANS(10 * K * 0.62), T3, anchor="ra")

# bruta · líquida · caixa
yy3 = by + 70
cells = [("Bruta", "2,3x"), ("Líquida", "+2,3x"), ("Caixa", "8%")]
cw = (bx1 - bx0) / 3
for i, (a, b) in enumerate(cells):
    x0 = bx0 + i * cw
    t(x0, yy3, a, SANS(11 * K * 0.62), T3)
    t(x0, yy3 + 24, b, MONOB(15 * K * 0.62), TEXT)
line(X(P), yy3 + 76, bx1, yy3 + 76, LINE)

# 2. por estratégia
yy = yy3 + 104
t(X(P), yy, "POR ESTRATÉGIA", MONO(10 * K * 0.62), T3, spacing=2.2)
strat = [
    ("Alavancado comprado", "SOXL 3x · CRWU 2x", "US$ 9,2 mil", "92%", "+2,3x", INFO),
    ("Caixa US$", "", "US$ 0,8 mil", "8%", "0x", MUTE),
]
ry = yy + 34
for lab, sub, val, w, nx, c in strat:
    rr(X(P), ry + 4, X(P) + 6, ry + 44, 3, fill=c)
    t(X(P) + 20, ry, lab, SANS(14 * K * 0.62), TEXT)
    if sub:
        t(X(P) + 20, ry + 28, sub, MONO(11 * K * 0.62), T3)
    t(bx1, ry, val, MONO(13 * K * 0.62), TEXT, anchor="ra")
    t(bx1, ry + 28, f"{w} · {nx}", MONO(11 * K * 0.62), T3, anchor="ra")
    ry += 74
line(X(P), ry + 6, bx1, ry + 6, LINE)

# 3. por subjacente (nocional com sinal)
yy = ry + 34
t(X(P), yy, "POR SUBJACENTE · NOCIONAL", MONO(10 * K * 0.62), T3, spacing=2.2)
und = [("Semicondutores", "SOXL", 1.5, "US$ 15,0 mil"), ("CoreWeave", "CRWU", 0.82, "US$ 8,2 mil")]
ry = yy + 36
for name, sy, v, val in und:
    t(X(P), ry, name, SANS(13 * K * 0.62), TEXT)
    t(X(P) + tw(name, SANS(13 * K * 0.62)) + 10, ry + 3, sy, MONO(10 * K * 0.62), T3)
    t(bx1, ry, f"{val} · +{str(v).replace('.', ',')}x", MONO(12 * K * 0.62), T2, anchor="ra")
    full = bx1 - X(P)
    rr(X(P), ry + 30, bx1, ry + 38, 4, fill=SURF2)
    rr(X(P), ry + 30, X(P) + full * v / 3, ry + 38, 4, fill=INFO)
    ry += 70
line(X(P), ry + 4, bx1, ry + 4, LINE)

# 4. Brasil por indexador
yy = ry + 32
t(X(P), yy, "BRASIL POR INDEXADOR", MONO(10 * K * 0.62), T3, spacing=2.2)
t(bx1, yy - 2, "R$ 41,0 mil", MONO(12 * K * 0.62), T2, anchor="ra")
idx = [("Pós (CDI)", 0.608, ACC), ("Inflação (IPCA)", 0.107, mix(ACC, SURF, 0.3)), ("Pré", 0.122, mix(ACC, SURF, 0.5)), ("Câmbio", 0.139, mix(ACC, SURF, 0.66)), ("Caixa", 0.024, MUTE)] # noqa: E501
by4 = yy + 34
xc = X(P)
full = bx1 - X(P)
for i, (lab, w, c) in enumerate(idx):
    x1 = xc + full * w
    rr(xc + (1 if i else 0), by4, x1 - 1, by4 + 12, 3, fill=c)
    xc = x1
ly = by4 + 34
col = 0
for i, (lab, w, c) in enumerate(idx):
    lx = X(P) + (i % 2) * (full / 2)
    if i and i % 2 == 0:
        ly += 34
    rr(lx, ly + 6, lx + 14, ly + 20, 3, fill=c)
    e = t(lx + 24, ly, lab, SANS(12 * K * 0.62), TEXT)
    t(e + 10, ly + 2, f"{round(w * 100)}%", MONOB(11 * K * 0.62), T2)
line(X(P), ly + 56, bx1, ly + 56, LINE)

# 5. moeda
yy = ly + 82
t(X(P), yy, "MOEDA", MONO(10 * K * 0.62), T3, spacing=2.2)
t(X(P), yy + 26, "59% em dólar", SANS(15 * K * 0.62), TEXT)
t(bx1, yy + 28, "exterior + fundo cambial", SANS(11 * K * 0.62), T3, anchor="ra")
rr(X(P), yy + 70, bx1, yy + 80, 4, fill=mix(ACC, SURF, 0.55))
rr(X(P), yy + 70, X(P) + full * 0.59, yy + 80, 4, fill=INFO)
t(X(P), yy + 96, "US$", MONO(10 * K * 0.62), INFO)
t(bx1, yy + 96, "R$", MONO(10 * K * 0.62), ACC, anchor="ra")

# ── notas de leitura (à direita) ────────────────────────────────────────────────────────────────────────────────
NX = CX + CW + 96
notes = [
    (CY + 104 * K, "I", "Força, não saldo", "valor × alavancagem × direção;\no zero é o fiel da balança"),
    (CY + 104 * K + 300, "II", "Estratégia", "o que produz a força:\nalavancado, inverso, 1x, caixa"),
    (CY + 104 * K + 520, "III", "Subjacente", "para onde a força vai:\níndice ou ação de fato"),
    (CY + 104 * K + 730, "IV", "Indexador", "o Brasil pelo que o remunera:\nCDI, IPCA, pré, câmbio"),
    (CY + 104 * K + 960, "V", "Moeda", "quanto do total anda\ncom o dólar"),
]
for ny, roman, head, body in notes:
    line(NX - 44, ny + 14, NX - 16, ny + 14, LINE2, 1)
    t(NX, ny, roman, MONO(12), ACC, spacing=1.5)
    t(NX + 36, ny - 6, head, SERIF(30), TEXT)
    for j, ln in enumerate(body.split("\n")):
        t(NX + 36, ny + 34 + j * 24, ln, SANS(15), T2)

# cores: legenda do sistema
LY = CY + 1200
t(NX, LY, "UMA COR, UM SENTIDO", MONO(11), T3, spacing=2.4)
sw = [(INFO, "comprado"), (VIOLET, "vendido / inverso"), (MUTE, "parado"), (ACC, "Brasil")]
for i, (c, lab) in enumerate(sw):
    yy = LY + 36 + i * 34
    rr(NX, yy + 4, NX + 18, yy + 22, 4, fill=c)
    t(NX + 32, yy, lab, SANS(16), T2)
t(NX, LY + 200, "verde e vermelho: só variação", SERIFI(18), T3)

# rodapé
line(M, H - 92, W - M, H - 92, LINE)
t(M, H - 70, "Prumo Noturno · Pêndulo · valores de exemplo", MONO(11), T3, spacing=1.2)
t(W - M, H - 70, "material educacional, não é recomendação", MONO(11), T3, anchor="ra", spacing=1.2)

img.save(OUT, optimize=True)
print(OUT)
