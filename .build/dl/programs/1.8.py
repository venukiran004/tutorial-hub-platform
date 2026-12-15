# %% 1 | A batch of one cannot be normalised in training mode
import torch, torch.nn as nn
bn = nn.BatchNorm1d(4).train()
try:
    bn(torch.randn(1, 4))                      # one sample: the batch variance is undefined
except ValueError as e:
    print("batch of 1 in train mode: ValueError -", str(e).split(",")[0])
