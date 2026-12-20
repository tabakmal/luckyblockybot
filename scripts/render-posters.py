"""Render the campaign typography over the original art. Requires Pillow."""
from PIL import Image, ImageDraw, ImageFont, ImageOps
from pathlib import Path
import json, sys

root = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'creative' / 'exports'
out.mkdir(parents=True, exist_ok=True)
copy = json.loads((root/'creative/poster-copy.json').read_text())
font_dir = root/'creative/fonts'
def font(size, bold=False):
    return ImageFont.truetype(str(font_dir/('Inter_700Bold.ttf' if bold else 'Inter_400Regular.ttf')), size)
def wrap(draw, text, face, width):
    lines=[]; line=''
    for word in text.split():
        candidate=(line+' '+word).strip()
        if line and draw.textlength(candidate,font=face)>width:
            lines.append(line); line=word
        else: line=candidate
    if line: lines.append(line)
    return lines
def block(draw,text,xy,face,color,width,leading):
    x,y=xy
    for line in wrap(draw,text,face,width):
        draw.text((x,y),line,font=face,fill=color,anchor='lt')
        y+=leading
    return y
cta={'en':'Open mini app','de':'Mini-App öffnen','fr':'Ouvrir la mini-app','ru':'Открыть обмен'}
for lang in ('en','de','fr','ru'):
    folder=out/lang;folder.mkdir(exist_ok=True)
    for i,entry in enumerate(copy,1):
        art=Image.open(root/f'creative/art/orbit-{i:02}.webp').convert('RGB')
        title,body=entry[lang]
        mode=(i-1)%3
        navy='#14245e'; blue='#2948e8'; cream='#f6f1eb'; white='#ffffff'
        canvas=Image.new('RGB',(1080,1350),cream)
        d=ImageDraw.Draw(canvas)
        if mode==1:
            d.text((64,40),'LUCKY EXCHANGE',font=font(25,True),fill=blue,anchor='lt')
            block(d,title,(64,91),font(54,True),navy,940,61)
            canvas.paste(ImageOps.fit(art,(1080,800),centering=(.5,.5)),(0,260))
            d.rectangle((0,1060,1080,1350),fill=blue)
            block(d,body,(64,1092),font(29),white,945,38)
            d.rounded_rectangle((64,1232,426,1305),radius=36,fill=white)
            d.text((87,1268),cta[lang],font=font(25,True),fill=blue,anchor='lm')
        else:
            canvas.paste(ImageOps.fit(art,(1080,870),centering=(.5,.48)),(0,0))
            bg=cream if mode==0 else navy
            ink=navy if mode==0 else white
            d.rectangle((0,870,1080,1350),fill=bg)
            d.text((64,910),'LUCKY EXCHANGE',font=font(25,True),fill=blue if mode==0 else '#bfc9ff',anchor='lt')
            y=block(d,title,(64,965),font(52,True),ink,950,59)
            block(d,body,(64,max(y+18,1046)),font(29),ink,940,37)
            d.rounded_rectangle((64,1242,426,1314),radius=36,fill=blue if mode==0 else white)
            d.text((88,1278),cta[lang],font=font(25,True),fill=white if mode==0 else navy,anchor='lm')
        canvas.save(folder/f'lucky-{i:02}-{lang}.jpg',quality=91,subsampling=0,optimize=True)
print(f'Rendered {len(copy)*4} posters to {out}')
