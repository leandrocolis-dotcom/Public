# Gera grafico-cheio-canvas.png ("Borda Viva"): gráfico do ativo no celular até a borda + tela cheia deitada. Valores de exemplo.
import math, random
from PIL import Image, ImageDraw, ImageFont
F = "/root/.claude/skills/synced/85eefecc-fef2-47c5-ba78-1a52282ac5bf_d4bbedd6-522e-4c86-a390-13dae94f800e/canvas-design/canvas-fonts/"
S = 2; W, H = 1600 * S, 1000 * S
BG, SURF, LINE, TXT, TXT2, TXT3 = "#0b0e13", "#12161d", "#2a313d", "#e9ecf2", "#a6aebc", "#8d96a6"
BUY, PRE = (63, 214, 164), (110, 160, 255)
mono = lambda s: ImageFont.truetype(F + "JetBrainsMono-Regular.ttf", int(s * S))
monob = lambda s: ImageFont.truetype(F + "JetBrainsMono-Bold.ttf", int(s * S))
thin = lambda s: ImageFont.truetype(F + "InstrumentSans-Regular.ttf", int(s * S))
serif = lambda s: ImageFont.truetype(F + "InstrumentSerif-Italic.ttf", int(s * S))
im = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(im, "RGBA")
random.seed(11); n = 220; p = [50.0]
for i in range(1, n): p.append(p[-1] * (1 + 0.004 * math.sin(i / 17) + random.gauss(0, 0.0045) + 0.0003))
avg = 51.4

def plot(L, T, R, B, axis, f):
    lo, hi = min(p) * 0.99, max(p) * 1.01
    X = lambda i: L + (R - L) * i / (n - 1); Y = lambda v: B - (B - T) * (v - lo) / (hi - lo)
    for k in range(5):
        y = T + (B - T) * k / 4; d.line((L, y, R + axis, y), fill=(42, 49, 61, 110), width=S)
        d.text((R + axis - 3 * S, y - 2 * S), f"{hi - (hi - lo) * k / 4:.2f}", font=mono(f), fill=TXT3, anchor="rb")
    ya = Y(avg); x = L
    while x < R: d.line((x, ya, min(x + 6 * S, R), ya), fill=TXT2, width=S); x += 10 * S
    pts = [(X(i), Y(v)) for i, v in enumerate(p)]
    d.line(pts[:40], fill=PRE, width=int(1.6 * S)); d.line(pts[39:], fill=BUY, width=int(1.6 * S))
    for txt, v, fill, fg in [(f"{p[-1]:.2f}", p[-1], BUY, BG), ("PM 51.40", avg, None, TXT2)]:
        fo = monob(f); w = d.textlength(txt, font=fo) + 8 * S; y = Y(v)
        d.rounded_rectangle((R + axis - w, y - 8 * S, R + axis, y + 8 * S), 3 * S, fill=fill, outline=TXT2 if not fill else None, width=S)
        d.text((R + axis - w / 2, y), txt, font=fo, fill=fg, anchor="mm")
    return X, Y

# telefone em pé
px, py, pw, ph = 140 * S, 150 * S, 360 * S, 720 * S
d.rounded_rectangle((px, py, px + pw, py + ph), 44 * S, outline=LINE, width=2 * S, fill=SURF)
d.text((px + 22 * S, py + 70 * S), "SOXS", font=monob(16), fill=TXT)
d.text((px + 22 * S, py + 94 * S), "52.49  −0.8%", font=mono(12), fill=TXT2)
X, Y = plot(px + 14 * S, py + 150 * S, px + pw - 50 * S, py + 470 * S, 46 * S, 8)
cx = X(150); d.line((cx, py + 150 * S, cx, py + 470 * S), fill=(166, 174, 188, 120), width=S)
d.ellipse((cx - 5 * S, Y(p[150]) - 5 * S, cx + 5 * S, Y(p[150]) + 5 * S), outline=TXT, width=S)
ob = (px + 22 * S, py + 160 * S, px + 152 * S, py + 194 * S)
d.rounded_rectangle(ob, 17 * S, fill=(140, 155, 255, 40), outline=(140, 155, 255), width=S)
d.text(((ob[0] + ob[2]) / 2, (ob[1] + ob[3]) / 2), "⤢ Tela cheia", font=thin(13), fill=TXT, anchor="mm")
d.text((px + pw / 2, py + ph + 34 * S), "1 · toque = mira + convite (3 s)", font=mono(11), fill=TXT3, anchor="mm")
d.line((px + pw - 4 * S, py + 130 * S, px + pw - 4 * S, py + 490 * S), fill=(140, 155, 255, 150), width=S)
d.text((px + pw + 10 * S, py + 300 * S), "borda", font=mono(10), fill=TXT3, anchor="lm")

# telefone deitado, tela cheia
lx, ly, lw, lh = 640 * S, 300 * S, 860 * S, 420 * S
d.rounded_rectangle((lx, ly, lx + lw, ly + lh), 44 * S, outline=LINE, width=2 * S, fill=BG)
plot(lx + 40 * S, ly + 40 * S, lx + lw - 70 * S, ly + lh - 50 * S, 58 * S, 10)
d.ellipse((lx + lw - 96 * S, ly + 18 * S, lx + lw - 52 * S, ly + 62 * S), fill=SURF, outline=LINE, width=S)
d.text((lx + lw - 74 * S, ly + 40 * S), "×", font=thin(22), fill=TXT, anchor="mm")
for k, dx in enumerate((-40, 40)):
    cxx = lx + lw / 2 + dx * S; d.ellipse((cxx - 14 * S, ly + 200 * S, cxx + 14 * S, ly + 228 * S), outline=(140, 155, 255, 170), width=S)
d.text((lx + lw / 2, ly + 246 * S), "◂ dois dedos: ampliar e arrastar ▸", font=mono(10), fill=TXT3, anchor="mm")
d.text((lx + lw / 2, ly + lh + 34 * S), "2 · tela cheia — em pé ou deitado, o gráfico ocupa o vidro inteiro", font=mono(11), fill=TXT3, anchor="mm")

d.text((80 * S, 62 * S), "Borda Viva", font=serif(44), fill=TXT)
d.text((82 * S, 108 * S), "a curva corre até o vidro  ·  fig. 1 — gráfico do ativo no celular e em tela cheia", font=thin(15), fill=TXT3)
d.text((1520 * S, 945 * S), "valores de exemplo", font=mono(12), fill=TXT3, anchor="ra")
im = im.resize((W // S, H // S), Image.LANCZOS)
im.save(__file__.replace("build-grafico-cheio.py", "grafico-cheio-canvas.png"))
