# Gera docs/design/fio-quieto-auditoria.png: o mapa da auditoria "Fio Quieto" (11/12/2026), antes × depois
# de cada elemento padronizado, no mesmo campo silencioso da folha principal.
# Uso: python3 docs/design/build-fio-quieto-auditoria.py <pasta das fontes>
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = sys.argv[1] if len(sys.argv) > 1 else "fonts"
S = 2
W, H = 2400, 3000
BG, SURF, SURF2, SURF3, LINE = (8, 11, 18), (15, 20, 31), (21, 27, 40), (30, 37, 52), (34, 42, 58)
T1, T2, T3 = (233, 238, 248), (150, 160, 182), (98, 108, 130)
BUY, SELL, PERI, WAIT = (102, 214, 160), (240, 128, 150), (140, 155, 255), (232, 190, 110)


def f(n, s):
    return ImageFont.truetype(f"{FONTS}/{n}", s * S)


img = Image.new("RGB", (W * S, H * S), BG)
d = ImageDraw.Draw(img)


def R(a, b, c, e, r, fill=None, outline=None, w=1):
    d.rounded_rectangle([a * S, b * S, c * S, e * S], r * S, fill=fill, outline=outline, width=w * S)


def T(x, y, s, font, fill):
    d.text((x * S, y * S), s, font=font, fill=fill)


for y in range(80, H, 64):
    for x in range(80, W, 64):
        d.ellipse([(x - 1.2) * S, (y - 1.2) * S, (x + 1.2) * S, (y + 1.2) * S], fill=(18, 23, 34))

T(200, 200, "FIO QUIETO · AUDITORIA", f("InstrumentSans-Bold.ttf", 40), T2)
T(200, 262, "antes, o controle gritava · depois, o dado fala", f("InstrumentSerif-Italic.ttf", 54), T3)
mono = f("JetBrainsMono-Regular.ttf", 17)
lab = f("InstrumentSans-Regular.ttf", 22)
X0, X1, MID = 200, 2200, 1200
rows = 8
top, rh = 420, 300


def frame(i, name):
    y = top + i * rh
    d.line([X0 * S, y * S, X1 * S, y * S], fill=LINE, width=S)
    T(X0, y + 18, f"{i + 1:02d}", mono, T3)
    T(X0 + 60, y + 14, name, lab, T2)
    T(MID - 160, y + 18, "antes", mono, SELL)
    T(X1 - 120, y + 18, "depois", mono, BUY)
    return y + 70


def box(x, y, w, h):
    R(x, y, x + w, y + h, 14, fill=SURF, outline=LINE)


# 1 barras dos setores
y = frame(0, "Barras dos Setores")
box(X0, y, 900, 180)
for k, v in enumerate([0.8, 0.55, 0.35]):
    R(X0 + 40, y + 30 + k * 48, X0 + 40 + 700 * v, y + 64 + k * 48, 17, fill=SURF3)
box(MID + 100, y, 900, 180)
for k, v in enumerate([0.8, 0.55, 0.35]):
    R(MID + 140, y + 44 + k * 48, MID + 840, y + 50 + k * 48, 3, fill=SURF3)
    R(MID + 140, y + 44 + k * 48, MID + 140 + 700 * v, y + 50 + k * 48, 3, fill=BUY if k != 2 else SELL)

# 2 recolher
y = frame(1, "Botão de recolher")
box(X0, y, 900, 180)
R(X0 + 24, y + 20, X0 + 84, y + 64, 10, fill=SURF3, outline=T3)
T(X0 + 45, y + 22, "–", lab, T1)
R(X0 + 40, y + 90, X0 + 500, y + 104, 4, fill=SURF2)
box(MID + 100, y, 900, 180)
R(MID + 140, y + 30, MID + 560, y + 44, 4, fill=SURF2)
T(MID + 950, y + 22, "–", lab, T3)

# 3 pílula de alertas
y = frame(2, "Pílula de alertas")
box(X0, y, 900, 180)
R(X0 + 30, y + 50, X0 + 860, y + 130, 40, fill=SURF2, outline=LINE)
T(X0 + 380, y + 76, "! 3 alertas", lab, WAIT)
box(MID + 100, y, 900, 180)
R(MID + 140, y + 72, MID + 320, y + 108, 18, fill=SURF2, outline=LINE)
T(MID + 160, y + 76, "! 3 alertas", f("InstrumentSans-Regular.ttf", 18), WAIT)

# 4 busca
y = frame(3, "Campo de busca")
box(X0, y, 900, 180)
d.line([(X0 + 40) * S, (y + 110) * S, (X0 + 420) * S, (y + 110) * S], fill=T3, width=S)
T(X0 + 40, y + 70, "Buscar ticker", lab, T3)
box(MID + 100, y, 900, 180)
R(MID + 140, y + 60, MID + 560, y + 120, 10, fill=SURF2, outline=PERI, w=2)
T(MID + 160, y + 74, "Buscar ticker", lab, T3)

# 5 botões de menu
y = frame(4, "Botões de menu")
box(X0, y, 900, 180)
T(X0 + 40, y + 70, "Escolher ativos     Estado", lab, T1)
box(MID + 100, y, 900, 180)
R(MID + 140, y + 60, MID + 380, y + 120, 10, outline=LINE, w=2)
T(MID + 160, y + 74, "Escolher ativos", lab, T1)
R(MID + 410, y + 60, MID + 560, y + 120, 10, outline=LINE, w=2)
T(MID + 430, y + 74, "Estado", lab, T1)

for tx, ty in [(X0 + 352, y + 82), (MID + 525, y + 82)]:
    d.polygon([(tx * S, ty * S), ((tx + 14) * S, ty * S), ((tx + 7) * S, (ty + 9) * S)], fill=T1)

# 6 filtros no celular
y = frame(5, "Filtros no celular")
box(X0, y, 900, 180)
for k in range(5):
    R(X0 + 40 + k * 200, y + 60, X0 + 220 + k * 200, y + 110, 25, outline=LINE, w=2)
d.rectangle([(X0 + 870) * S, (y + 40) * S, (X0 + 1000) * S, (y + 140) * S], fill=BG)
box(MID + 100, y, 900, 180)
for k in range(5):
    cx, cy = MID + 140 + (k % 3) * 200, y + 30 + (k // 3) * 70
    R(cx, cy, cx + 180, cy + 50, 25, outline=LINE, w=2)

# 7 números da Início
y = frame(6, "Números da Início")
box(X0, y, 900, 180)
T(X0 + 40, y + 40, "US$ 31,97", f("JetBrainsMono-Regular.ttf", 34), T1)
T(X0 + 40, y + 90, "0", f("JetBrainsMono-Regular.ttf", 34), T1)
box(MID + 100, y, 900, 180)
T(MID + 140, y + 60, "US$ 31,970", f("JetBrainsMono-Regular.ttf", 34), T1)

# 8 P&L
y = frame(7, "Quadro do P&L")
box(X0, y, 900, 180)
T(X0 + 40, y + 50, "Meta +0.50% = US$ 160faltam US$ 160", f("InstrumentSans-Regular.ttf", 20), T2)
T(X0 + 40, y + 90, "limite −US$ 1600meta US$ 160", f("InstrumentSans-Regular.ttf", 20), T2)
box(MID + 100, y, 900, 180)
R(MID + 140, y + 60, MID + 960, y + 72, 6, fill=SURF3)
R(MID + 540, y + 56, MID + 548, y + 76, 2, fill=SELL)
T(MID + 140, y + 100, "limite −US$ 160", mono, T3)
T(MID + 840, y + 100, "meta US$ 160", mono, T3)

T(200, H - 140, "Pêndulo · 11/12/2026 · regras em docs/design/FIO-QUIETO.md", mono, T3)
img.save("docs/design/fio-quieto-auditoria.png")
