# %% 1 | Confidence with and without label smoothing (executed)
import torch, torch.nn as nn, torch.nn.functional as F
target = torch.tensor([2])
for eps in (0.0, 0.1):
    torch.manual_seed(0)
    z = torch.randn(1, 10, requires_grad=True)                   # train the logits of one example directly
    opt = torch.optim.Adam([z], lr=0.05)
    for _ in range(3000):
        opt.zero_grad()
        F.cross_entropy(z, target, label_smoothing=eps).backward()
        opt.step()
    p = z.softmax(-1)[0]
    print(f"smoothing {eps}: p(true)={p[2]:.4f}  max logit gap={(z.max() - z.min()).item():.2f}")

# %% 2 | Temperature softens the teacher (executed)
teacher = torch.tensor([6.0, 3.0, 2.5, 0.3])
names = ["cat", "dog", "fox", "car"]
for T in (1.0, 2.0, 4.0, 8.0):
    p = (teacher / T).softmax(-1)
    print(f"T={T}: " + "  ".join(f"{n}={v:.3f}" for n, v in zip(names, p)))

# %% 3 | Why the soft loss is multiplied by T² (executed)
student0 = torch.tensor([1.0, 0.5, 0.2, 0.1])
for T in (1.0, 2.0, 4.0, 8.0):
    s = student0.clone().requires_grad_()
    kl = F.kl_div((s / T).log_softmax(-1), (teacher / T).softmax(-1), reduction="sum")
    raw, = torch.autograd.grad(kl, s)
    print(f"T={T}: KL {kl.item():.5f}   |gradient| raw {raw.norm():.5f}   times T² {T * T * raw.norm():.5f}")

# %% 4 | What float16 can represent (executed)
for d in (torch.float16, torch.bfloat16, torch.float32):
    i = torch.finfo(d)
    print(f"{str(d)[6:]:9s} max={i.max:.4g}  smallest normal={i.tiny:.3e}  eps={i.eps:.3g}")

# %% 5 | Small gradients underflow (executed)
for v in (1e-4, 1e-6, 1e-8, 1e-10):
    h = torch.tensor(v, dtype=torch.float16).item()
    print(f"{v:.0e} -> float16 {h:.3e}   {'LOST' if h == 0 else 'kept'}")

# %% 6 | What a loss scale of 65,536 recovers, and what it overflows (executed)
scale = 2.0 ** 16
for v in (1e-6, 1e-8, 1e-10):
    h = torch.tensor(v * scale, dtype=torch.float16)
    print(f"{v:.0e} x {scale:.0f} -> float16 {h.item():.3e} -> unscaled in float32 {h.float().item() / scale:.3e}")
print("a gradient of 3.0 x 65536 in float16 ->", torch.tensor(3.0 * scale, dtype=torch.float16).item(), " (GradScaler skips the step and halves the scale)")
