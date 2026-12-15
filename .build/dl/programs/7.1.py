# %% 1 | Fifty layers, three scales (executed)
import torch, torch.nn as nn
for s in (1.5, 1.0, 0.7):
    print(f"each layer x{s}: {s}^50 = {s**50:.3e}")

# %% 2 | The same thing in a real network (executed)
def deep(gain, width=64, depth=30):
    torch.manual_seed(0)
    layers = []
    for _ in range(depth):
        lin = nn.Linear(width, width, bias=False); nn.init.normal_(lin.weight, 0, gain / width**0.5)
        layers += [lin, nn.ReLU()]
    return nn.Sequential(*layers)
x = torch.randn(32, 64, generator=torch.Generator().manual_seed(1))
for name, gain in (("2.5", 2.5), ("sqrt(2), He", 2**0.5), ("0.7", 0.7)):
    net = deep(gain); out = net(x); out.pow(2).mean().sqrt().backward()
    print(f"gain {name:12s}: output size (rms) {out.pow(2).mean().sqrt():.3e}, gradient norm at layer 1 {net[0].weight.grad.norm():.3e}")

# %% 3 | One NaN is enough (executed)
v = torch.tensor([1.0, 2.0, float("nan"), 4.0])
print("sum      :", v.sum().item(), "\nmean     :", v.mean().item(), "\n(v*0).sum:", (v * 0).sum().item())

# %% 4 | Where they come from (executed)
z, inf = torch.tensor(0.0), torch.tensor(float("inf"))
for name, r in (("log(0)", z.log()), ("0/0", z / z), ("sqrt(-1)", torch.tensor(-1.0).sqrt()), ("inf - inf", inf - inf), ("exp(100)", torch.tensor(100.0).exp())):
    print(f"{name:10s} = {r.item():5}   isnan={str(r.isnan().item()):5s}  isinf={r.isinf().item()}")

# %% 5 | Forgetting to scale the pixels (executed)
for name, scale in (("[0, 1]  ", 1.0), ("[0, 255]", 255.0)):
    torch.manual_seed(0)
    X, y = torch.rand(256, 64) * scale, torch.randn(256, 1)
    net = nn.Sequential(nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, 1)); opt = torch.optim.SGD(net.parameters(), lr=0.01); losses = []
    for _ in range(8):
        loss = nn.functional.mse_loss(net(X), y); losses.append(loss.item())
        opt.zero_grad(); loss.backward(); opt.step()
    print(f"pixels in {name}: loss " + " -> ".join(f"{l:.3g}" for l in losses))
