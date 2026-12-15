# %% 1 | Gradient of the last output with respect to every input (executed)
import torch, torch.nn as nn
for T in (5, 10, 20, 50, 100, 200):
    torch.manual_seed(0)
    rnn = nn.RNN(8, 16, batch_first=True)
    x = torch.randn(1, T, 8, requires_grad=True)
    out, _ = rnn(x)
    out[0, -1].sum().backward()
    g = x.grad[0].norm(dim=1)
    ratio = f"{g[-1] / g[0]:.2e}" if g[0] > 0 else "infinite"
    print(f"T={T:3d}: at the last step {g[-1]:.3e}, at the first step {g[0]:.3e}, ratio {ratio}")

# %% 2 | The activation derivative is at most one (executed)
for z in (0.0, 0.5, 1.0, 2.0, 3.0):
    print(f"tanh'({z}) = {1 - torch.tanh(torch.tensor(z))**2:.4f}")

# %% 3 | The same recurrence at three weight scales (executed)
torch.manual_seed(0)
base = torch.randn(32, 32, dtype=torch.float64) / 32**0.5
base /= torch.linalg.eigvals(base).abs().max()                   # now the largest eigenvalue is exactly 1
for scale in (0.5, 0.95, 1.5):
    W = base * scale
    h = torch.zeros(32, dtype=torch.float64); J = torch.eye(32, dtype=torch.float64)
    gen = torch.Generator().manual_seed(1)
    for _ in range(50):
        h = torch.tanh(W @ h + 0.1 * torch.randn(32, dtype=torch.float64, generator=gen))
        J = torch.diag(1 - h**2) @ W @ J                         # chain rule, one more factor per step
    print(f"|largest eigenvalue| = {torch.linalg.eigvals(W).abs().max():.2f}  ->  ||dh_50/dh_0|| = {J.norm():.3e}")

# %% 4 | Clipping an exploding gradient (executed)
torch.manual_seed(0)
rnn = nn.RNN(8, 16, batch_first=True, nonlinearity="relu")
with torch.no_grad(): rnn.weight_hh_l0.mul_(2.5)                 # deliberately too large
out, _ = rnn(torch.randn(4, 30, 8)); out[:, -1].pow(2).mean().backward()
before = nn.utils.clip_grad_norm_(rnn.parameters(), 1.0)
after = torch.stack([p.grad.norm() for p in rnn.parameters()]).norm()
print(f"gradient norm before clipping: {before:.3e}\nafter clip_grad_norm_(1.0)   : {after:.3f}")

# %% 5 | Truncated backpropagation: the state carries on, the gradient does not (executed)
torch.manual_seed(0)
rnn, k = nn.RNN(8, 16, batch_first=True), 35
x, h, reach = torch.randn(1, 1000, 8, requires_grad=True), None, []
for start in range(0, 1000, k):
    out, h = rnn(x[:, start:start + k], h)
    last = out[0, -1].sum()
    g, = torch.autograd.grad(last, x)
    reach.append(int((g[0].norm(dim=1) > 0).sum()))
    h = h.detach()                                               # cut the graph, keep the numbers
print(f"chunks of {k}: {len(reach)}   furthest any gradient reached back: {max(reach)} steps of 1000")
print(f"states kept in memory for the backward pass: {k} instead of 1000 ({1000 / k:.0f}x fewer)")
