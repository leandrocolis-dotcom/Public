# Gera docs/design/fio-quieto-canvas.png ("Fio Quieto"): o dado fala, o controle cala. Réguas de 6 px sobre
# trilhos, um único controle discreto sempre no canto superior direito, cinzas de ardósia em três alturas.
# Uso: python3 docs/design/build-fio-quieto.py <pasta das fontes>
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = sys.argv[1] if len(sys.argv) > 1 else "fonts"
S = 2
W, H = 2400, 3200
BG = (8, 11, 18)
SURF = (15, 20, 31)
SURF3 = (30, 37, 52)
LINE = (34, 42, 58)
T1, T2, T3 = (233, 238, 248), (150, 160, 182), (98, 108, 130)
BUY, SELL, PERI = (102, 214, 160), (240, 128, 150), (140, 155, 255)


def f(name, size):
    return ImageFont.truetype(f"{FONTS}/{name}", size * S)


img = Image.new("RGB", (W * S, H * S), BG)
d = ImageDraw.Draw(img)


def R(x0, y0, x1, y1, r, fill=None, outline=None, w=1):
    d.rounded_rectangle([x0 * S, y0 * S, x1 * S, y1 * S], r * S, fill=fill, outline=outline, width=w * S)


# grade de pontos muito fraca (o campo silencioso)
for y in range(80, H, 64):
    for x in range(80, W, 64):
        d.ellipse([(x - 1.2) * S, (y - 1.2) * S, (x + 1.2) * S, (y + 1.2) * S], fill=(18, 23, 34))

# título
d.text((200 * S, 230 * S), "FIO QUIETO", font=f("InstrumentSans-Bold.ttf", 46), fill=T2, spacing=0)
d.text((200 * S, 300 * S), "o dado fala · o controle cala", font=f("InstrumentSerif-Italic.ttf", 64), fill=T3)

# quadro principal
X0, Y0, X1 = 200, 520, 2200
rows = [("Financeiro", .13), ("Utilities", .05), ("Imobiliário", .02), ("Energia", 0.0), ("Saúde", -.01),
        ("Cons. básico", -.07), ("Industriais", -.17), ("Cons. discr.", -.18), ("Comunicação", -.46),
        ("Tecnologia", -.62)]
RH = 150
Y1 = Y0 + 150 + RH * len(rows) + 40
R(X0, Y0, X1, Y1, 28, fill=SURF, outline=LINE, w=2)
d.text(((X0 + 60) * S, (Y0 + 52) * S), "SETORES EUA", font=f("InstrumentSans-Bold.ttf", 36), fill=T2)
# o único controle: canto superior direito, sem caixa
cx, cy = X1 - 64, Y0 + 74
d.line([(cx - 14) * S, cy * S, (cx + 14) * S, cy * S], fill=T3, width=4 * S)
# anel fantasma da área de toque (40 px), desenhado só como sussurro
d.ellipse([(cx - 40) * S, (cy - 40) * S, (cx + 40) * S, (cy + 40) * S], outline=(24, 30, 44), width=2 * S)

mono = f("GeistMono-Regular.ttf", 38)
name = f("InstrumentSans-Regular.ttf", 42)
small = f("InstrumentSans-Regular.ttf", 30)
mx = max(abs(v) for _, v in rows)
bx0, bx1 = X0 + 1180, X1 - 80
for i, (n, v) in enumerate(rows):
    y = Y0 + 150 + i * RH
    d.line([(X0 + 2) * S, y * S, (X1 - 2) * S, y * S], fill=LINE, width=2 * S)
    d.text(((X0 + 60) * S, (y + 34) * S), n, font=name, fill=T1)
    d.text(((X0 + 60) * S, (y + 88) * S), "pós 20:30", font=small, fill=T3)
    col = BUY if v > 0 else SELL if v < 0 else T2
    txt = f"{'+' if v > 0 else ''}{v:.2f}%"
    tw = d.textlength(txt, font=mono)
    d.text(((bx0 - 60) * S - tw, (y + 52) * S), txt, font=mono, fill=col)
    cyb = y + RH / 2
    R(bx0, cyb - 3, bx1, cyb + 3, 3, fill=SURF3)  # trilho
    L = max(4, (bx1 - bx0) * abs(v) / mx)
    R(bx0, cyb - 3, bx0 + L, cyb + 3, 3, fill=col if v else T3)  # régua

# rodapé: a gramática dos degraus
gy = Y1 + 260
d.text((200 * S, gy * S), "8 · 10 · 12 · 28 · 40", font=f("GeistMono-Regular.ttf", 44), fill=T3)
for k, s in enumerate([8, 10, 12, 28, 40]):
    x = 200 + k * 180
    R(x, gy + 110, x + s * 2.4, gy + 110 + s * 2.4, min(10, s / 2), outline=PERI if s == 28 else LINE, w=2)
d.text((200 * S, (gy + 320) * S), "um canto · um gesto · nenhuma moldura sem razão",
       font=f("InstrumentSerif-Italic.ttf", 48), fill=T2)

img.resize((W, H), Image.LANCZOS).save("docs/design/fio-quieto-canvas.png", optimize=True)
print("ok")
