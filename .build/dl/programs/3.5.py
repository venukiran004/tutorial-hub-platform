# %% 1 | A hand-written GRU against nn.GRU (executed)
import time, torch, torch.nn as nn
torch.manual_seed(0)
D, H = 5, 7
gru = nn.GRU(D, H, batch_first=True); x = torch.randn(2, 6, D)
Wi, Wh, bi, bh = gru.weight_ih_l0, gru.weight_hh_l0, gru.bias_ih_l0, gru.bias_hh_l0
h = torch.zeros(2, H)
for t in range(6):
    r_x, z_x, n_x = (x[:, t] @ Wi.T + bi).chunk(3, 1)            # PyTorch packs r, z, n
    r_h, z_h, n_h = (h @ Wh.T + bh).chunk(3, 1)
    r, z = torch.sigmoid(r_x + r_h), torch.sigmoid(z_x + z_h)
    n = torch.tanh(n_x + r * n_h)                                # the reset gate acts after the matrix product
    h = (1 - z) * n + z * h                                      # z near 1 keeps the OLD state
print(f"max |difference| from nn.GRU: {(h - gru(x)[1][0]).abs().max():.1e}")
print("weight_ih:", tuple(Wi.shape), "= (3 gates x 7, 5)")

# %% 2 | One gate sets both sides of the blend (executed)
old, new = torch.tensor(10.0), torch.tensor(0.0)
for z in (0.1, 0.5, 0.9):
    print(f"z={z}: old state 10, candidate 0 -> new state {(1 - z) * new + z * old:.1f}")

# %% 3 | The GRU's Jacobian along the additive path (executed)
z, n = torch.rand(4), torch.randn(4)                             # gate and candidate held fixed
J = torch.autograd.functional.jacobian(lambda h: (1 - z) * n + z * h, torch.randn(4))
print("update gate z    :", [round(v, 4) for v in z.tolist()])
print("diagonal of dh/dh:", [round(v, 4) for v in J.diagonal().tolist()])

# %% 4 | Parameters (executed)
count = lambda m: sum(p.numel() for p in m.parameters())
for d, h in ((100, 256), (300, 512), (32, 64)):
    r, g, l = (count(c(d, h)) for c in (nn.RNN, nn.GRU, nn.LSTM))
    print(f"d={d:3d} h={h:3d}: RNN {r:>9,}   GRU {g:>9,}   LSTM {l:>9,}   GRU/LSTM {g / l:.3f}")

# %% 5 | Forward and backward, timed (executed on one CPU; your milliseconds will differ)
for B, T, d, h in ((32, 100, 128, 256), (16, 50, 64, 128), (64, 30, 100, 200)):
    line = f"batch={B} T={T:3d} d={d:3d} h={h}:"
    for name, cell in (("RNN", nn.RNN), ("GRU", nn.GRU), ("LSTM", nn.LSTM)):
        m, x, times = cell(d, h, batch_first=True), torch.randn(B, T, d), []
        for _ in range(12):
            t = time.perf_counter(); m(x)[0].sum().backward(); times.append(time.perf_counter() - t)
        line += f"   {name} {sorted(times[2:])[5] * 1000:6.1f} ms"
    print(line)

# %% 6 | Why: the same test with PyTorch's oneDNN library on and off (executed)
for on in (True, False):
    with torch.backends.mkldnn.flags(enabled=on):
        for B, T, d, h in ((32, 100, 128, 256), (16, 50, 64, 128), (64, 30, 100, 200)):
            line = f"oneDNN {'on ' if on else 'off'}  batch={B} T={T:3d} d={d:3d} h={h}:"
            for name, cell in (("GRU", nn.GRU), ("LSTM", nn.LSTM)):
                m, x, times = cell(d, h, batch_first=True), torch.randn(B, T, d), []
                for _ in range(12):
                    t = time.perf_counter(); m(x)[0].sum().backward(); times.append(time.perf_counter() - t)
                line += f"   {name} {sorted(times[2:])[5] * 1000:6.1f} ms"
            print(line)
