# %% 1 | The formula against PyTorch, at three image sizes (executed)
import torch, torch.nn as nn
conv = nn.Conv2d(3, 64, 3); n = sum(p.numel() for p in conv.parameters())
print(f"(3*3*3 + 1) * 64 = {(3*3*3 + 1) * 64:,}   PyTorch {n:,}")
for s in (32, 224, 1024):
    h = conv(torch.zeros(1, 3, s, s)).shape[-1]
    print(f"input {s:4d}x{s:<4d}: output 64x{h}x{h}, parameters {n:,}, multiply-adds {27 * 64 * h * h / 1e6:,.1f} M")
dense = (224 * 224 * 3 + 1) * 64
print(f"a dense layer from 224x224x3 to 64 units: {dense:,} parameters ({dense / n:,.0f}x more)")
