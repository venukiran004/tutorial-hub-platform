# %% 1 | Max and average pooling on one 4×4 map (executed)
import torch, torch.nn as nn
x = torch.tensor([[1., 3, 2, 4], [5, 2, 1, 0], [1, 1, 3, 2], [0, 3, 1, 4]])[None, None]
print("max pool 2x2, stride 2:\n", nn.MaxPool2d(2)(x)[0, 0].numpy())
print("average pool 2x2, stride 2:\n", nn.AvgPool2d(2)(x)[0, 0].numpy())

# %% 2 | Where max pooling is invariant, and where it is not (executed)
img = torch.zeros(1, 1, 8, 8); img[0, 0, 2, 2] = 1.0             # one bright pixel in the corner of its window
base = nn.MaxPool2d(2)(img)
for dy in (0, 1):
    for dx in (0, 1, 2):
        moved = nn.MaxPool2d(2)(torch.roll(img, (dy, dx), (2, 3)))
        print(f"shift ({dy},{dx}): pooled output identical = {torch.equal(moved, base)}")

# %% 3 | Flatten-and-dense against global average pooling (executed)
count = lambda m: sum(p.numel() for p in m.parameters())
fc, gap = nn.Linear(512 * 7 * 7, 1000), nn.Linear(512, 1000)
print(f"flatten 512x7x7 -> Linear(25088, 1000) : {count(fc):>10,}")
print(f"GAP -> 512      -> Linear(512, 1000)   : {count(gap):>10,}   {count(fc) / count(gap):.0f}x fewer")
h = torch.randn(2, 512, 7, 7)
print("GAP:", tuple(h.shape), "->", tuple(nn.AdaptiveAvgPool2d(1)(h).shape), "-> flatten", tuple(nn.AdaptiveAvgPool2d(1)(h).flatten(1).shape), "  its own parameters:", count(nn.AdaptiveAvgPool2d(1)))

# %% 4 | A four-block backbone, shape by shape (executed)
def block(c_in, c_out):
    return [nn.Conv2d(c_in, c_out, 3, padding=1, bias=False), nn.BatchNorm2d(c_out), nn.ReLU(), nn.MaxPool2d(2)]
net = nn.Sequential(*block(3, 64), *block(64, 128), *block(128, 256), *block(256, 512), nn.AdaptiveAvgPool2d(1), nn.Flatten())
t = torch.zeros(1, 3, 224, 224)
print(f"{'input':24s}", tuple(t.shape[1:]))
for layer in net:
    t = layer(t)
    if not isinstance(layer, (nn.Conv2d, nn.BatchNorm2d, nn.ReLU)):
        print(f"after {type(layer).__name__:18s}", tuple(t.shape[1:]))
print(f"backbone parameters: {count(net):,}")

# %% 5 | Receptive field, layer by layer (executed)
def receptive_field(kernels, strides):
    rf, jump, out = 1, 1, []
    for k, s in zip(kernels, strides):
        rf, jump = rf + (k - 1) * jump, jump * s                 # jump: input pixels between neighbouring outputs
        out.append(rf)
    return out
for n in (1, 2, 3, 5):
    r = receptive_field([3] * n, [1] * n)[-1]
    print(f"{n} layers of 3x3, stride 1 -> {r}x{r}")

# %% 6 | Two 3×3 layers against one 5×5 (executed)
two = nn.Sequential(nn.Conv2d(64, 64, 3, bias=False), nn.Conv2d(64, 64, 3, bias=False))
one = nn.Conv2d(64, 64, 5, bias=False)
print(f"two 3x3: {count(two):,} weights   one 5x5: {count(one):,} weights   saving {1 - count(two) / count(one):.0%}")

# %% 7 | Strides multiply the growth (executed)
print("kernels 3,3,3,3  strides 1,2,1,2 -> receptive fields", receptive_field([3, 3, 3, 3], [1, 2, 1, 2]))
