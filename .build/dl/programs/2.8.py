# %% 1 | One change turns a classifier into a segmenter (executed)
import torch, torch.nn as nn, torch.nn.functional as F
count = lambda m: sum(p.numel() for p in m.parameters())
feat = torch.randn(1, 512, 7, 7)                                 # what a backbone hands to its head
cls = nn.Sequential(nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Linear(512, 21))(feat)
fcn = nn.Conv2d(512, 21, 1)(feat)
up = F.interpolate(fcn, size=(224, 224), mode="bilinear", align_corners=False)
print("classifier: GAP + Linear(512, 21) ->", tuple(cls.shape), " one label")
print("FCN head  : Conv2d(512, 21, 1)    ->", tuple(fcn.shape), " one label per position")
print("upsampled to the input size       ->", tuple(up.shape))

# %% 2 | The shapes of a U-Net, level by level (executed)
def double(c_in, c_out):
    return nn.Sequential(nn.Conv2d(c_in, c_out, 3, padding=1), nn.ReLU(), nn.Conv2d(c_out, c_out, 3, padding=1), nn.ReLU())
x, skips, ch = torch.zeros(1, 3, 256, 256), [], 3
for i, c in enumerate((64, 128, 256, 512), 1):
    x = double(ch, c)(x); skips.append(x); ch = c
    print(f"encoder {i}: {str(tuple(x.shape[1:])):16s} kept for the skip")
    x = F.max_pool2d(x, 2)
x = double(512, 512)(x)
print(f"bottleneck: {tuple(x.shape[1:])}")
for i, (c, skip) in enumerate(zip((256, 128, 64, 32), reversed(skips)), 1):
    x = nn.ConvTranspose2d(x.shape[1], c, 2, stride=2)(x)
    joined = torch.cat([x, skip], dim=1)                         # concatenate along channels, not add
    print(f"decoder {i}: upsampled {str(tuple(x.shape[1:])):15s} + skip {str(tuple(skip.shape[1:])):15s} = {tuple(joined.shape[1:])}")
    x = double(joined.shape[1], c)(joined)
print("output    :", tuple(nn.Conv2d(32, 21, 1)(x).shape[1:]), " one channel per class")

# %% 3 | Thin lines through four poolings and back (executed)
img = torch.zeros(1, 1, 64, 64); img[..., ::8] = 1.0             # one-pixel vertical lines
small = F.max_pool2d(img, 16)                                    # the same as four 2x2 poolings
back = F.interpolate(small, scale_factor=16, mode="nearest")
print(f"lit pixels before: {int(img.sum())} of {img.numel()}   bottleneck: {tuple(small.shape[2:])}")
print(f"lit pixels after : {int(back.sum())}   pixels still correct: {(back == img).float().mean():.1%}")

# %% 4 | A transposed convolution, by hand-sized numbers (executed)
t = nn.ConvTranspose2d(1, 1, 2, stride=2, bias=False); nn.init.ones_(t.weight)
print(t(torch.tensor([[[[1.0, 2], [3, 4]]]])).detach()[0, 0].numpy())
bad = nn.ConvTranspose2d(1, 1, 3, stride=2, bias=False); nn.init.ones_(bad.weight)
print("k=3, s=2 on a flat input of ones gives values", sorted(set(bad(torch.ones(1, 1, 4, 4)).detach().flatten().tolist())), "- the checkerboard")

# %% 5 | Dilation widens the view at no extra cost (executed)
for d in (1, 2, 4, 8):
    c = nn.Conv2d(8, 8, 3, padding=d, dilation=d)
    print(f"dilation {d}: {count(c)} parameters, covers {1 + 2*d}x{1 + 2*d}, output {tuple(c(torch.zeros(1, 8, 32, 32)).shape[2:])}")
