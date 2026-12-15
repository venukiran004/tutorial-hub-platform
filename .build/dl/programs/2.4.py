# %% 1 | A 1×1 convolution mixes channels and nothing else (executed)
import torch, torch.nn as nn
count = lambda m: sum(p.numel() for p in m.parameters())
for k in (1, 3):
    print(f"Conv2d(256, 64, {k}) : {count(nn.Conv2d(256, 64, k)):,} parameters")
print("(256, 28, 28) ->", tuple(nn.Conv2d(256, 64, 1)(torch.zeros(1, 256, 28, 28)).shape[1:]))

# %% 2 | Depthwise: one filter per channel, no mixing (executed)
dw = nn.Conv2d(3, 3, 3, padding=1, groups=3, bias=False)
nn.init.zeros_(dw.weight)
for c, gain in enumerate((1.0, 2.0, 3.0)):
    dw.weight.data[c, 0, 1, 1] = gain                            # each filter: multiply the centre pixel
x = torch.ones(1, 3, 5, 5) * torch.tensor([1.0, 2.0, 3.0])[None, :, None, None]
print("input, centre pixel per channel :", x[0, :, 2, 2].tolist())
print("output                          :", dw(x)[0, :, 2, 2].tolist())
print("weight shape", tuple(dw.weight.shape), "- one input channel per filter")

# %% 3 | The saving, by hand and by counting (executed)
std = nn.Conv2d(64, 128, 3, bias=False)
sep = nn.Sequential(nn.Conv2d(64, 64, 3, groups=64, bias=False), nn.Conv2d(64, 128, 1, bias=False))
print(f"standard  3*3*64*128        = {3*3*64*128:,}   counted {count(std):,}")
print(f"separable 3*3*64 + 64*128   = {3*3*64 + 64*128:,}    counted {count(sep):,}")
print(f"ratio 1/C_out + 1/k² = {1/128 + 1/9:.4f}   counted {count(sep) / count(std):.4f}   ({count(std) / count(sep):.1f}x fewer)")

# %% 4 | The same at 128→256 channels, biases included (executed)
std = nn.Conv2d(128, 256, 3)
sep = nn.Sequential(nn.Conv2d(128, 128, 3, groups=128), nn.Conv2d(128, 256, 1))
print(f"standard {count(std):,}   separable {count(sep):,}   {count(std) / count(sep):.1f}x fewer")
