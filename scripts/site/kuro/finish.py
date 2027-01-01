"""Finish the neural jaw tiles with the original palette and a bounded pixel mouth."""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
import json, shutil, hashlib

site = Path(__file__).resolve().parents[3]
out = site/'public/js/kuro'
base = Image.open('kuro.webp').convert('RGB').resize((640,640),Image.Resampling.LANCZOS)
# Keep the original hair, neck and clothes. The reference is on paper white.
alpha = base.convert('L').point(lambda v: min(255,max(0,(249-v)*10)))
portrait = base.copy()
portrait.putalpha(alpha)
portrait.resize((320,320)).save(out/'poster.webp',quality=81,method=6)
# 6 openings x 4 degrees of rounding. Bottom row: 5 phases of a blink.
atlas = Image.new('RGBA',(1056,640))
mask = Image.new('L',(176,128))
ImageDraw.Draw(mask).ellipse((13,4,163,117),fill=255)
mask=mask.filter(ImageFilter.GaussianBlur(5))
for i in range(24):
    x,y = i%6,i//6
    crop = Image.open(f'frame{i}.png').convert('RGB').crop((232,352,408,480))
    tile = Image.composite(crop,base.crop((232,352,408,480)),mask)
    # Kuro has no photographed teeth. Keep a single light band and a muted tongue,
    # and correct the false second lip that Pen paints under the lower lip.
    draw = ImageDraw.Draw(tile)
    cy=32
    w=39-5*y
    depth=x*4
    for j in range(-4,depth+12,4):
        taper=max(0,j-1)/max(1,depth+8)
        half=round(w*(1-taper*taper*.8)/2)*2
        colour='#141931' if j<depth else '#838497' if j==depth else '#c4bec0'
        if j<0: colour='#53586f'
        if 0<=j<4 and x>=2: colour='#d6d4cf'
        if depth-8<=j<depth-4 and x>=3: colour='#815f73'
        draw.rectangle((86-half,cy+j,86+half,cy+j+3),colour)
        if j<depth:
            for side in (-1,1):
                a=86+side*half
                draw.rectangle((a-2,cy+j,a+2,cy+j+3),'#161b34')
    if x==0: tile=base.crop((232,352,408,480))
    atlas.paste(tile,(176*x,128*y))
for step in range(5):
    pair=base.crop((208,248,432,292))
    for x in (14,130):
        eye=pair.crop((x,7,x+82,34))
        d=ImageDraw.Draw(pair)
        h=round(26*(1-step/4))
        d.rectangle((x,7,x+81,34),'#babac0')
        if h: pair.paste(eye.resize((82,h)),(x,34-h))
        for j in range(0,80,4):
            top=7+round((22-abs(40-j)*.1)*step/4)
            d.rectangle((x+j,top,x+j+3,top+3),'#1a203b')
    if not step: pair=base.crop((208,248,432,292))
    atlas.paste(pair,(224*(step%4),512+44*(step//4)))
atlas.save(Path(__file__).with_name('tiles.webp'),quality=93,method=6)
shutil.copyfile('condition.json',Path(__file__).with_name('condition.json'))

Image.open(Path(__file__).with_name('tiles.webp')).crop((0,556,224,600)).save(out/'blink.webp')
