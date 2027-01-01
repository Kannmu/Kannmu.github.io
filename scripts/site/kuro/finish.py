"""Finish the neural jaw tiles with the original palette and a bounded pixel mouth."""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
from expressions import portrait as source, apply_mouth, visemes, accent, tilt
import json

site = Path(__file__).resolve().parents[3]
out = site/'public/js/kuro'
base = source.resize((640,640),Image.Resampling.LANCZOS)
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
# Rows: spread (including F/V), neutral, partially rounded, rounded.
# Each tile keeps one reference outline over the corresponding neural jaw.
rows = [(7,8,6,9,2,3), (0,1,1,2,2,3), (0,1,5,9,4,4), (0,5,5,4,4,4)]
for i in range(24):
    x,y = i%6,i//6
    crop = Image.open(f'frame{i}.png').convert('RGB').crop((232,352,408,480))
    tile = Image.composite(crop,base.crop((232,352,408,480)),mask)
    stage = base.copy()
    if x: stage.paste(tile,(232,352))
    lips = visemes[rows[y][x]]
    stage = apply_mouth(stage, lips)
    atlas.paste(stage.crop((232,352,408,480)),(176*x,128*y))
# Register the emphatic eyes independently, preserving eyebrows and temples.
pair = base.crop((208,248,432,292))
wide = accent.resize(pair.size,Image.Resampling.NEAREST)
mask = Image.new('L',pair.size)
for x in (48,166): ImageDraw.Draw(mask).ellipse((x-36,4,x+36,39),fill=255)
atlas.paste(Image.composite(wide,pair,mask.filter(ImageFilter.GaussianBlur(4))),(224,556))
for step in range(5):
    pair=base.crop((208,248,432,292))
    if step:
        d=ImageDraw.Draw(pair)
        for center in (49,166):
            for j in range(-32,33,3):
                x=center+j
                top=10+round((16-6*(j/32)**2)*step/4)
                shade=round(190-abs(j)*.8)
                d.rectangle((x,9,x+2,top),(shade,shade+1,shade+9))
                d.rectangle((x,top,x+2,top+3),'#1a203b')
                if step==4: d.rectangle((x,top+4,x+2,32),'#bbbcc3')
    atlas.paste(pair,(224*(step%4),512+44*(step//4)))
atlas.save(Path(__file__).with_name('tiles.webp'),quality=93,method=6)
config=json.loads(Path('condition.json').read_text())
config['tilt']=tilt
Path(__file__).with_name('condition.json').write_text(json.dumps(config))

Image.open(Path(__file__).with_name('tiles.webp')).crop((0,556,224,600)).save(out/'blink.webp')
