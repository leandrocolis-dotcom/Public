from PIL import Image, ImageDraw, ImageFont
import glob, os, math
F = glob.glob('/root/.claude/skills/synced/*/canvas-design/canvas-fonts')[0]
f = lambda n, s: ImageFont.truetype(os.path.join(F, n), s)
W, H = 2400, 1600
BG, S1, S2, S3 = '#061024', '#0b1830', '#10203d', '#172a4c'
LN, LN2, TX, T2, T3 = '#2a3d63', '#3f5683', '#f2f5fb', '#c3cde0', '#9fadc8'
PT, UP, DN, AT = '#d7deef', '#45d6a3', '#ff8ba3', '#f4c25c'
im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
tit = f('InstrumentSerif-Regular.ttf', 84); ital = f('InstrumentSerif-Italic.ttf', 40)
lab = f('InstrumentSans-Bold.ttf', 20); sm = f('InstrumentSans-Regular.ttf', 24)
mono = f('GeistMono-Regular.ttf', 26); monob = f('GeistMono-Bold.ttf', 64); big = f('Jura-Light.ttf', 120)
M = 112
# fine grid of reference dots
for gx in range(M, W - M + 1, 48):
    for gy in range(M, H - M + 1, 48):
        d.point((gx, gy), fill='#0e1d3a')
d.text((M, 96), 'Safira Privada', font=tit, fill=TX)
d.text((M + 4, 200), 'PROFUNDIDADE ANTES DA COR  ·  PLATINA SÓ NO QUE SE TOCA  ·  CONTORNO DE 1 PX', font=lab, fill=T3)
d.line((M, 252, W - M, 252), fill=LN, width=1)
# left: headline + pendulum card
x, y, w, h = M, 300, 1040, 1100
d.rounded_rectangle((x, y, x + w, y + h), 18, fill=S1, outline=LN, width=1)
d.text((x + 48, y + 44), 'SEGUNDA-FEIRA · 7 DE DEZEMBRO', font=lab, fill=T3)
d.text((x + 48, y + 80), 'O mercado está', font=ital, fill=T2)
d.text((x + 48 + d.textlength('O mercado está ', font=ital), y + 80), 'neutro.', font=ital, fill=AT)
cx, cy, r = x + w // 2, y + 640, 300
for i in range(41):
    a = math.radians(-60 + i * 3)
    L = 26 if i % 5 == 0 else 12
    c = DN if i < 14 else (UP if i > 26 else LN2)
    x1, y1 = cx + r * math.sin(a), cy - r * math.cos(a) * -1
    x1, y1 = cx + r * math.sin(a), cy + r * math.cos(a) - 2 * r * math.cos(a) * 0
    px, py = cx + r * math.sin(a), cy - 0 + r * math.cos(a)
    qx, qy = cx + (r - L) * math.sin(a), cy + (r - L) * math.cos(a)
    d.line((px, py, qx, qy), fill=c, width=3 if i % 5 == 0 else 2)
top = (cx, cy - 330)
ang = math.radians(-4)
bx, by = cx + r * math.sin(ang), cy + r * math.cos(ang)
d.line((top, (bx, by)), fill=PT, width=3)
d.ellipse((top[0] - 9, top[1] - 9, top[0] + 9, top[1] + 9), outline=PT, width=3)
for rr, col in [(46, '#122746'), (34, '#1b335a')]:
    d.ellipse((bx - rr, by - rr, bx + rr, by + rr), outline=col, width=2)
d.ellipse((bx - 24, by - 24, bx + 24, by + 24), fill=TX)
d.text((cx, y + 1010), '−4', font=monob, fill=AT, anchor='mm')
d.text((cx, y + 1058), 'NEUTRO · PENDE PARA A DEFESA', font=lab, fill=T3, anchor='mm')
# right column
rx, rw = M + 1040 + 48, W - M - (M + 1040 + 48)
# KPI card
ky = 300
d.rounded_rectangle((rx, ky, rx + rw, ky + 250), 18, fill=S1, outline=LN, width=1)
d.text((rx + 44, ky + 40), 'PATRIMÔNIO EXTERIOR', font=lab, fill=T3)
d.text((rx + 38, ky + 74), '1,284,560', font=big, fill=TX)
d.text((rx + rw - 44, ky + 120), '+0.84%', font=mono, fill=UP, anchor='ra')
d.text((rx + rw - 44, ky + 160), 'hoje', font=sm, fill=T3, anchor='ra')
# table card
ty = ky + 250 + 32
th = 470
d.rounded_rectangle((rx, ty, rx + rw, ty + th), 18, fill=S1, outline=LN, width=1)
cols = [('ATIVO', rx + 44, 'la'), ('PREÇO', rx + 560, 'ra'), ('DIA', rx + 760, 'ra'), ('DECISÃO', rx + rw - 44, 'ra')]
for n, cxx, an in cols:
    d.text((cxx, ty + 40), n, font=lab, fill=T3, anchor=an)
d.line((rx + 44, ty + 78, rx + rw - 44, ty + 78), fill=LN, width=1)
rows = [('SPY', '683.12', '+0.42%', UP, 'Manter', LN2), ('QQQ', '612.80', '−0.31%', DN, 'Esperar', AT), ('NVDA', '188.44', '+1.92%', UP, 'Comprar', UP), ('TLT', '88.07', '−0.12%', DN, 'Não comprar', DN), ('^VIX', '17.80', '+3.10%', AT, '—', LN2)]
for k, (s, p, v, c, dec, dc) in enumerate(rows):
    yy = ty + 104 + k * 70
    d.text((rx + 44, yy), s, font=mono, fill=TX)
    d.text((rx + 560, yy), p, font=mono, fill=T2, anchor='ra')
    d.text((rx + 760, yy), v, font=mono, fill=c, anchor='ra')
    tw = d.textlength(dec, font=lab) + 28
    d.rounded_rectangle((rx + rw - 44 - tw, yy - 4, rx + rw - 44, yy + 32), 8, outline=dc, width=1)
    d.text((rx + rw - 44 - tw / 2, yy + 14), dec, font=lab, fill=dc if dc != LN2 else T2, anchor='mm')
    if k < 4:
        d.line((rx + 44, yy + 52, rx + rw - 44, yy + 52), fill='#16294a', width=1)
# buttons + chips
bb = ty + th + 32
d.rounded_rectangle((rx, bb, rx + rw, bb + 316), 18, fill=S1, outline=LN, width=1)
d.text((rx + 44, bb + 40), 'AÇÕES', font=lab, fill=T3)
bw = (rw - 88 - 24) // 2
d.rounded_rectangle((rx + 44, bb + 80, rx + 44 + bw, bb + 152), 12, fill=PT)
d.text((rx + 44 + bw / 2, bb + 116), 'Importar carteira', font=lab, fill=BG, anchor='mm')
d.rounded_rectangle((rx + 68 + bw, bb + 80, rx + rw - 44, bb + 152), 12, outline=T2, width=1)
d.text((rx + 68 + bw + bw / 2, bb + 116), 'Abrir Sinais de hoje', font=lab, fill=TX, anchor='mm')
d.text((rx + 44, bb + 190), 'TAXONOMIA', font=lab, fill=T3)
chips = [('platina · toque', PT), ('verde · alta', UP), ('rosa · queda', DN), ('âmbar · atenção', AT)]
cxp = rx + 44
for n, c in chips:
    tw = d.textlength(n, font=sm) + 56
    d.rounded_rectangle((cxp, bb + 228, cxp + tw, bb + 276), 24, outline=c, width=1)
    d.ellipse((cxp + 18, bb + 246, cxp + 30, bb + 258), fill=c)
    d.text((cxp + 40, bb + 252), n, font=sm, fill=T2, anchor='lm')
    cxp += tw + 16
# depth scale footer
fy = H - 132
for i, c in enumerate([BG, S1, S2, S3, LN, LN2]):
    d.rectangle((M + i * 64, fy, M + i * 64 + 56, fy + 28), fill=c, outline=LN if c == BG else None)
d.text((M + 6 * 64 + 16, fy + 14), 'profundidade: fundo → placa → placa → placa → linha → linha forte', font=sm, fill=T3, anchor='lm')
d.text((W - M, fy + 14), 'PÊNDULO · TEMA SAFIRA · 07.12.2026', font=lab, fill=T3, anchor='rm')
im.save('safira-canvas.png', optimize=True)
