# %% 1 | 3(H(H + D) + H), and the ratios (executed)
import time, torch, torch.nn as nn
count = lambda m: sum(p.numel() for p in m.parameters())
H, D = 128, 64
print(f"formula {3 * (H*(H + D) + H):,}   PyTorch {count(nn.GRU(D, H)):,}   (second bias vectors add {3 * H})")
for d, h in ((100, 256), (300, 512), (32, 64)):
    r, g, l = (count(c(d, h)) for c in (nn.RNN, nn.GRU, nn.LSTM))
    print(f"d={d:3d} h={h:3d}: RNN {r:>9,}   GRU {g:>9,}   LSTM {l:>9,}   GRU/LSTM {g / l:.3f}")

# %% 2 | Forward and backward, timed (executed on one CPU; your milliseconds will differ)
for B, T, d, h in ((32, 100, 128, 256), (16, 50, 64, 128), (64, 30, 100, 200)):
    line = f"batch={B} T={T:3d} d={d:3d} h={h}:"
    for name, cell in (("RNN", nn.RNN), ("GRU", nn.GRU), ("LSTM", nn.LSTM)):
        m, x, times = cell(d, h, batch_first=True), torch.randn(B, T, d), []
        for _ in range(12):
            t = time.perf_counter(); m(x)[0].sum().backward(); times.append(time.perf_counter() - t)
        line += f"   {name} {sorted(times[2:])[5] * 1000:6.1f} ms"
    print(line)
