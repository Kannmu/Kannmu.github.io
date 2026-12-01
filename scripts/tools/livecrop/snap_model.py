"""Single-pass mobile composition model and normalized pixel-edge geometry."""
from __future__ import annotations

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small

from snap_data import SIDE

UNIT = ((0., 0.), (1., 0.), (1., 1.), (0., 1.))
MODES = ('keep', 'roll', 'projective', 'mixed')
HYPOTHESES = 3


class SnapNet(nn.Module):
    """Predict candidate quadrilaterals, output ratios, and identity preference."""

    def __init__(self, pretrained=False, orientation=False):
        super().__init__()
        self.orientation_enabled = orientation
        weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1 if pretrained else None
        backbone = mobilenet_v3_small(weights=weights).features
        self.fine = backbone[:9]
        self.coarse = backbone[9:]
        self.fine_map = nn.Sequential(nn.Conv2d(48, 20, 1), nn.BatchNorm2d(20), nn.Hardswish())
        self.coarse_map = nn.Sequential(nn.Conv2d(576, 40, 1), nn.BatchNorm2d(40), nn.Hardswish())
        side = SIDE // 32
        self.shared = nn.Sequential(nn.Linear(side*side*60 + 1, 192), nn.LayerNorm(192), nn.Hardswish(),
                                    nn.Linear(192, 128), nn.Hardswish(), nn.Dropout(.12))
        self.geometry = nn.Linear(128, 9*HYPOTHESES)
        self.apply_edit = nn.Linear(128, 1)
        self.quality = nn.Linear(128, HYPOTHESES)
        self.orientation = nn.Linear(128, 4) if orientation else None
        self.register_buffer('norm_mean', torch.tensor([.485, .456, .406]).view(1, 3, 1, 1))
        self.register_buffer('norm_scale', torch.tensor([.229, .224, .225]).view(1, 3, 1, 1))
        self.register_buffer('origin', torch.tensor(UNIT).reshape(1, 1, 8)*.82+.09)
        nn.init.normal_(self.geometry.weight, std=.012)
        nn.init.zeros_(self.geometry.bias)

    def forward(self, image, log_aspect):
        features = self.fine((image-self.norm_mean)/self.norm_scale)
        local = F.avg_pool2d(self.fine_map(features), 2)
        context = self.coarse_map(self.coarse(features))
        fused = torch.cat((local.flatten(1), context.flatten(1), log_aspect), 1)
        hidden = self.shared(fused)
        prediction = self.geometry(hidden).reshape(-1, HYPOTHESES, 9)
        corners = self.origin + .26 * prediction[:, :, :8]
        aspect = .55 * prediction[:, :, 8] + log_aspect
        turns = self.orientation(hidden) if self.orientation is not None else None
        return corners, aspect, self.apply_edit(hidden).squeeze(1), self.quality(hidden), turns


def setup(device, pretrained=False, orientation=False):
    return SnapNet(pretrained, orientation).to(device=device, memory_format=torch.channels_last)


def load_checkpoint(path, device):
    checkpoint = torch.load(path, map_location='cpu', weights_only=True)
    model = setup(device, orientation='orientation.weight' in checkpoint['state'])
    model.load_state_dict(checkpoint['state'])
    return model.eval(), checkpoint


def unit_tensor(device):
    return torch.tensor(UNIT, device=device)


def rectangle(boxes, unit):
    lo, hi = boxes[..., :2], boxes[..., 2:]
    return lo[..., None, :] + (hi-lo)[..., None, :]*unit


def transform(matrix, xy):
    batch = len(xy)
    flat = xy.flatten(1, -2)
    hom = torch.cat((flat, torch.ones_like(flat[..., :1])), -1) @ matrix.transpose(1, 2)
    out = hom[..., :2] / hom[..., 2:].clamp_min(.01)
    return out.reshape(batch, *xy.shape[1:])


class Camera:
    """Create fully visible counterfactual camera views without compositing borders."""

    def __init__(self, device):
        self.device = device
        self.unit = unit_tensor(device)
        line = (torch.arange(SIDE, device=device) + .5) / SIDE
        y, x = torch.meshgrid(line, line, indexing='ij')
        self.uv = torch.stack((x, y), -1)

    def __call__(self, rgb, aspect, modes, gen, severity=1.):
        n = len(rgb)
        rand = torch.rand((n, 9), device=self.device, generator=gen)
        signed = (rand[:, :5] * 2 - 1)
        roll = (modes == 1) | (modes == 3)
        projective = (modes == 2) | (modes == 3)
        angle = roll * signed[:, 0].sign() * (.045 + signed[:, 0].abs()*.205) * severity
        px = projective * signed[:, 1] * .235 * severity
        py = projective * signed[:, 2] * .235 * severity
        shear_x = projective * signed[:, 3] * .035 * severity
        shear_y = projective * signed[:, 4] * .035 * severity
        c, s = angle.cos(), angle.sin()
        r = aspect.clamp(.25, 4.)
        zeros, ones = torch.zeros_like(c), torch.ones_like(c)
        affine = torch.stack((c, (-s + shear_x)/r, zeros, (s + shear_y)*r, c, zeros, px, py, ones), 1)
        affine = affine.reshape(n, 3, 3)
        centered = self.unit - .5
        mapped = transform(affine, centered.expand(n, -1, -1))
        room = .496 / mapped.abs().amax((1, 2)).clamp_min(.01)
        magnify = room.clamp_max(1.)
        affine[:, :2] *= magnify[:, None, None]
        remain = (.498 - mapped.abs().amax(1)*magnify[:, None]).clamp_min(0.)
        center = .5 + (2*rand[:, 5:7]-1)*remain*.85
        outer = torch.eye(3, device=self.device).expand(n, -1, -1).clone()
        outer[:, :2, 2] = center
        inner = torch.eye(3, device=self.device).expand(n, -1, -1).clone()
        inner[:, :2, 2] = -.5
        camera = outer @ affine @ inner
        full = torch.eye(3, device=self.device).expand_as(camera)
        camera = torch.where((modes == 0)[:, None, None], full, camera)
        inverse, _ = torch.linalg.inv_ex(camera)
        grid = transform(camera, self.uv.expand(n, -1, -1, -1))
        pixels = F.grid_sample(rgb, grid*2-1, align_corners=False, padding_mode='border')
        pixels = torch.where((modes == 0)[:, None, None, None], rgb, pixels)

        # Find a large fully recoverable reference square in the original photo.
        # The square is in normalized coordinates and retains original physical aspect.
        ref_center = .5 + (rand[:, 7:9]-.5)*.045
        lo, hi = torch.zeros_like(c), torch.full_like(c, .995)
        for _ in range(10):
            extent = (lo+hi)*.5
            quad = ref_center[:, None] + centered*extent[:, None, None]
            trial = transform(inverse, quad)
            fits = (trial >= .003).all((1, 2)) & (trial <= .997).all((1, 2))
            lo, hi = torch.where(fits, extent, lo), torch.where(fits, hi, extent)
        upright = ref_center[:, None] + centered*lo[:, None, None]
        target = transform(inverse, upright)
        target = torch.where((modes == 0)[:, None, None], self.unit, target)
        strength = torch.maximum(angle.abs()/.105, (px.abs()+py.abs())/.18)
        edit_probability = torch.where(modes == 0, 0., (.35+.59*strength).clamp(.35, .97))
        return pixels, inverse, target, edit_probability


def valid_projection(quad):
    """Only screen out impossible or degenerate output footprints."""
    if quad.shape != (4, 2) or not np.isfinite(quad).all() or quad.min() < 0 or quad.max() > 1:
        return False
    edges = np.roll(quad, -1, axis=0) - quad
    next_edges = np.roll(edges, -1, axis=0)
    crosses = edges[:, 0]*next_edges[:, 1] - edges[:, 1]*next_edges[:, 0]
    area = .5 * (quad[:, 0] @ np.roll(quad[:, 1], -1) - quad[:, 1] @ np.roll(quad[:, 0], -1))
    if area < .035 or np.min(crosses) < .006:
        return False
    a, b, c, d = quad
    dx1, dy1 = b-c
    dx2, dy2 = d-c
    dx3, dy3 = a-b+c-d
    det = dx1*dy2-dx2*dy1
    g, h = (dx3*dy2-dx2*dy3)/det, (dx1*dy3-dx3*dy1)/det
    den = np.array([1, 1+g, 1+h, 1+g+h])
    return bool(den.min() > .25 * den.max())


def choose(corners, log_ratios, gate, scores, source_aspect, threshold=0., turns=None, turn_margin=2.5):
    """Return ranked valid views, including exact identity with score zero."""
    identity = np.asarray(UNIT)
    ranked = []
    if turns is not None:
        best, runner = np.argsort(-np.asarray(turns), kind='stable')[:2]
        if best and turns[best]-turns[runner] >= turn_margin:
            turned = np.roll(identity, int(best), axis=0)
            upright_aspect = 1/source_aspect if best % 2 else source_aspect
            return [{'quad':turned.reshape(-1).tolist(), 'ratio':float(upright_aspect),
                     'score':float(turns[best]-turns[runner]-turn_margin)},
                    {'quad':identity.reshape(-1).tolist(), 'ratio':float(source_aspect), 'score':0.}]
    for index in np.argsort(-scores, kind='stable'):
        points = np.asarray(corners[index]).reshape(4, 2)
        if not np.isfinite(points).all() or not np.isfinite(log_ratios[index]):
            continue
        points = points.clip(0, 1)
        ratio = float(np.exp(np.clip(log_ratios[index], -2.3, 2.3)))
        if not valid_projection(points):
            continue
        # All slots share the gate. Among edits, prefer the learned order.
        value = float(gate-threshold + .22*(scores[index]-scores.max()))
        if np.max(np.abs(points-identity)) < .012 and abs(np.log(ratio/source_aspect)) < .03:
            continue
        if any(np.abs(points-item[0]).mean() < .024 and abs(np.log(ratio/item[1])) < .065 for item in ranked):
            continue
        ranked.append((points, ratio, value))
    ranked.append((identity, float(source_aspect), 0.))
    return [{'quad': q.reshape(-1).tolist(), 'ratio': r, 'score': s}
            for q, r, s in sorted(ranked, key=lambda item: item[2], reverse=True)]
