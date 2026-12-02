# Gera docs/design/janela-canvas.png ("Janela Suspensa"): o detalhe do ativo como janela central móvel, com
# régua lateral de preço, mira, ferramentas de desenho e indicadores. Valores de EXEMPLO (série sintética).
# Uso: python3 docs/design/build-janela.py <pasta das fontes>
import math
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = sys.argv[1] if len(sys.argv) > 1 else "fonts"
S = 2
W, H = 2400, 1640
BG = (7, 10, 18)
SURF = (15, 21, 36)
SURF2 = (21, 28, 47)
LINE = (31, 42, 68)
TEXT = (232, 237, 248)
TEXT2 = (154, 167, 194)
TEXT3 = (121, 134, 163)
MINT = (61, 220, 151)
CORAL = (255, 112, 136)
AMBER = (245, 185, 76)
PERI = (140, 155, 255)
INFO = (108, 180, 255)


def F(name, size):
    return ImageFont.truetype(f"{FONTS}/{name}", int(size * S))


SERIF = "InstrumentSerif-Regular.ttf"
SANS = "InstrumentSans-Regular.ttf"
SANSB = "InstrumentSans-Bold.ttf"
MONO = "GeistMono-Regular.ttf"

img = Image.new("RGB", (W * S, H * S), BG)
d = ImageDraw.Draw(img, "RGBA")


def s(v):
    return int(round(v * S))


def rect(x0, y0, x1, y1, r=0, fill=None, outline=None, width=1):
    d.rounded_rectangle([s(x0), s(y0), s(x1), s(y1)], radius=s(r), fill=fill, outline=outline, width=s(width))


def line(pts, fill, width=1.0, dash=None):
    pts = [(s(x), s(y)) for x, y in pts]
    if not dash:
        d.line(pts, fill=fill, width=max(1, s(width)), joint="curve")
        return
    on, off = dash
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, y1 - y0)
        if L == 0:
            continue
        t = 0.0
        while t < L:
            a, b = t, min(L, t + s(on))
            d.line([(x0 + (x1 - x0) * a / L, y0 + (y1 - y0) * a / L), (x0 + (x1 - x0) * b / L, y0 + (y1 - y0) * b / L)], fill=fill, width=max(1, s(width)))  # noqa: E501
            t += s(on + off)


def text(x, y, t, font, fill, anchor="la"):
    d.text((s(x), s(y)), t, font=font, fill=fill, anchor=anchor)


# ── fundo: o app por trás, escurecido e fora de foco ──
for i in range(4):
    for j in range(3):
        rect(70 + i * 575, 120 + j * 500, 70 + i * 575 + 530, 120 + j * 500 + 450, 18, fill=SURF, outline=LINE)
        for k in range(5):
            rect(100 + i * 575, 170 + j * 500 + k * 62, 100 + i * 575 + 300 - k * 40, 170 + j * 500 + k * 62 + 16, 8, fill=SURF2)  # noqa: E501
img = img.filter(ImageFilter.GaussianBlur(s(7)))
d = ImageDraw.Draw(img, "RGBA")
d.rectangle([0, 0, W * S, H * S], fill=(3, 5, 10, 168))

# ── a janela ──
X0, Y0, X1, Y1 = 330, 110, 2070, 1530
shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
ImageDraw.Draw(shadow).rounded_rectangle([s(X0 + 10), s(Y0 + 40), s(X1 - 10), s(Y1 + 30)], radius=s(28), fill=(0, 0, 0, 210))  # noqa: E501
shadow = shadow.filter(ImageFilter.GaussianBlur(s(40)))
img.paste(shadow, (0, 0), shadow)
d = ImageDraw.Draw(img, "RGBA")
rect(X0, Y0, X1, Y1, 22, fill=BG, outline=LINE, width=1.5)

# puxador
rect((X0 + X1) / 2 - 34, Y0 + 12, (X0 + X1) / 2 + 34, Y0 + 17, 3, fill=(121, 134, 163, 140))

# topo
P = 44
text(X0 + P, Y0 + 40, "NVDA", F(SERIF, 64), TEXT)
text(X0 + P + 190, Y0 + 68, "NVIDIA Corp · Nasdaq · USD", F(SANS, 19), TEXT2)
text(X0 + P, Y0 + 128, "184.62", F(MONO, 52), TEXT)
text(X0 + P + 236, Y0 + 150, "▲ +2.41%  (+4.35)", F(MONO, 22), MINT)
d.ellipse([s(X0 + P + 470), s(Y0 + 158), s(X0 + P + 480), s(Y0 + 168)], fill=MINT)
text(X0 + P + 490, Y0 + 151, "live", F(SANS, 18), MINT)
# fechar
cx, cy = X1 - 52, Y0 + 58
d.ellipse([s(cx - 22), s(cy - 22), s(cx + 22), s(cy + 22)], fill=SURF2)
line([(cx - 7, cy - 7), (cx + 7, cy + 7)], TEXT, 2)
line([(cx + 7, cy - 7), (cx - 7, cy + 7)], TEXT, 2)

# fichas com balão
chips = [("Valor de mercado", "4.5 T"), ("P/L", "52.3"), ("Beta", "1.71"), ("Div. yield", "0.02%"), ("Liquidez", "Alta")]
cx = X1 - P
chip_pos = []
for lb, v in reversed(chips):
    wv = d.textlength(v, font=F(MONO, 20)) / S
    wl = d.textlength(lb, font=F(SANS, 15)) / S
    w = max(wv, wl) + 34
    rect(cx - w, Y0 + 122, cx, Y0 + 190, 12, fill=SURF, outline=LINE)
    text(cx - w + 17, Y0 + 132, lb, F(SANS, 15), TEXT3)
    text(cx - w + 17, Y0 + 156, v, F(MONO, 20), MINT if v == "Alta" else TEXT)
    chip_pos.append((lb, cx - w, cx))
    cx -= w + 10
# balão de uma ficha (P/L)
lb, a, b = next(c for c in chip_pos if c[0] == "P/L")
bx0, by0 = a - 120, Y0 + 204
rect(bx0, by0, bx0 + 330, by0 + 92, 12, fill=SURF2, outline=(140, 155, 255, 120))
d.polygon([(s((a + b) / 2 - 9), s(by0)), (s((a + b) / 2 + 9), s(by0)), (s((a + b) / 2), s(by0 - 9))], fill=SURF2)
text(bx0 + 16, by0 + 14, "Preço ÷ lucro de 12 meses.", F(SANS, 16), TEXT)
text(bx0 + 16, by0 + 40, "Projetado: 31.0 · setor: 34", F(MONO, 15), TEXT2)
text(bx0 + 16, by0 + 64, "toque para fixar", F(SANS, 13), TEXT3)

# ── barra de ferramentas ──
TY = Y0 + 236
wins = ["1D", "5D", "1M", "3M", "6M", "1A", "2A", "5A"]
x = X0 + P
for wl in wins:
    on = wl == "6M"
    rect(x, TY, x + 54, TY + 40, 10, fill=SURF2 if on else None, outline=(140, 155, 255) if on else LINE)
    text(x + 27, TY + 20, wl, F(MONO, 16), TEXT if on else TEXT2, "mm")
    x += 62
# ferramentas (glifos de traço fino)
tools = ["mira", "horiz", "tend", "regua", "fib", "apagar"]
x = X0 + P
ty = TY + 66
for t in tools:
    gy = ty + 20
    on = t == "regua"
    rect(x, ty, x + 44, ty + 40, 10, fill=(140, 155, 255, 40) if on else None, outline=PERI if on else LINE)
    c = PERI if on else TEXT2
    mx = x + 22
    if t == "mira":
        line([(mx - 10, gy), (mx + 10, gy)], c, 1.4)
        line([(mx, gy - 10), (mx, gy + 10)], c, 1.4)
    elif t == "horiz":
        line([(mx - 12, gy), (mx + 12, gy)], c, 1.6)
        d.ellipse([s(mx - 3), s(gy - 3), s(mx + 3), s(gy + 3)], fill=c)
    elif t == "tend":
        line([(mx - 11, gy + 9), (mx + 11, gy - 9)], c, 1.6)
    elif t == "regua":
        line([(mx - 11, gy + 9), (mx - 11, gy - 9)], c, 1.4)
        line([(mx - 11, gy - 9), (mx + 11, gy - 9)], c, 1.4)
        for k in range(4):
            line([(mx - 11 + k * 7, gy - 9), (mx - 11 + k * 7, gy - 4)], c, 1.2)
    elif t == "fib":
        for k, yy in enumerate((-9, -3, 3, 9)):
            line([(mx - 12 + k * 2, gy + yy), (mx + 12, gy + yy)], c, 1.2)
    elif t == "apagar":
        line([(mx - 8, gy - 8), (mx + 8, gy + 8)], c, 1.4)
        line([(mx + 8, gy - 8), (mx - 8, gy + 8)], c, 1.4)
    ty += 50
# indicadores
x = X0 + P + len(wins) * 62 + 30
for lb, col, on in [("MM20", PERI, False), ("MM50", INFO, True), ("MM200", AMBER, True), ("Bollinger", TEXT2, True), ("IFR", TEXT2, True)]:  # noqa: E501
    w = d.textlength(lb, font=F(SANS, 15)) / S + 34
    rect(x, TY + 4, x + w, TY + 36, 16, fill=SURF if on else None, outline=LINE)
    d.ellipse([s(x + 11), s(TY + 16), s(x + 19), s(TY + 24)], fill=col if on else None, outline=col)
    text(x + 25, TY + 20, lb, F(SANS, 15), TEXT if on else TEXT3, "lm")
    x += w + 8

# ── gráfico ──
CX0, CY0, CX1, CY1 = X0 + P + 64, TY + 66, X1 - P - 98, Y0 + 1010
RX = CX1  # régua lateral
random.seed(11)
N = 126
pts = []
p = 150.0
for i in range(N):
    drift = 0.0035 if i > 40 else -0.002
    p *= 1 + drift + random.gauss(0, 0.017)
    pts.append(p)
k_ = 184.62 / pts[-1]
pts = [v * k_ for v in pts]
lo, hi = min(pts) * 0.96, max(pts) * 1.03


def X(i):
    return CX0 + (CX1 - CX0) * i / (N - 1)


def Y(v):
    return CY1 - (CY1 - CY0) * (v - lo) / (hi - lo)


def sma(a, k):
    return [None if i < k - 1 else sum(a[i - k + 1:i + 1]) / k for i in range(len(a))]


# grade
for k in range(6):
    v = lo + (hi - lo) * k / 5
    line([(CX0, Y(v)), (CX1, Y(v))], (31, 42, 68, 200), 1)
    text(RX + 14, Y(v), f"{v:.0f}", F(MONO, 15), TEXT3, "lm")
line([(RX, CY0), (RX, CY1)], LINE, 1.2)
for k in range(6):
    xx = CX0 + (CX1 - CX0) * k / 5
    line([(xx, CY1), (xx, CY1 + 6)], LINE, 1)
    text(xx, CY1 + 22, ["jun", "jul", "ago", "set", "out", "nov"][k], F(SANS, 14), TEXT3, "mm")
# Bollinger 20,2
m20 = sma(pts, 20)
up, dn = [], []
for i in range(N):
    if m20[i] is None:
        continue
    sd = (sum((pts[j] - m20[i]) ** 2 for j in range(i - 19, i + 1)) / 20) ** 0.5
    up.append((X(i), Y(m20[i] + 2 * sd)))
    dn.append((X(i), Y(m20[i] - 2 * sd)))
d.polygon([(s(x), s(y)) for x, y in up + dn[::-1]], fill=(154, 167, 194, 18))
line(up, (154, 167, 194, 90), 1, (4, 4))
line(dn, (154, 167, 194, 90), 1, (4, 4))
m50 = sma(pts, 50)
line([(X(i), Y(v)) for i, v in enumerate(m50) if v], INFO, 1.4)
m200 = [v * 0.0 + pts[0] * (1 + 0.0009 * i) for i, v in enumerate(pts)]
line([(X(i), Y(v)) for i, v in enumerate(m200)], AMBER, 1.4)
# preço
line([(X(i), Y(v)) for i, v in enumerate(pts)], TEXT, 2.2)

# Fibonacci entre mínimo e máximo
imin = min(range(N), key=lambda i: pts[i])
imax = max(range(N), key=lambda i: pts[i])
for lv in (0, 0.236, 0.382, 0.5, 0.618, 1):
    v = pts[imax] - (pts[imax] - pts[imin]) * lv
    line([(X(imin), Y(v)), (X(N - 1), Y(v))], (140, 155, 255, 90), 1, (2, 5))
    text(X(imin) - 8, Y(v), f"{lv * 100:.1f}%", F(MONO, 13), (140, 155, 255, 200), "rm")
# linha de tendência
a_i, b_i = 44, 104
line([(X(a_i), Y(pts[a_i]) + 6), (X(N - 1), Y(pts[a_i]) + 6 + (Y(pts[b_i]) - Y(pts[a_i])) * (N - 1 - a_i) / (b_i - a_i))], PERI, 2)
for i in (a_i, b_i):
    d.ellipse([s(X(i) - 6), s(Y(pts[i]) + 6 - 6), s(X(i) + 6), s(Y(pts[i]) + 6 + 6)], outline=PERI, width=s(2), fill=BG)
# linha horizontal
hv = pts[imin] + (pts[imax] - pts[imin]) * 0.30
line([(CX0, Y(hv)), (CX1, Y(hv))], CORAL, 1.4)
rect(RX + 4, Y(hv) - 15, RX + 92, Y(hv) + 15, 6, fill=CORAL)
text(RX + 48, Y(hv), f"{hv:.2f}", F(MONO, 15), BG, "mm")
# régua de variação
r0, r1 = 70, 98
rx0, rx1, ry0, ry1 = X(r0), X(r1), Y(pts[r0]), Y(pts[r1])
d.rectangle([s(rx0), s(min(ry0, ry1)), s(rx1), s(max(ry0, ry1))], fill=(61, 220, 151, 26))
line([(rx0, ry0), (rx1, ry1)], MINT, 1.2, (4, 3))
chg = pts[r1] / pts[r0] - 1
bx, byy = rx1 + 14, min(ry0, ry1) - 4
rect(bx, byy, bx + 170, byy + 66, 10, fill=SURF2, outline=MINT)
text(bx + 14, byy + 10, f"+{chg * 100:.2f}%  +{pts[r1] - pts[r0]:.2f}", F(MONO, 16), MINT)
text(bx + 14, byy + 38, f"{r1 - r0} pregões", F(SANS, 14), TEXT2)
# mira
mi = 116
mx, my = X(mi), Y(pts[mi])
line([(mx, CY0), (mx, CY1)], (233, 238, 248, 110), 1, (3, 4))
line([(CX0, my), (CX1, my)], (233, 238, 248, 110), 1, (3, 4))
d.ellipse([s(mx - 5), s(my - 5), s(mx + 5), s(my + 5)], fill=TEXT, outline=BG, width=s(2))
rect(RX + 4, my - 15, RX + 92, my + 15, 6, fill=TEXT)
text(RX + 48, my, f"{pts[mi]:.2f}", F(MONO, 15), BG, "mm")
rect(mx - 56, CY1 + 6, mx + 56, CY1 + 36, 6, fill=TEXT)
text(mx, CY1 + 21, "14 nov 2026", F(MONO, 14), BG, "mm")
# último preço na régua
ly = Y(pts[-1])
line([(X(N - 1), ly), (RX, ly)], MINT, 1, (2, 3))
rect(RX + 4, ly - 15, RX + 92, ly + 15, 6, fill=MINT)
text(RX + 48, ly, f"{pts[-1]:.2f}", F(MONO, 15), BG, "mm")

# ── painel do IFR ──
IY0, IY1 = CY1 + 56, CY1 + 176
rect(CX0, IY0, CX1, IY1, 0, outline=LINE)
for lv, col in ((70, CORAL), (30, MINT)):
    yy = IY1 - (IY1 - IY0) * lv / 100
    line([(CX0, yy), (CX1, yy)], col + (110,), 1, (3, 4))
    text(RX + 14, yy, str(lv), F(MONO, 14), TEXT3, "lm")
d.rectangle([s(CX0), s(IY1 - (IY1 - IY0) * 0.7), s(CX1), s(IY1 - (IY1 - IY0) * 0.3)], fill=(140, 155, 255, 12))
gains = []
rsi = []
ag = al = None
for i in range(1, N):
    ch = pts[i] - pts[i - 1]
    g, l_ = max(ch, 0), max(-ch, 0)
    if ag is None:
        ag, al = g, l_
    else:
        ag, al = (ag * 13 + g) / 14, (al * 13 + l_) / 14
    rsi.append(100 - 100 / (1 + ag / al) if al else 100)
line([(X(i + 1), IY1 - (IY1 - IY0) * v / 100) for i, v in enumerate(rsi) if i > 13], PERI, 1.4)
text(CX0, IY0 - 4, "IFR 14", F(SANS, 14), TEXT3, "ls")
text(CX0 + 60, IY0 - 4, f"{rsi[-1]:.0f}", F(MONO, 14), TEXT, "ls")

# ── faixas ──
FY = IY1 + 50
for k, (lb, a, b, v) in enumerate([("Faixa do dia", 179.8, 186.1, 184.62), ("Faixa de 52 semanas", 79.4, 191.8, 184.62)]):
    x0 = X0 + P + k * 520
    text(x0, FY, lb, F(SANS, 15), TEXT3)
    yb = FY + 36
    rect(x0, yb, x0 + 470, yb + 5, 3, fill=SURF2)
    px_ = x0 + 470 * (v - a) / (b - a)
    rect(x0, yb, px_, yb + 5, 3, fill=(61, 220, 151, 150))
    d.ellipse([s(px_ - 7), s(yb - 4.5), s(px_ + 7), s(yb + 9.5)], fill=TEXT, outline=BG, width=s(2))
    text(x0, yb + 22, f"{a:.2f}", F(MONO, 14), TEXT3)
    text(x0 + 470, yb + 22, f"{b:.2f}", F(MONO, 14), TEXT3, "ra")
# tendência e decisão (chips)
x0 = X0 + P + 1060
text(x0, FY, "Leitura", F(SANS, 15), TEXT3)
for k, (t, col) in enumerate([("Acima da MM200", MINT), (f"IFR {rsi[-1]:.0f} · {'esticado' if rsi[-1] >= 70 else 'neutro'}", AMBER if rsi[-1] >= 70 else TEXT2), ("Esperar recuo", TEXT2)]):
    w = d.textlength(t, font=F(SANS, 16)) / S + 30
    xx = x0 + sum(d.textlength(tt, font=F(SANS, 16)) / S + 40 for tt, _ in [("Acima da MM200", 0), (f"IFR {rsi[-1]:.0f} · {'esticado' if rsi[-1] >= 70 else 'neutro'}", 0)][:k])
    rect(xx, FY + 28, xx + w, FY + 62, 17, fill=None, outline=col)
    text(xx + 15, FY + 45, t, F(SANS, 16), col, "lm")

# ── gavetas recolhidas ──
GY = FY + 106
for k, t in enumerate(["Decisão do trader", "Notícias e impacto", "Sobre a empresa", "Analistas e financeiros"]):
    x0 = X0 + P + k * ((X1 - X0 - 2 * P + 12) / 4)
    w = (X1 - X0 - 2 * P + 12) / 4 - 12
    rect(x0, GY, x0 + w, GY + 54, 12, fill=SURF, outline=LINE)
    text(x0 + 18, GY + 27, t, F(SANS, 17), TEXT2, "lm")
    line([(x0 + w - 28, GY + 23), (x0 + w - 21, GY + 31), (x0 + w - 14, GY + 23)], TEXT3, 1.6)

# assinatura
text(W / 2, H - 52, "JANELA SUSPENSA  ·  detalhe do ativo  ·  valores de exemplo", F(MONO, 14), TEXT3, "mm")

img = img.resize((W, H), Image.LANCZOS)
img.save(sys.argv[2] if len(sys.argv) > 2 else "docs/design/janela-canvas.png", optimize=True)
print("ok")
