# %% 1 | Pretrained against from scratch on 2,000 images (executed on a CPU; about ten minutes)
import time, torch, torch.nn as nn
from torch.utils.data import DataLoader, Subset
from torchvision import datasets, models
from torchvision.transforms import v2
norm = v2.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
tf = v2.Compose([v2.ToImage(), v2.Resize(128), v2.ToDtype(torch.float32, scale=True), norm])
train = Subset(datasets.CIFAR10("data", train=True, download=True, transform=tf), range(2000))
test = Subset(datasets.CIFAR10("data", train=False, download=True, transform=tf), range(1000))

def run(pretrained):
    torch.manual_seed(0)
    model = models.resnet18(weights="IMAGENET1K_V1" if pretrained else None)
    if pretrained:
        for p in model.parameters():
            p.requires_grad = False                              # freeze the backbone
    model.fc = nn.Linear(512, 10)                                # a new head, always trainable
    params = [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.Adam(params, lr=1e-3)
    start = time.perf_counter()
    for epoch in range(2):
        model.train()
        for x, y in DataLoader(train, 64, shuffle=True):
            opt.zero_grad(); nn.functional.cross_entropy(model(x), y).backward(); opt.step()
    secs = time.perf_counter() - start
    model.eval()
    with torch.no_grad():
        acc = sum((model(x).argmax(1) == y).sum().item() for x, y in DataLoader(test, 100)) / len(test)
    return acc, sum(p.numel() for p in params), secs
for name, pre in (("pretrained backbone, frozen", True), ("same architecture, from scratch", False)):
    acc, n, secs = run(pre)
    print(f"{name:33s} test accuracy {acc:.1%}   trainable {n:>10,}   {secs:.0f} s")

# %% 2 | A frozen parameter gets no gradient at all (executed)
model = models.resnet18(weights="IMAGENET1K_V1")
for p in model.parameters(): p.requires_grad = False
for p in model.layer4.parameters(): p.requires_grad = True       # unfreeze the last stage
model.fc = nn.Linear(512, 10)
torch.manual_seed(0)
nn.functional.cross_entropy(model(torch.randn(4, 3, 128, 128)), torch.randint(0, 10, (4,))).backward()
for name, p in [("conv1 (frozen)", model.conv1.weight), ("layer4.0.conv1 (unfrozen)", model.layer4[0].conv1.weight), ("fc (new)", model.fc.weight)]:
    print(f"{name:26s} requires_grad={str(p.requires_grad):5s} grad={'None' if p.grad is None else f'norm {p.grad.norm():.3f}'}")

# %% 3 | How far one step moves a pretrained layer (executed)
x, y = torch.randn(8, 3, 128, 128), torch.randint(0, 10, (8,))
for lr in (1e-5, 1e-3, 1e-1):
    torch.manual_seed(0)
    m = models.resnet18(weights="IMAGENET1K_V1"); m.fc = nn.Linear(512, 10)
    w = m.layer4[1].conv2.weight; before = w.detach().clone()
    opt = torch.optim.Adam(m.parameters(), lr=lr)
    nn.functional.cross_entropy(m(x), y).backward(); opt.step()
    print(f"lr={lr:.0e} -> weights moved {((w - before).norm() / before.norm()).item():8.2%} of their norm in one step")

# %% 4 | The input distribution a pretrained network expects (executed)
raw = torch.rand(3, 224, 224)                                    # pixels in [0, 1]
z = norm(raw)
print(f"raw [0,1] pixels    : mean {raw.mean():.3f}, std {raw.std():.3f}, range [{raw.min():.2f}, {raw.max():.2f}]")
print(f"ImageNet-normalised : mean {z.mean():.3f}, std {z.std():.3f}, range [{z.min():.2f}, {z.max():.2f}]")
