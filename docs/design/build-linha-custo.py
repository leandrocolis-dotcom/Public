# Gera linha-custo-canvas.png (desenho da marca do preço médio no gráfico do ativo). Valores de exemplo.
import math, random
from PIL import Image, ImageDraw, ImageFont
F = "/root/.claude/skills/synced/85eefecc-fef2-47c5-ba78-1a52282ac5bf_d4bbedd6-522e-4c86-a390-13dae94f800e/canvas-design/canvas-fonts/"
S = 2; W, H = 1600 * S, 1000 * S
BG, SURF, LINE, TXT, TXT2, TXT3 = "#0b0e13", "#12161d", "#2a313d", "#e9ecf2", "#a6aebc", "#8d96a6"
BUY, SELL = (63, 214, 164), (255, 122, 152)
mono = lambda s: ImageFont.truetype(F + "JetBrainsMono-Regular.ttf", s * S)
monob = lambda s: ImageFont.truetype(F + "JetBrainsMono-Bold.ttf", s * S)
thin = lambda s: ImageFont.truetype(F + "InstrumentSans-Regular.ttf", s * S)
serif = lambda s: ImageFont.truetype(F + "InstrumentSerif-Italic.ttf", s * S)
im = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(im, "RGBA")
# área do gráfico
L, T, R, B = 120 * S, 170 * S, 1330 * S, 820 * S
d.rounded_rectangle((80 * S, 130 * S, 1520 * S, 870 * S), 18 * S, fill=SURF, outline=LINE, width=S)
random.seed(7); n = 160; p = [100.0]
for i in range(1, n): p.append(p[-1] * (1 + 0.006 * math.sin(i / 11) + random.gauss(0, 0.0065) + 0.0009))
lo, hi = min(p) * 0.985, max(p) * 1.01; avg = 104.2
X = lambda i: L + (R - L) * i / (n - 1); Y = lambda v: B - (B - T) * (v - lo) / (hi - lo)
for k in range(6):  # grade
    y = T + (B - T) * k / 5; d.line((L, y, R, y), fill=(42, 49, 61, 90), width=S)
last = p[-1]; up = last >= avg; col = BUY if up else SELL
# véu entre custo e preço
pts = [(X(i), Y(v)) for i, v in enumerate(p)]
for i in range(n - 1):
    x0, y0 = pts[i]; x1, y1 = pts[i + 1]; ya = Y(avg)
    poly = [(x0, ya), (x0, y0), (x1, y1), (x1, ya)]
    c = BUY if p[i] >= avg else SELL
    d.polygon(poly, fill=c + (22,))
# linha de custo tracejada (platina)
ya = Y(avg); x = L
while x < R: d.line((x, ya, min(x + 7 * S, R), ya), fill=TXT2, width=int(1.4 * S)); x += 12 * S
# curva do preço
d.line(pts, fill=TXT, width=2 * S, joint="curve")
# régua lateral: último preço (preenchido) e PM (contornado)
def tag(y, text, fill, fg, outline=None):
    f = monob(13); w = d.textlength(text, font=f) + 16 * S
    box = (R + 8 * S, y - 11 * S, R + 8 * S + w, y + 11 * S)
    d.rounded_rectangle(box, 5 * S, fill=fill, outline=outline, width=int(1.4 * S))
    d.text((box[0] + 8 * S, y), text, font=f, fill=fg, anchor="lm")
tag(Y(last), f"{last:.2f}", col + (255,), BG)
tag(ya, f"PM {avg:.2f}", BG, TXT2, TXT2)
# chip à esquerda, sobre a linha
chip = f"PM {avg:.2f} · {(last/avg-1)*100:+.1f}%"
f = mono(12); w = d.textlength(chip, font=f) + 16 * S
d.rounded_rectangle((L + 10 * S, ya - 12 * S, L + 10 * S + w, ya + 12 * S), 6 * S, fill=SURF, outline=TXT3, width=S)
d.text((L + 18 * S, ya), chip, font=f, fill=TXT2, anchor="lm")
# variante: custo fora da janela (seta na borda)
ex = "▲ PM 152.80 · −24.1%"; fx = mono(12); we = d.textlength(ex, font=fx) + 16 * S
d.rounded_rectangle((R - we - 10 * S, T + 8 * S, R - 10 * S, T + 32 * S), 6 * S, fill=SURF, outline=TXT3, width=S)
d.text((R - we - 2 * S, T + 20 * S), ex, font=fx, fill=TXT2, anchor="lm")
# títulos clínicos
d.text((80 * S, 62 * S), "Linha de Custo", font=serif(44), fill=TXT)
d.text((82 * S, 108 * S), "o preço anda; o custo fica  ·  fig. 1 — marca do preço médio no gráfico do ativo", font=thin(15), fill=TXT3)
d.text((80 * S, 905 * S), "platina tracejada = custo   ·   véu = resultado da posição   ·   seta na borda = custo fora da janela", font=mono(12), fill=TXT3)
d.text((1520 * S, 905 * S), "valores de exemplo", font=mono(12), fill=TXT3, anchor="ra")
im.save("linha-custo-canvas.png")
