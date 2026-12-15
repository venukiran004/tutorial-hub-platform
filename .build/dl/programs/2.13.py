# %% hidden | hidden
import torch, torch.nn as nn
# %% use | hidden
DCGAN generator
# %% 1 | Six epochs on 10,000 MNIST digits at 16×16 (executed; a few minutes on a CPU)
import torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
class Discriminator(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(1, 64, 4, 2, 1), nn.LeakyReLU(0.2),                            # 16 -> 8
            nn.Conv2d(64, 128, 4, 2, 1), nn.BatchNorm2d(128), nn.LeakyReLU(0.2),     # 8 -> 4
            nn.Conv2d(128, 1, 4, 1, 0), nn.Flatten(), nn.Sigmoid())                  # 4 -> 1 probability
    def forward(self, x):
        return self.net(x).squeeze(1)
digits = datasets.MNIST("data", train=True, download=True).data[:10_000, None].float() / 127.5 - 1
digits = F.interpolate(digits, size=16, mode="bilinear", antialias=True)
torch.manual_seed(0)
G, D, bce = Generator(), Discriminator(), nn.BCELoss()
optG = torch.optim.Adam(G.parameters(), lr=2e-4, betas=(0.5, 0.999))
optD = torch.optim.Adam(D.parameters(), lr=2e-4, betas=(0.5, 0.999))
print("epoch  D(real)  D(fake)  lossD  lossG")
for epoch in range(6):
    log = []
    for idx in torch.randperm(len(digits)).split(128):
        x, b = digits[idx], len(idx)
        pr, fake = D(x), G(torch.randn(b, 100))
        pf = D(fake.detach())
        lossD = bce(pr, torch.full((b,), 0.9)) + bce(pf, torch.zeros(b))
        optD.zero_grad(); lossD.backward(); optD.step()
        lossG = bce(D(fake), torch.ones(b))
        optG.zero_grad(); lossG.backward(); optG.step()
        log.append([pr.mean().item(), pf.mean().item(), lossD.item(), lossG.item()])
    r, f, ld, lg = torch.tensor(log).mean(0).tolist()
    print(f"{epoch:4d}   {r:6.3f}   {f:6.3f}  {ld:5.3f}  {lg:5.3f}")

# %% 2 | Against the theory (executed)
print("at the theoretical equilibrium, D(x) = 0.5 for every x")
print(f"measured over the last epoch: D(real) = {r:.3f}, D(fake) = {f:.3f}")

# %% 3 | Diversity: how far apart are the samples? (executed)
def spread(x):
    d = torch.pdist(x.flatten(1)); return d.mean().item(), d.min().item()
with torch.no_grad():
    fakes = G(torch.randn(500, 100))
gm, gmin = spread(fakes); rm, rmin = spread(digits[:500])
print(f"500 generated: mean pairwise distance {gm:.2f}, smallest {gmin:.2f}")
print(f"500 real     : mean pairwise distance {rm:.2f}, smallest {rmin:.2f}")
print(f"ratio of means {gm / rm:.2f}")
