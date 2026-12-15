# %% 1 | The series, a temporal split and a scaler fitted on the past (executed)
import numpy as np, torch, torch.nn as nn
rng, days, w = np.random.default_rng(0), np.arange(1000), 60
price = 100 + 0.04 * days + 10 * np.sin(2 * np.pi * days / 250) + rng.normal(0, 3.0, 1000)
split = 800                                                      # past on the left, future on the right
mu, sd = price[:split].mean(), price[:split].std()               # the future never touches the scaler
z = (price - mu) / sd
X = np.stack([z[t - w:t] for t in range(w, 1000)])[..., None]
y, day = z[w:], days[w:]
tr, te = day < split, day >= split
print(f"range [{price.min():.1f}, {price.max():.1f}], standard deviation of the noise 3.0")
print(f"scaler from days 0 to {split - 1}: mean {mu:.2f}, sd {sd:.2f}")
print(f"train windows {X[tr].shape}, test windows {X[te].shape}")

# %% 2 | Three networks against two baselines (executed)
class Forecaster(nn.Module):
    def __init__(self, cell):
        super().__init__()
        self.rnn, self.head = cell(1, 32, batch_first=True), nn.Linear(32, 1)
    def forward(self, x): return self.head(self.rnn(x)[0][:, -1])[:, 0]
def fit(cell, tr, te, epochs=60):
    torch.manual_seed(0)
    Xt, yt = torch.tensor(X, dtype=torch.float32), torch.tensor(y, dtype=torch.float32)
    m = Forecaster(cell); opt = torch.optim.Adam(m.parameters(), lr=3e-3); idx = torch.tensor(np.where(tr)[0])
    for _ in range(epochs):
        for b in idx[torch.randperm(len(idx))].split(64):
            opt.zero_grad(); nn.functional.mse_loss(m(Xt[b]), yt[b]).backward(); opt.step()
    with torch.no_grad(): return m(Xt[torch.tensor(te)]).numpy()
truth = price[w:][te]
def report(name, pred): print(f"{name:26s} RMSE {np.sqrt(((pred - truth)**2).mean()):6.3f}   MAE {np.abs(pred - truth).mean():6.3f}")
for name, cell in (("RNN", nn.RNN), ("LSTM", nn.LSTM), ("GRU", nn.GRU)):
    report(name, fit(cell, tr, te) * sd + mu)
report("naive: yesterday's price", price[w - 1:-1][te]); report("mean of the training days", np.full(te.sum(), mu))
clean = 100 + 0.04 * days + 10 * np.sin(2 * np.pi * days / 250)      # known only because we built the series
report("perfect model: noise only", clean[w:][te])

# %% 3 | Does a random split flatter the score? (executed)
rnd = np.zeros(len(y), bool); rnd[np.random.default_rng(1).permutation(len(y))[:te.sum()]] = True
for name, a, b in (("random  ", ~rnd, rnd), ("temporal", tr, te)):
    e = fit(nn.LSTM, a, b) - y[b]
    print(f"{name} split: test RMSE {np.sqrt((e**2).mean()):.4f} (normalised units)")
