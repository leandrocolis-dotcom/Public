# Gera docs/design/alocacao-canvas.png ("Painel de Guarda"): Carteira › Alocação no celular, em três estados:
# noite (nada a fazer, stops no livro), pregão com ação (cartão com passos) e o detalhe de um ativo.
# Valores de EXEMPLO (fictícios). Uso: python3 docs/design/build-alocacao.py <pasta das fontes>
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = sys.argv[1] if len(sys.argv) > 1 else "fonts"
S = 2
W, H = 2400, 1900
BG = (7, 10, 18)
SURF = (15, 21, 36)
LINE = (31, 42, 68)
TEXT = (232, 237, 248)
T2 = (154, 167, 194)
T3 = (121, 134, 163)
ACC = (140, 155, 255)
BUY = (61, 220, 151)
SELL = (255, 112, 136)
WAIT = (255, 196, 92)

img = Image.new("RGB", (W * S, H * S), BG)
d = ImageDraw.Draw(img)


def f(name, size):
    return ImageFont.truetype(f"{FONTS}/{name}", size * S)


SERIF = lambda s: f("InstrumentSerif-Regular.ttf", s)  # noqa: E731
SANS = lambda s: f("InstrumentSans-Regular.ttf", s)  # noqa: E731
SANSB = lambda s: f("InstrumentSans-Bold.ttf", s)  # noqa: E731
MONO = lambda s: f("GeistMono-Regular.ttf", s)  # noqa: E731
MONOB = lambda s: f("GeistMono-Bold.ttf", s)  # noqa: E731


def t(x, y, s, font, fill=TEXT, anchor="la"):
    d.text((x * S, y * S), s, font=font, fill=fill, anchor=anchor)
    return x + d.textlength(s, font=font) / S


def rr(x0, y0, x1, y1, r, fill=None, outline=None, w=1):
    d.rounded_rectangle((x0 * S, y0 * S, x1 * S, y1 * S), r * S, fill=fill, outline=outline, width=w * S)


def info(x, y):
    d.ellipse(((x - 9) * S, (y - 9) * S, (x + 9) * S, (y + 9) * S), outline=T3, width=S)
    t(x, y + 1, "i", SANSB(13), T3, "mm")


def check(x, y, col, sz=14):
    d.line([(x * S, (y + sz * 0.55) * S), ((x + sz * 0.38) * S, (y + sz) * S), ((x + sz) * S, y * S)], fill=col, width=3 * S)


def copyic(x, y):
    rr(x + 5, y, x + 17, y + 12, 2, outline=T3, w=1)
    rr(x, y + 5, x + 12, y + 17, 2, fill=(20, 27, 45), outline=T3, w=1)


def kpi(x, y, w, label, val, sub, edge):
    rr(x, y, x + w, y + 104, 12, fill=(20, 27, 45))
    d.rectangle((x * S, (y + 8) * S, (x + 4) * S, (y + 96) * S), fill=edge)
    e = t(x + 16, y + 14, label, SANS(15), T2)
    info(e + 14, y + 23)
    t(x + 16, y + 40, val, MONOB(28))
    t(x + 16, y + 80, sub, SANS(13), T3)


def phone(x, title, moment, mtxt, medge):
    w = 640
    rr(x, 340, x + w, 1780, 36, fill=SURF, outline=LINE, w=2)
    t(x + 32, 380, title, SANSB(15), T3)
    rr(x + 24, 420, x + w - 24, 492, 12, outline=medge, w=2)
    t(x + 40, 436, moment, SANSB(17))
    t(x + 40, 462, mtxt, SANS(14), T2)
    return x + 24, x + w - 24


M = 160
t(M, 150, "Painel de Guarda", SERIF(84))
t(M, 250, "Carteira › Alocação · uma estratégia, uma tela: o que fazer agora, em que ordem, e o resto em silêncio", SANS(26), T2)
d.line((M * S, 300 * S, (W - M) * S, 300 * S), fill=LINE, width=S)

# ── tela 1: noite, nada a fazer ──
x0, x1 = phone(M, "NOITE · 23:10 BRASÍLIA", "Noite · janela do BTG fechada", "Stops GTC seguem ativos. Nada a fazer até as 6h.", ACC)
kw = (x1 - x0 - 12) // 2
kpi(x0, 512, kw, "Exposição", "2.41x", "alvo 2.60x · faixa 2.45–2.75", BUY)
kpi(x0 + kw + 12, 512, kw, "Queda do topo", "6.2%", "topo US$ 68,400", LINE)
kpi(x0, 628, kw, "Regime QQQ", "Acima MM200", "média subindo · fator 1.00", BUY)
kpi(x0 + kw + 12, 628, kw, "Volatilidade", "74%", "meta 80%", LINE)
t(x0, 756, "Se todos os stops dispararem:", SANS(15), T2)
t(x0, 780, "−US$ 11,920 · 18.6% do patrimônio", MONOB(18), SELL)
rr(x0, 830, x1, 930, 14, fill=(18, 34, 34))
d.rectangle((x0 * S, 838 * S, (x0 + 5) * S, 922 * S), fill=BUY)
check(x0 + 22, 858, BUY, 20)
t(x0 + 52, 852, "Não operar.", SANSB(24), BUY)
t(x0 + 22, 890, "Nenhum estágio atingido e todo stop no lugar.", SANS(15), T2)
t(x0, 970, "POSIÇÕES", SANSB(14), T3)
for i, (sym, st, s1, stop) in enumerate([("TQQQ", 0, "−9.8%", "ativo 38.20"), ("SOXL", 1, "−4.1%", "ativo 21.40"), ("QQQ", 0, "−5.2%", "ativo 588.00")]):
    y = 1004 + i * 60
    d.line((x0 * S, (y - 10) * S, x1 * S, (y - 10) * S), fill=LINE, width=S)
    t(x0, y + 8, sym, SANSB(18))
    for k in range(3):
        cx = x0 + 120 + k * 18
        d.ellipse(((cx - 5) * S, (y + 14) * S, (cx + 5) * S, (y + 24) * S), fill=SELL if k < st else None, outline=SELL if k < st else T3, width=S)
    t(x0 + 220, y + 8, s1, MONO(16), T2)
    t(x1, y + 8, stop, MONO(16), BUY, "ra")
t(x0, 1230, "Estágio: 1 bolinha cheia = S1 atingido (vendeu 20%).", SANS(14), T3)

# ── tela 2: pregão, ação ──
x0, x1 = phone(M + 700, "PREGÃO · 14:05 BRASÍLIA", "Pregão · hora de executar", "O BTG aceita fração. Siga os passos na ordem.", WAIT)
t(x0, 520, "O QUE FAZER AGORA (1)", SANSB(14), T3)
rr(x0, 548, x1, 1130, 14, fill=(36, 30, 24))
d.rectangle((x0 * S, 556 * S, (x0 + 5) * S, 1122 * S), fill=WAIT)
rr(x0 + 20, 568, x0 + 110, 604, 8, fill=(46, 56, 82))
t(x0 + 36, 574, "SOXL", SANSB(19))
e = t(x0 + 124, 574, "Reduzir (S2)", SANSB(22))
info(e + 16, 588)
t(x0 + 20, 626, "Fechou abaixo da média de 50 dias (24.10).", SANS(15), T2)
for k, (lab, val) in enumerate([("Quantidade", "150"), ("Preço agora", "US$ 23.88"), ("Custo", "US$ 5.04")]):
    bx = x0 + 20 + k * 186
    rr(bx, 664, bx + 176, 728, 10, outline=LINE, w=2)
    t(bx + 12, 672, lab, SANS(12), T3)
    e = t(bx + 12, 694, val, MONOB(17))
    if k < 2:
        copyic(e + 10, 697)
steps = [("1. Cancele o stop de 300 ações no BTG", "Cancelei", True), ("2. Venda 150 ações", "Vendi", False), ("3. Digite um stop novo de 150 ações em US$ 18.40 (GTC)", "Digitei o stop", False)]
for k, (txt, btn, done) in enumerate(steps):
    y = 752 + k * 96
    rr(x0 + 20, y, x1 - 20, y + 84, 10, fill=(44, 40, 34))
    words, lines = txt.split(), [""]
    for wd in words:
        trial = (lines[-1] + " " + wd).strip()
        if d.textlength(trial, font=SANS(15)) / S > 400 and lines[-1]:
            lines.append(wd)
        else:
            lines[-1] = trial
    for j, ln in enumerate(lines[:2]):
        t(x0 + 36, y + 14 + j * 24, ln, SANS(15), T3 if done else TEXT)
    if done:
        check(x1 - 120, y + 50, BUY)
        t(x1 - 40, y + 52, "feito", SANSB(15), BUY, "ra")
    else:
        rr(x1 - 190, y + 40, x1 - 34, y + 76, 10, fill=(46, 56, 82))
        t(x1 - 112, y + 58, btn, SANSB(15), TEXT, "mm")
t(x0 + 20, 1054, "Ignorar hoje", SANS(15), T2)
t(x0, 1180, "Por que cancelar antes de vender?", SANSB(16))
for k, ln in enumerate(["O BTG não aceita venda maior que a posição nem", "alteração de ordem: o stop antigo seria rejeitado.", "Enquanto o stop está cancelado o app mostra", "SEM PROTEÇÃO até você digitar o novo."]):
    t(x0, 1210 + k * 26, ln, SANS(15), T2)

# ── tela 3: detalhe ──
x0, x1 = phone(M + 1400, "DETALHE · TQQQ", "Antes de fechar · 19:05", "Últimos minutos para mexer no BTG hoje.", SELL)
t(x0, 520, "TQQQ  sem gatilho", SANSB(20))
rows = [("Máxima", "US$ 52.10"), ("ATR (20 dias)", "US$ 2.31"), ("S1  −2.5 ATR", "US$ 46.33"), ("MM50", "US$ 45.90"), ("S3  −4 ATR", "US$ 42.86"), ("Catástrofe  −5 ATR", "US$ 40.55")]
for k, (a, b) in enumerate(rows):
    y = 568 + k * 54
    d.line((x0 * S, (y - 8) * S, x1 * S, (y - 8) * S), fill=LINE, width=S)
    e = t(x0, y + 6, a, SANS(16), T2)
    info(e + 14, y + 15)
    t(x1, y + 6, b, MONOB(17), SELL if "Catástrofe" in a else TEXT, "ra")
# régua de níveis
ry = 920
d.line(((x0 + 10) * S, ry * S, (x1 - 10) * S, ry * S), fill=LINE, width=3 * S)
for frac, lab_, col in [(0.06, "stop", SELL), (0.32, "S3", WAIT), (0.55, "MM50", T2), (0.64, "S1", WAIT), (0.86, "agora", BUY), (1.0, "máx", T3)]:
    cx = x0 + 10 + frac * (x1 - x0 - 20)
    d.ellipse(((cx - 7) * S, (ry - 7) * S, (cx + 7) * S, (ry + 7) * S), fill=col)
    t(cx, ry + 18, lab_, SANS(13), col, "ma")
t(x0, 986, "Se o stop executar:", SANSB(16))
t(x0, 1014, "no preço −US$ 1,105 · deslize −US$ 1,112", MONO(15), T2)
t(x0, 1040, "gap de 10% −US$ 1,600. Stop não garante preço.", MONO(15), T2)
rr(x0, 1090, x1, 1196, 12, outline=LINE, w=2)
t(x0 + 16, 1104, "Stop que está no BTG", SANS(14), T3)
rr(x0 + 16, 1132, x0 + 176, 1176, 8, outline=LINE, w=2)
t(x0 + 30, 1144, "40.55", MONO(17))
rr(x0 + 188, 1132, x0 + 300, 1176, 8, outline=LINE, w=2)
t(x0 + 202, 1144, "120", MONO(17))
rr(x0 + 312, 1132, x1 - 16, 1176, 8, fill=(46, 56, 82))
t((x0 + 312 + x1 - 16) / 2, 1154, "Salvar stop", SANSB(15), TEXT, "mm")

# legenda
y = 1830
t(M, y - 20, "Uma cor = um sentido: vermelho agir/perigo · âmbar atenção · verde em ordem · periwinkle stop. Todo termo técnico leva um (i) com o que é, como ler e o que fazer.", SANS(19), T3)
img.save("docs/design/alocacao-canvas.png", optimize=True)
