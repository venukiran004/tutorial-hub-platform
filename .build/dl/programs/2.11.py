# %% hidden | hidden
import torch, torch.nn as nn, torch.optim as optim
# %% use | hidden
CustomCNN
# %% 1 | Where the parameters live (executed)
model = CustomCNN(num_classes=10)
count = lambda m: sum(p.numel() for p in m.parameters())
for name, part in (("features", model.features), ("classifier", model.classifier)):
    print(f"{name:10s} {count(part):>10,}  ({count(part) / count(model):.1%})")
print(f"{'total':10s} {count(model):>10,}")

# %% 2 | One set of weights, three input sizes (executed)
model.eval()
with torch.no_grad():
    for size in (224, 160, 96):
        print(f"input {size}x{size} -> logits {tuple(model(torch.zeros(1, 3, size, size)).shape)}")

# %% 3 | The training step on a small batch, printing the norm before clipping (executed on a CPU, so without AMP)
torch.manual_seed(0)
model = CustomCNN(num_classes=10)
images, labels = torch.randn(16, 3, 32, 32), torch.randint(0, 10, (16,))
optimizer = optim.AdamW(model.parameters(), lr=1e-3, weight_decay=0.01)
scheduler = optim.lr_scheduler.OneCycleLR(optimizer, max_lr=1e-3, total_steps=6)
for step in range(6):
    optimizer.zero_grad()
    loss = nn.functional.cross_entropy(model(images), labels)
    loss.backward()
    norm = nn.utils.clip_grad_norm_(model.parameters(), 1.0)     # returns the norm BEFORE clipping
    lr = scheduler.get_last_lr()[0]
    optimizer.step(); scheduler.step()
    print(f"step {step}: loss {loss.item():.4f}  grad norm before clipping {norm:.3f}  lr used {lr:.2e}")

# %% 4 | The whole one-cycle schedule over 100 steps (executed)
opt = optim.AdamW([torch.zeros(1, requires_grad=True)], lr=1e-3)
sched, lrs = optim.lr_scheduler.OneCycleLR(opt, max_lr=1e-3, total_steps=100), []
for _ in range(100):
    lrs.append(sched.get_last_lr()[0]); opt.step(); sched.step()
peak = max(range(100), key=lrs.__getitem__)
print(f"start {lrs[0]:.2e}   peak {lrs[peak]:.2e} at step {peak}   end {lrs[-1]:.2e}")
