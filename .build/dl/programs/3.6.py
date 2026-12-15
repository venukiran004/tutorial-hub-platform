# %% 1 | Shapes and parameters (executed)
import torch, torch.nn as nn
count = lambda m: sum(p.numel() for p in m.parameters())
torch.manual_seed(0)
x = torch.randn(2, 6, 10)
uni, bi = nn.LSTM(10, 16, batch_first=True), nn.LSTM(10, 16, batch_first=True, bidirectional=True)
for name, m in (("unidirectional", uni), ("bidirectional ", bi)):
    out, (h_n, _) = m(x)
    print(f"{name}: output {tuple(out.shape)}, h_n {tuple(h_n.shape)}, {count(m):,} parameters")

# %% 2 | Change the last input, watch the first output (executed)
y = x.clone(); y[:, -1] += 1.0
for name, m in (("unidirectional", uni), ("bidirectional ", bi)):
    print(f"{name}: output at t=0 changed by {(m(x)[0][:, 0] - m(y)[0][:, 0]).abs().max():.3e}")

# %% 3 | Where each direction's final state lives (executed)
out, (h_n, _) = bi(x)
print("h_n", tuple(h_n.shape), "= (layers x directions, batch, hidden)")
print("h_n[0] == output[:, -1, :16] :", torch.allclose(h_n[0], out[:, -1, :16]))
print("h_n[1] == output[:,  0, 16:] :", torch.allclose(h_n[1], out[:, 0, 16:]))

# %% 4 | Stacking layers (executed)
for n in (1, 2, 3, 4):
    m = nn.LSTM(10, 16, num_layers=n, batch_first=True); out, (h_n, _) = m(x)
    print(f"{n} layer(s): output {tuple(out.shape)}, h_n {tuple(h_n.shape)}, {count(m):>6,} parameters")

# %% 5 | Dropout acts between layers, and only in training mode (executed)
m = nn.LSTM(10, 16, num_layers=3, dropout=0.5, batch_first=True)
print(f"train mode, same input twice: outputs differ by {(m(x)[0] - m(x)[0]).abs().max():.3e}")
m.eval()
print(f"eval mode , same input twice: outputs differ by {(m(x)[0] - m(x)[0]).abs().max():.3e}")

# %% 6 | Three layers, two directions (executed)
m = nn.LSTM(10, 16, num_layers=3, batch_first=True, bidirectional=True); out, (h_n, _) = m(x)
print(f"output {tuple(out.shape)}, h_n {tuple(h_n.shape)}: 3 layers x 2 directions = {h_n.shape[0]} rows")
