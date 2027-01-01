"""Register the supplied 4 x 3 expression sheet to the final Kuro portrait."""
from PIL import Image, ImageDraw, ImageFilter
from math import atan2

portrait = Image.open('kuro.webp').convert('RGB')
sheet = Image.open('sheet.png').convert('RGB')
if (portrait.size, sheet.size) != ((1600,1600),(1152,864)):
    raise ValueError('Expected the original portrait and the 1152 x 864 expression sheet')

def patch(i, box):
    dx,dy = i%4*276, i//4*276
    x,y,r,b = box
    return sheet.crop((x+dx,y+dy,r+dx,b+dy))

# 01–10: rest, ah, open, wide, O, U, E, pressed, teeth, tongue.
visemes = [patch(i,(141,174,181,200)) for i in range(10)]
# 11: eye centres in the tilted cell, angle in screen space. 12: wide eyes.
tilt = atan2(688-697, 726-678)
accent = patch(11,(117,130,206,148))

def apply_mouth(image, lips):
    # Keep nose, jaw and skin outside the mouth from the Pen frame.
    mask = Image.new('L', lips.size)
    ImageDraw.Draw(mask).rounded_rectangle((1,2,38,24),radius=8,fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))
    s = image.width / 640
    size = round(100*s),round(65*s)
    result = image.copy()
    result.paste(lips.resize(size, Image.Resampling.NEAREST), (round(268*s),round(358*s)), mask.resize(size))
    return result
