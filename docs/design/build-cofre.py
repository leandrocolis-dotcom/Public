from PIL import Image, ImageDraw, ImageFont
import glob,os
F=glob.glob('/root/.claude/skills/synced/*/canvas-design/canvas-fonts')[0]
f=lambda n,s:ImageFont.truetype(os.path.join(F,n),s)
W,H=2400,1600; S=2
im=Image.new('RGB',(W,H),'#0b0e13'); d=ImageDraw.Draw(im)
lab=f('InstrumentSans-Bold.ttf',22); sm=f('InstrumentSans-Regular.ttf',24); big=f('Jura-Light.ttf',96); mono=f('GeistMono-Regular.ttf',26); tit=f('InstrumentSerif-Regular.ttf',72)
d.text((96,80),'Cofre Aberto',font=tit,fill='#e9ecf2'); d.text((100,170),'TRÊS TEMAS  ·  UM SIGNIFICADO POR COR  ·  CONTORNO = FUNÇÃO',font=lab,fill='#7d8696')
T=[('GRAFITE','noite · padrão','#12161d','#2a313d','#e9ecf2','#8b93a3','#8fa2ff'),
   ('MARFIM','dia · leitura longa','#f5f2ea','#d9d2c2','#1b1e24','#5d6470','#3d55d6'),
   ('ÔNIX','alto contraste · pregão','#000000','#5a6070','#ffffff','#b9c0cc','#a9b6ff')]
UP,DN,AT='#3fd6a4','#ff6f91','#f2b547'
x0=96
for i,(n,s,bg,ln,tx,t2,ac) in enumerate(T):
    x=x0+i*744; y=260; w=696; h=1040
    d.rounded_rectangle((x,y,x+w,y+h),16,fill=bg,outline=ln,width=2)
    d.text((x+40,y+36),n,font=lab,fill=t2); d.text((x+40,y+66),s,font=sm,fill=t2)
    # KPI
    d.text((x+40,y+140),'PATRIMÔNIO',font=lab,fill=t2); d.text((x+36,y+170),'1,284,560',font=big,fill=tx)
    d.text((x+40,y+290),'+0.84%  hoje',font=mono,fill=UP if n!='MARFIM' else '#0e9a70')
    d.line((x+40,y+350,x+w-40,y+350),fill=ln,width=2)
    # rows
    for k,(sy,v,c) in enumerate([('SPY','+0.42%',UP),('QQQ','−0.31%',DN),('VIX','17.8',AT)]):
        yy=y+380+k*64; d.text((x+40,yy),sy,font=mono,fill=tx); d.text((x+w-40,yy),v,font=mono,fill=c,anchor='ra')
        d.line((x+40,yy+48,x+w-40,yy+48),fill=ln,width=1)
    # buttons
    by=y+620
    d.rounded_rectangle((x+40,by,x+340,by+64),10,fill=ac,outline=ac,width=2); d.text((x+190,by+32),'Executar',font=lab,fill=bg,anchor='mm')
    d.rounded_rectangle((x+360,by,x+w-40,by+64),10,outline=tx,width=3); d.text((x+(360+w-40)//2,by+32),'Revisar',font=lab,fill=tx,anchor='mm')
    # chips
    cy=by+100
    for j,(c,on) in enumerate([('1D',1),('5D',0),('1M',0),('3M',0)]):
        cx=x+40+j*150
        d.rounded_rectangle((cx,cy,cx+130,cy+48),24,fill=ac if on else None,outline=ac if on else ln,width=2)
        d.text((cx+65,cy+24),c,font=lab,fill=bg if on else t2,anchor='mm')
    # focus ring
    fy=cy+100
    d.rounded_rectangle((x+36,fy-4,x+344,fy+68),14,outline=ac,width=2); d.rounded_rectangle((x+40,fy,x+340,fy+64),10,outline=tx,width=2)
    d.text((x+190,fy+32),'Foco',font=lab,fill=tx,anchor='mm'); d.text((x+368,fy+20),'anel 2 px · alvo ≥ 44 px',font=sm,fill=t2)
    for j,c in enumerate([UP,DN,AT,ac]):
        d.ellipse((x+40+j*56,y+h-80,x+76+j*56,y+h-44),fill=c)
    d.text((x+w-40,y+h-74),'alta · queda · atenção · ação',font=sm,fill=t2,anchor='ra')
# motion strip
my=1360
d.text((96,my),'MOVIMENTO',font=lab,fill='#7d8696')
for j,(t,ms) in enumerate([('seção → seção  desliza 12 px',220),('aba interna  esmaece',160),('tema  funde',300),('número mudou  contorno pisca',600)]):
    xx=96+j*560; d.line((xx,my+70,xx+ms*0.8,my+70),fill='#8fa2ff',width=4)
    for k in range(9): d.ellipse((xx+k*ms*0.1-5,my+65,xx+k*ms*0.1+5,my+75),fill='#8fa2ff' if k==8 else '#2a313d')
    d.text((xx,my+100),t,font=sm,fill='#c9ced8'); d.text((xx,my+136),f'{ms} ms · saída suave',font=mono,fill='#7d8696')
d.text((W-96,H-60),'grade 8 px · raio único 10/16 · contorno 1–2 px',font=sm,fill='#5d6575',anchor='ra')
im.save(os.path.join(os.path.dirname(__file__),'cofre-aberto-canvas.png'))
