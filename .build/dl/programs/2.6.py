# %% 1 | One image through the training pipeline five times (executed)
import numpy as np, torch
from torchvision.transforms import v2
train_tf = v2.Compose([v2.RandomResizedCrop(224, scale=(0.3, 1.0)), v2.RandomHorizontalFlip(), v2.ColorJitter(0.4, 0.4, 0.4)])
eval_tf = v2.Compose([v2.Resize(256), v2.CenterCrop(224)])
yy, xx = torch.meshgrid(torch.linspace(0, 1, 256), torch.linspace(0, 1, 256), indexing="ij")
img = torch.stack([xx, yy, (xx * yy + 0.3 * torch.sin(12 * xx)).clamp(0, 1)])          # a smooth test image
torch.manual_seed(0)
draws = [train_tf(img) for _ in range(5)]
for i, d in enumerate(draws):
    print(f"draw {i}: {tuple(d.shape)}  mean {d.mean():.3f}  std {d.std():.3f}  mean |difference from draw 0| {(d - draws[0]).abs().mean():.3f}")

# %% 2 | Evaluation must be deterministic (executed)
for name, tf in (("eval ", eval_tf), ("train", train_tf)):
    a, b, c = tf(img), tf(img), tf(img)
    print(f"three {name} passes identical: {torch.equal(a, b) and torch.equal(b, c)}")

# %% 3 | A horizontal flip is a claim about the labels (executed)
t = torch.arange(6.0).reshape(1, 2, 3)
print("original:\n", t[0].numpy())
print("flipped :\n", v2.functional.horizontal_flip(t)[0].numpy())

# %% 4 | MixUp blends the pixels and the labels together (executed)
white, black = torch.ones(3, 4, 4), torch.zeros(3, 4, 4)
ya, yb = torch.tensor([1.0, 0, 0]), torch.tensor([0, 0, 1.0])
for lam in (0.9, 0.7, 0.5):
    x, y = lam * white + (1 - lam) * black, lam * ya + (1 - lam) * yb
    print(f"lambda={lam}: pixel value {x[0, 0, 0]:.2f}, label {[round(v, 3) for v in y.tolist()]}")

# %% 5 | What Beta(0.2, 0.2) actually draws (executed)
lam = np.random.default_rng(0).beta(0.2, 0.2, 100_000)
print(f"mean {lam.mean():.3f}, share below 0.1 or above 0.9: {((lam < 0.1) | (lam > 0.9)).mean():.1%}")

# %% 6 | CutMix: the area you get is not the area you asked for (executed)
H = W = 224
for lam in (0.9, 0.5):
    side = int(H * np.sqrt(1 - lam))                             # integer pixels, so the area is rounded
    print(f"target lambda={lam}: patch {side}x{side} = {side**2:,} of {H*W:,} pixels -> actual lambda {1 - side**2 / (H*W):.4f}")

# %% 7 | Test-time augmentation: vote or average (executed)
logits = torch.tensor([[0.2, 1.8, 2.1], [0.1, 2.6, 2.2], [0.3, 1.0, 2.4], [0.0, 1.2, 2.0], [0.4, 1.5, 2.3]])
print("per-view predictions:", logits.argmax(1).tolist())
print("majority vote       :", logits.argmax(1).mode().values.item())
print("averaged probability:", logits.softmax(1).mean(0).argmax().item(), [round(v, 3) for v in logits.softmax(1).mean(0).tolist()])
