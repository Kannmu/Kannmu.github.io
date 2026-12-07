"""One compact pixel scorer; separate training axes combine into a deployment scalar."""
from __future__ import annotations

import timm
import torch
from torch import nn

from common import PRETRAIN_TAG
from photo import MEAN, STD


class PhotoRank(nn.Module):
    def __init__(self, pretrained_file=None):
        super().__init__()
        args = {'pretrained_cfg_overlay': {'file': str(pretrained_file)}} if pretrained_file else {}
        self.backbone = timm.create_model(PRETRAIN_TAG, pretrained=bool(pretrained_file), num_classes=1, **args)
        size = self.backbone.get_classifier().in_features
        self.backbone.reset_classifier(0)
        self.appeal = nn.Linear(size, 1)
        self.quality = nn.Linear(size, 1)
        for head in (self.appeal, self.quality):
            nn.init.normal_(head.weight, std=0.005)
            nn.init.zeros_(head.bias)
        self.register_buffer('mean', torch.tensor(MEAN)[None, :, None, None])
        self.register_buffer('std', torch.tensor(STD)[None, :, None, None])

    def forward(self, inputs):
        rgb = (inputs.float().permute(0, 3, 1, 2) / 255. - self.mean) / self.std
        features = self.backbone(rgb.contiguous(memory_format=torch.channels_last))
        return self.appeal(features).flatten(), self.quality(features).flatten()


def combined(appeal_logit, quality_logit, contribution):
    # Quality can break borderline ties, never promote sharpness over the learned main axis by default.
    return 100 * (appeal_logit + contribution * (quality_logit.sigmoid() - 0.5)).sigmoid()


class ScoringGraph(nn.Module):
    def __init__(self, model, contribution):
        super().__init__()
        self.model = model
        self.contribution = float(contribution)

    def forward(self, inputs):
        a, q = self.model(inputs)
        if self.contribution == 0:
            return a.sigmoid() * 100
        return combined(a, q, self.contribution)
