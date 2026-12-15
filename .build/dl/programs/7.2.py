# %% 1 | Raising the learning rate until it breaks (executed)
import torch, torch.nn as nn
torch.manual_seed(0)
X, y = torch.randn(256, 20), torch.randn(256, 1)
def losses(lr, steps=12):
    torch.manual_seed(1)
    net = nn.Sequential(nn.Linear(20, 64), nn.ReLU(), nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, 1))
    opt, out = torch.optim.SGD(net.parameters(), lr=lr), []
    for _ in range(steps):
        loss = nn.functional.mse_loss(net(X), y); out.append(loss.item())
        opt.zero_grad(); loss.backward(); opt.step()
    return out
for lr in (0.05, 0.5, 2.0):
    print(f"lr={lr}: " + "  ".join(f"{v:.3g}" for v in losses(lr)[::2]))
# %% use | hidden
Measure it
# %% 2 | A layer pushed into the dead zone (executed)
torch.manual_seed(0)
layer, x = nn.Linear(20, 64), torch.randn(512, 20)
with torch.no_grad(): layer.weight.mul_(0.5); layer.bias.fill_(-5.0)
out = torch.relu(layer(x)); out.sum().backward()
print(f"bias -5.0: {dead_relu_fraction(out):.0%} of units output 0 for every input, gradient norm {layer.weight.grad.norm():.1f}")
layer.zero_grad()
leaky = nn.functional.leaky_relu(layer(x), 0.01); leaky.sum().backward()
print(f"LeakyReLU(0.01) on the same layer: smallest output {leaky.min():.3f}, gradient norm {layer.weight.grad.norm():.1f}")
