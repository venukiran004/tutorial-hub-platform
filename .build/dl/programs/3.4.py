# %% hidden | hidden
import torch, torch.nn as nn
torch.manual_seed(0)
B, T, D, H = 2, 6, 5, 4
lstm = nn.LSTM(D, H, batch_first=True)
x = torch.randn(B, T, D)
# %% use | hidden
All six, implemented directly
# %% 1 | Checked against nn.LSTM, then the range of each gate (executed)
out, (h_n, c_n) = lstm(x)
print(f"hand-written cell against nn.LSTM: max |difference| in h {(h - h_n[0]).abs().max():.1e}, in C {(c - c_n[0]).abs().max():.1e}")
for name, v in (("input  i     ", i), ("forget f     ", f), ("candidate g  ", g), ("output o     ", o)):
    print(f"{name} range [{v.min():+.3f}, {v.max():+.3f}]  mean {v.mean():+.3f}")

# %% 2 | The Jacobian of the cell state, by autograd (executed)
c_prev = torch.randn(H, requires_grad=True)
z = x[0, 0] @ Wi.T + b                                           # h_prev = 0 for this check
i, f, g, o = z.chunk(4)
c_new = torch.sigmoid(f) * c_prev + torch.sigmoid(i) * torch.tanh(g)
J = torch.autograd.functional.jacobian(lambda c: torch.sigmoid(f) * c + torch.sigmoid(i) * torch.tanh(g), c_prev)
print("forget gate      :", [round(v, 4) for v in torch.sigmoid(f).tolist()])
print("diagonal of dC/dC:", [round(v, 4) for v in J.diagonal().tolist()])
print(f"largest off-diagonal entry: {(J - torch.diag(J.diagonal())).abs().max():.1f}")

# %% 3 | What a constant forget gate does over 100 steps (executed)
for f in (0.99, 0.9, 0.5):
    c0 = torch.ones(1, dtype=torch.float64, requires_grad=True); c = c0
    for _ in range(100): c = f * c + 0.1
    c.sum().backward()
    print(f"f={f:.2f}: after 100 steps the cell gradient is {c0.grad.item():.3e}")

# %% 4 | The default bias and the fixed one (executed)
d = lstm.bias_ih_l0[H:2*H] + lstm.bias_hh_l0[H:2*H]
print(f"PyTorch default: mean forget bias {d.mean():+.4f}, so the gate starts near {torch.sigmoid(d).mean():.3f}")
s = torch.sigmoid(torch.tensor(1.0)).item()
print(f"forget bias 1.0: the gate starts near {s:.4f}")
print(f"over fifty steps: {s:.2f}^50 = {s**50:.2e}   against 0.50^50 = {0.5**50:.2e}   ({s**50 / 0.5**50:.1e}x)")

# %% 5 | Four gates, four times the parameters (executed)
count = lambda m: sum(p.numel() for p in m.parameters())
for d, h in ((100, 256), (32, 64)):
    r, l = count(nn.RNN(d, h)), count(nn.LSTM(d, h))
    print(f"d={d:3d}, h={h:3d}: RNN {r:>8,}   LSTM {l:>8,}   ratio {l / r:.2f}x   4h(h+d) = {4*h*(h+d):,}")
