"""Draw a fictitious moon from crater relief, lowland contours and directional light."""
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
rng = np.random.default_rng(411)
size = 1280
y, x = np.mgrid[:size, :size].astype('f')
x = (x + .5) / (size / 2) - 1
y = (y + .5) / (size / 2) - 1
z = np.sqrt(np.maximum(0, 1 - x*x - y*y))


def noise(freq):
    n = rng.standard_normal((freq, freq)).astype('f')
    return map_coordinates(n, ((y + 1) * freq/2, (x + 1) * freq/2), mode='reflect')


# Dark volcanic basins. Distort an archipelago instead of cutting perfect circles.
rough = sum(noise(16 * 2**k) * .68**k for k in range(7))
basins = np.zeros_like(z)
for a, b, r in [(-.48, -.21, .29), (-.28, -.39, .24), (-.57, .08, .19),
                (-.24, .12, .13), (.27, -.38, .21), (.44, -.14, .21), (.62, .04, .14),
                (.29, .15, .12), (.77, -.33, .11), (-.24, -.77, .08), (-.78, .35, .15)]:
    d = np.hypot(x - a, y - b)
    basins = np.maximum(basins, r - d)
sea = np.clip((basins + rough*.025 + noise(9)*.053) * 28, 0, 1)
relief = rough * .7 + rng.normal(size=x.shape) * .23
rays = np.zeros_like(z)


def impact(a, b, r):
    u, v = (int((c + 1)*size/2) for c in (a, b))
    pad = int(r*size) + 2
    patch = np.s_[max(0, v-pad):v+pad, max(0, u-pad):u+pad]
    dx, dy = x[patch]-a, y[patch]-b
    d = np.sqrt(dx*dx + dy*dy + (dx*a + dy*b)**2 / max(.035, 1 - a*a - b*b)) / r
    d += .018 * rough[patch]
    h = np.clip((d-.7)*4, 0, 1) - 1 + .37*np.exp(-((d-1)/.17)**2) + .21*np.exp(-d*d*30)
    relief[patch] += h * (1.3 + 92*r)
    rays[patch] += 18*np.exp(-((d-1)/.25)**2) - 9*np.maximum(0, 1-d)


for _ in range(3200):
    a, b = rng.uniform(-1, 1, 2)
    if a*a + b*b < 1:
        impact(a, b, .003 + .034*rng.random()**6)
for a, b, r in [(-.27, .61, .078), (.5, .42, .12), (-.62, -.26, .084), (-.05, -.68, .071),
                (-.58, .25, .055), (-.43, .52, .043), (.6, .59, .044), (.24, -.22, .051), (.75, -.35, .068)]:
    impact(a, b, r)
    theta = np.arctan2(y-b, x-a)
    distance = np.hypot(x-a, y-b) / r
    streak = np.sin(theta * 11)**6 * np.sin(theta * 39 + rough*.1)**2
    rays += (8 + 50*streak) * np.exp(-distance*.39) * (distance > 1)

gy, gx = np.gradient(gaussian_filter(relief, .86))
key = np.clip(.92*z - .32*x - .29*y, 0, 1)
light = .32 + .68*np.sqrt(key)
rock = 205 + 11*rough + 8*noise(7) + rays - 46*sea
rock += np.clip((gx + gy)*26, -76, 70)*(1 - .53*sea)
value = (rock * light + 55*(1-z)**6) / 255
# Cool violet shadows, a warm chalk highland and an almost white limb.
rgb = np.stack([value*1.14 - .068, value*1.06, .29 + value*.81], axis=2)
rgb += np.exp(-z[:, :, None]*15)*.27
image = Image.fromarray(np.uint8(np.clip(rgb, 0, 1)*255))
image.save(ROOT/'public/games/paint-moon/luna.webp', quality=89, method=6)
