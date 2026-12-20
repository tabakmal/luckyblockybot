"""Generate the 10 campaign layouts and avatar. Requires Pillow."""
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter
from pathlib import Path
import math

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'creative'
OUT.mkdir(exist_ok=True)
S=1080
PAPER='#f4f1eb'; INK='#19213a'; BLUE='#2948e8'; LAV='#e3dfff'; WHITE='#fffefa'; DARK='#18267b'
REG='/usr/share/fonts/truetype/open-sans/OpenSans-Regular.ttf'
BOLD='/usr/share/fonts/truetype/open-sans/OpenSans-Bold.ttf'
MONO='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
def font(size,bold=False,mono=False):
    p=MONO if mono else BOLD if bold else REG
    try: return ImageFont.truetype(p,size)
    except OSError: return ImageFont.truetype('DejaVuSans.ttf',size)
def label(im,xy,s,size=22,color=INK,bold=False,mono=False):
    ImageDraw.Draw(im).text(xy,s,font=font(size,bold,mono),fill=color,stroke_width=0)
def headline(im,xy,lines,size=82,color=INK):
    x,y=xy
    for s in lines:
        while ImageDraw.Draw(im).textlength(s,font=font(size,True))>S-x-55 and size>30: size-=2
        label(im,(x,y),s,size,color,True)
        y+=int(size*1.18)
    return y
def base(c=PAPER): return Image.new('RGB',(S,S),c)
def mark(im,x,y,size=46,color=BLUE):
    layer=Image.new('RGBA',(size*3,size*3))
    for ang in [-42,42]:
        l=Image.new('RGBA',layer.size);d=ImageDraw.Draw(l)
        c=size*1.5
        d.ellipse((c-size*.43,c-size*.20,c+size*.43,c+size*.20),outline=color,width=max(2,int(size*.065)))
        l=l.rotate(ang,Image.Resampling.BICUBIC)
        layer=Image.alpha_composite(layer,l)
    im.paste(layer,(int(x-size),int(y-size)),layer)
def brand(im,light=False):
    col=WHITE if light else INK
    mark(im,73,78,47,WHITE if light else BLUE)
    label(im,(106,56),'Lucky Exchange',28,col,True)
def footer(im,n,light=False):
    c='#c7cbff' if light else '#60677c'
    d=ImageDraw.Draw(im);d.line((60,993,1020,993),fill=c,width=2)
    label(im,(60,1006),'LUCKY / EXCHANGE',17,c,mono=True)
    label(im,(944,1006),f'{n:02d} / 10',17,c,mono=True)
def rings(im,cx,cy,size,colors=(BLUE,'#a59aff'),width=24):
    # supersampled rotated ellipses for smooth edges
    scale=2; layer=Image.new('RGBA',(S*scale,S*scale))
    for angle,col in [(38,colors[1]),(-38,colors[0])]:
        dim=int(size*scale*1.7)
        l=Image.new('RGBA',(dim,dim));d=ImageDraw.Draw(l);mid=dim/2
        d.ellipse((mid-size*scale*.48,mid-size*scale*.21,mid+size*scale*.48,mid+size*scale*.21),outline=col,width=int(width*scale))
        l=l.rotate(angle,Image.Resampling.BICUBIC)
        layer.alpha_composite(l,(int(cx*scale-dim/2),int(cy*scale-dim/2)))
    layer=layer.resize(im.size,Image.Resampling.LANCZOS);im.paste(layer,(0,0),layer)
def photo(im,box,r=28):
    src=Image.open(ROOT/'public/assets/orbits.png').convert('RGB')
    x,y,w,h=box
    crop=ImageOps.fit(src,(w,h),method=Image.Resampling.LANCZOS)
    mask=Image.new('L',(w,h));ImageDraw.Draw(mask).rounded_rectangle((0,0,w-1,h-1),radius=r,fill=255)
    im.paste(crop,(x,y),mask)
def save(im,n):
    im.save(OUT/f'{n:02d}.png',optimize=True)

# 01 Product introduction
im=base();brand(im);headline(im,(60,146),['Обмен цифровых','валют'],78)
photo(im,(60,365,960,590));footer(im,1);save(im,1)
# 02 Type-led cobalt
im=base(BLUE);brand(im,True)
headline(im,(60,200),['Выберите','направление.','Рассчитайте','обмен.'],91,WHITE)
rings(im,830,815,370,('#c7beff',WHITE),18);footer(im,2,True);save(im,2)
# 03 Direction examples
im=base(LAV);brand(im);headline(im,(60,150),['Ваши валюты'],80)
d=ImageDraw.Draw(im)
for y,a,b in [(340,'RUB','USDT'),(515,'BTC','ETH'),(690,'USDC','SOL')]:
    d.rounded_rectangle((60,y,1020,y+132),radius=28,fill=WHITE)
    label(im,(100,y+27),a,53,INK,True);label(im,(503,y+31),'→',46,BLUE)
    label(im,(650,y+27),b,53,INK,True)
footer(im,3);save(im,3)
# 04 Editorial split
im=base(WHITE);d=ImageDraw.Draw(im);d.rectangle((660,0,S,S),fill=LAV)
brand(im);headline(im,(60,180),['Курс','до заявки'],76)
label(im,(60,455),'Сумма и комиссия',28,INK);label(im,(60,497),'видны в расчёте.',28,INK)
rings(im,835,610,395,(BLUE,'#a59aff'),25);footer(im,4);save(im,4)
# 05 Network selection
im=base();brand(im);headline(im,(60,145),['Выберите сеть'],75)
photo(im,(60,275,480,650))
d=ImageDraw.Draw(im)
for i,(a,b) in enumerate([('TRC20','01'),('ERC20','02'),('BEP20','03')]):
    y=325+i*155
    d.rounded_rectangle((570,y,1020,y+105),radius=22,fill=WHITE,outline='#d0d0dc',width=2)
    label(im,(600,y+23),a,39,INK,True);label(im,(925,y+36),b,20,BLUE,mono=True)
footer(im,5);save(im,5)
# 06 Process poster
im=base(INK);brand(im,True)
headline(im,(60,147),['Как подать заявку'],70,WHITE)
d=ImageDraw.Draw(im)
for i,(a,b) in enumerate([('Валюта','Выберите пару'),('Сумма','Проверьте расчёт'),('Заявка','Подтвердите условия')]):
    y=310+i*205
    d.line((60,y,1020,y),fill='#59617c',width=2)
    label(im,(60,y+27),f'0{i+1}',30,'#bcb4ff',mono=True)
    label(im,(195,y+19),a,47,WHITE,True);label(im,(198,y+84),b,26,'#d4d7e5')
footer(im,6,True);save(im,6)
# 07 Support
im=base(LAV);brand(im)
headline(im,(60,160),['Есть вопрос?'],84)
d=ImageDraw.Draw(im)
d.rounded_rectangle((62,345,850,555),radius=42,fill=BLUE)
label(im,(102,385),'Напишите менеджеру',42,WHITE,True)
d.rounded_rectangle((250,595,1020,795),radius=42,fill=WHITE)
label(im,(292,636),'Прямо в Telegram',40,INK,True)
footer(im,7);save(im,7)
# 08 Brand image poster
im=base(WHITE);brand(im)
photo(im,(60,130,960,610))
headline(im,(60,772),['Lucky Exchange'],70)
label(im,(63,868),'Обмен цифровых валют',29,INK)
footer(im,8);save(im,8)
# 09 Abstract diagram
im=base(BLUE);brand(im,True)
headline(im,(60,155),['Две валюты.','Одна заявка.'],79,WHITE)
rings(im,540,655,630,('#ffffff','#bcb4ff'),35)
footer(im,9,True);save(im,9)
# 10 Minimal checklist
im=base(WHITE);brand(im)
headline(im,(60,150),['Перед отправкой'],76)
d=ImageDraw.Draw(im)
for i,t in enumerate(['Валюта и сумма','Сеть и адрес','Условия заявки']):
    y=320+i*185
    d.rounded_rectangle((60,y,1020,y+135),radius=18,fill=PAPER)
    d.ellipse((88,y+34,154,y+100),fill=BLUE)
    label(im,(103,y+43),'✓',34,WHITE,True)
    label(im,(190,y+37),t,39,INK,True)
footer(im,10);save(im,10)

avatar=ImageOps.fit(Image.open(ROOT/'public/assets/orbits.png').convert('RGB'),(1024,1024),method=Image.Resampling.LANCZOS)
avatar.save(ROOT/'creative/avatar.png',optimize=True)
