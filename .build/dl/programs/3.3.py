# %% hidden | hidden
import torch, torch.nn as nn, torch.nn.functional as F
# %% use | hidden
The task
# %% 1 | Gradient reaching step 0, RNN against LSTM (executed)
import torch, torch.nn as nn, torch.nn.functional as F
class Model(nn.Module):
    def __init__(self, cell, forget_bias=None, hidden=32):
        super().__init__()
        self.emb, self.cell, self.head = nn.Embedding(8, 16), cell(16, hidden, batch_first=True), nn.Linear(hidden, 2)
        if forget_bias is not None:
            with torch.no_grad():
                self.cell.bias_ih_l0[hidden:2 * hidden].fill_(forget_bias)
                self.cell.bias_hh_l0[hidden:2 * hidden].fill_(0.0)
    def forward(self, x):
        self.e = self.emb(x); self.e.retain_grad()
        return self.head(self.cell(self.e)[0][:, -1])
for T in (5, 20, 80):
    for name, cell in (("rnn ", nn.RNN), ("lstm", nn.LSTM)):
        torch.manual_seed(0)
        m, (x, y) = Model(cell), make(32, T)
        F.cross_entropy(m(x), y).backward()
        g = m.e.grad.norm(dim=(0, 2))
        print(f"T={T:2d} {name}: step 0 receives {g[0]:.3e}, step {T-1} receives {g[-1]:.3e}")

# %% 2 | 3,000 training steps at each lag, three seeds each (executed; several minutes on a CPU)
def accuracy(T, cell, forget_bias=None, seed=0):
    torch.manual_seed(seed)
    m = Model(cell, forget_bias); opt = torch.optim.Adam(m.parameters(), lr=1e-3)
    for _ in range(3000):
        x, y = make(64, T)
        opt.zero_grad(); F.cross_entropy(m(x), y).backward()
        nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
    x, y = make(2000, T)
    return (m(x).argmax(1) == y).float().mean().item()
print(" lag T   RNN, seeds 0 1 2          LSTM, seeds 0 1 2")
for T in (10, 20, 30, 50):
    row = ["  ".join(f"{accuracy(T, cell, seed=s):5.0%}" for s in range(3)) for cell in (nn.RNN, nn.LSTM)]
    print(f"{T:6d}   {row[0]}       {row[1]}")

# %% 3 | Where the forget gate starts (executed)
torch.manual_seed(0)
for name, fb in (("PyTorch default", None), ("bias set to 1.0", 1.0)):
    m, (x, y) = Model(nn.LSTM, fb), make(256, 1)
    c = m.cell; z = m.emb(x[:, 0]) @ c.weight_ih_l0.T + c.bias_ih_l0 + c.bias_hh_l0
    f = torch.sigmoid(z[:, 32:64]).mean().item()
    print(f"{name}: mean forget gate {f:.4f}   to the power 20 = {f**20:.2e}   to the power 50 = {f**50:.2e}")

# %% 4 | The same runs with the forget bias at one (executed)
print(" lag T   LSTM with forget bias 1.0, seeds 0 1 2")
for T in (20, 30, 50):
    print(f"{T:6d}   " + "  ".join(f"{accuracy(T, nn.LSTM, 1.0, seed=s):5.0%}" for s in range(3)))
