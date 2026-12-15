# %% 1 | Parameters of the famous architectures (executed)
import torch, torch.nn as nn
from torchvision import models
count = lambda m: sum(p.numel() for p in m.parameters())
for name in ["alexnet", "vgg16", "googlenet", "resnet18", "resnet50", "densenet121", "mobilenet_v2", "efficientnet_b0", "convnext_tiny"]:
    kw = dict(init_weights=False) if name == "googlenet" else {}
    print(f"{name:16s} {count(getattr(models, name)(weights=None, **kw)):>12,}")

# %% 2 | Where VGG16 keeps its parameters (executed)
vgg = models.vgg16(weights=None)
f, c = count(vgg.features), count(vgg.classifier)
print(f"convolutional features : {f:>12,}  ({f / (f + c):.1%})")
print(f"fully connected head   : {c:>12,}  ({c / (f + c):.1%})")

# %% 3 | Gradient flow through twenty blocks, with and without the shortcut (executed)
class Block(nn.Module):
    def __init__(self, ch, residual):
        super().__init__()
        self.f = nn.Sequential(nn.Conv2d(ch, ch, 3, padding=1, bias=False), nn.BatchNorm2d(ch), nn.ReLU(),
                               nn.Conv2d(ch, ch, 3, padding=1, bias=False), nn.BatchNorm2d(ch))
        self.residual = residual
    def forward(self, x):
        return torch.relu(self.f(x) + x if self.residual else self.f(x))
for residual in (False, True):
    torch.manual_seed(0)
    net = nn.Sequential(*[Block(16, residual) for _ in range(20)])
    net(torch.randn(8, 16, 16, 16)).pow(2).mean().backward()
    g = [b.f[0].weight.grad.norm().item() for b in net]
    print(f"{'residual' if residual else 'plain':9s} 20 blocks: grad norm at block 1 = {g[0]:.3e}, at block 20 = {g[-1]:.3e}, ratio {g[0] / g[-1]:.2f}")

# %% 4 | Zero the last batch-norm scale and the block is the identity (executed)
b = Block(16, residual=True)
nn.init.zeros_(b.f[4].weight)
x = torch.randn(2, 16, 8, 8)
print(f"max |x + F(x) - x| = {((b.f(x) + x) - x).abs().max():.1e}")

# %% 5 | Basic block against bottleneck (executed)
basic = nn.Sequential(nn.Conv2d(256, 256, 3, padding=1), nn.Conv2d(256, 256, 3, padding=1))
bottleneck = nn.Sequential(nn.Conv2d(256, 64, 1), nn.Conv2d(64, 64, 3, padding=1), nn.Conv2d(64, 256, 1))
print(f"basic      3x3 256->256, 3x3 256->256          : {count(basic):>9,}")
print(f"bottleneck 1x1 256->64, 3x3 64->64, 1x1 64->256 : {count(bottleneck):>9,}")
print(f"ratio {count(basic) / count(bottleneck):.2f}x")
