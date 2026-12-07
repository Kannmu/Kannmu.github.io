"""One fixed ViT, one linear head, and the same normalization in every graph."""
from pathlib import Path

import timm
import torch
from torch import nn

from contract import MEAN, SIDE, STD

ARCH = 'eva02_tiny_patch14_224.mim_in22k'


class Normalize(nn.Module):
    def __init__(self):
        super().__init__()
        self.register_buffer('mean', torch.tensor(MEAN, dtype=torch.float32).reshape(1, 3, 1, 1))
        self.register_buffer('std', torch.tensor(STD, dtype=torch.float32).reshape(1, 3, 1, 1))

    def forward(self, tensor):
        return (tensor.float().permute(0, 3, 1, 2) / 255.0 - self.mean) / self.std


class PixelRanker(nn.Module):
    def __init__(self, pretrained_file: Path | None = None):
        super().__init__()
        self.normalize = Normalize()
        self.net = timm.create_model(ARCH, pretrained=pretrained_file is not None, img_size=SIDE,
                                     num_classes=1, **({'pretrained_cfg_overlay': {'file': str(pretrained_file)}}
                                                       if pretrained_file else {}))
        if self.net.head.out_features != 1 or len(self.net.blocks) != 12:
            raise ValueError('Specified scalar head / EVA02-Tiny depth not found')

    def logits(self, tensor):
        return self.net(self.normalize(tensor)).squeeze(-1)

    def forward(self, tensor):
        return self.logits(tensor).sigmoid() * 100.0

    def learned_parameters(self):
        return sum(p.numel() for p in self.parameters())
