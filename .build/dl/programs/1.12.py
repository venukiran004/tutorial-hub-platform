# %% 1 | Overfit one batch (executed)
import torch, torch.nn as nn
torch.manual_seed(0)
X, y = torch.randn(32, 20), torch.randint(0, 3, (32,))          # random inputs, random labels: nothing to generalise
model = nn.Sequential(nn.Linear(20, 128), nn.ReLU(), nn.Linear(128, 3))
opt = torch.optim.Adam(model.parameters(), lr=1e-2)
for step in range(201):
    loss = nn.functional.cross_entropy(model(X), y)
    if step % 50 == 0:
        print(f"step {step:3d}: loss {loss.item():.4f}")
    opt.zero_grad(); loss.backward(); opt.step()

# %% 2 | Clipping by norm and by value (executed)
def clipped(fn, limit):
    p = nn.Parameter(torch.zeros(2))
    p.grad = torch.tensor([3.0, 4.0])
    fn([p], limit)
    return p.grad
g = torch.tensor([3.0, 4.0])
by_norm = clipped(nn.utils.clip_grad_norm_, 1.0)
by_value = clipped(nn.utils.clip_grad_value_, 1.0)
cos = lambda a, b: nn.functional.cosine_similarity(a, b, dim=0).item()
print(f"original gradient     : {g.tolist()}  norm {g.norm():.2f}")
print(f"clip_grad_norm_(1.0)  : {[round(v, 4) for v in by_norm.tolist()]}  norm {by_norm.norm():.2f}  cosine with original {cos(g, by_norm):.4f}")
print(f"clip_grad_value_(1.0) : {by_value.tolist()}  cosine with original {cos(g, by_value):.4f}")
