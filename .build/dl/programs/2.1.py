# %% 1 | The worked example, computed (executed)
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
x = np.indices((5, 5)).sum(0) % 2 == 0                           # 1 0 1 0 1 / 0 1 0 1 0 / ...
k = np.indices((3, 3)).sum(0) % 2 == 0
x, k = x.astype(int), k.astype(int)
def slide(x, k):
    n, m = x.shape[0], k.shape[0]
    return np.array([[(x[i:i+m, j:j+m] * k).sum() for j in range(n - m + 1)] for i in range(n - m + 1)])
print(slide(x, k))
print("position (0,0):", " + ".join(f"{a}*{b}" for a, b in zip(x[:3, :3].ravel(), k.ravel())), "=", slide(x, k)[0, 0])

# %% 2 | Cross-correlation against true convolution (executed)
a = np.arange(25).reshape(5, 5)
w = np.arange(1, 10).reshape(3, 3)
print("cross-correlation (what Conv2d does):\n", slide(a, w))
print("true convolution (kernel flipped):\n", slide(a, w[::-1, ::-1]))
print("Conv2d agrees with the first:", np.array_equal(F.conv2d(torch.tensor(a)[None, None].float(), torch.tensor(w)[None, None].float())[0, 0].numpy(), slide(a, w)))

# %% 3 | The output-size formula against Conv2d (executed)
for n, k_, p, s, note in [(32, 3, 1, 1, "same"), (32, 3, 0, 1, "shrinks"), (32, 3, 1, 2, "downsample"), (224, 7, 3, 2, "ResNet stem")]:
    formula = (n + 2 * p - k_) // s + 1
    actual = nn.Conv2d(1, 1, k_, stride=s, padding=p)(torch.zeros(1, 1, n, n)).shape[-1]
    print(f"in={n:3d} k={k_} p={p} s={s} -> formula {formula:3d}, Conv2d {actual:3d}  ({note})")

# %% 4 | Counting parameters (executed)
count = lambda m: sum(p.numel() for p in m.parameters())
conv, fc = count(nn.Conv2d(64, 128, 3)), count(nn.Linear(64 * 64 * 64, 128))
print(f"Conv2d(64, 128, 3)      : (3*3*64 + 1)*128   = {(3*3*64 + 1)*128:>10,}   actual {conv:,}")
print(f"Linear(64*64*64 -> 128) : (64*64*64 + 1)*128 = {(64**3 + 1)*128:>10,}   actual {fc:,}")
print(f"ratio: {fc / conv:.0f}x")

# %% 5 | Shift then convolve, or convolve then shift (executed)
torch.manual_seed(0)
conv = nn.Conv2d(1, 1, 3, padding=1, bias=False)
img = torch.zeros(1, 1, 16, 16); img[..., 5:8, 5:8] = 1          # a small square, far from the border
shift = lambda t: torch.roll(t, shifts=(3, 2), dims=(2, 3))
print(f"max |conv(shift(x)) - shift(conv(x))| = {(conv(shift(img)) - shift(conv(img))).abs().max():.1e}")
