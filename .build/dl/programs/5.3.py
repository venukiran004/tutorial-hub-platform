# %% 1 | H(H + D) + H, counted (executed)
import torch, torch.nn as nn
H, D = 128, 64
print(f"formula {H*H + H*D + H:,}   PyTorch {sum(p.numel() for p in nn.RNN(D, H).parameters()):,}   (its second bias vector adds {H})")

# %% 2 | The Jacobian across fifty steps, at three weight scales (executed)
torch.manual_seed(0)
base = torch.randn(32, 32, dtype=torch.float64) / 32**0.5
base /= torch.linalg.eigvals(base).abs().max()                   # now the largest eigenvalue is exactly 1
for scale in (0.5, 0.95, 1.5):
    W = base * scale
    h = torch.zeros(32, dtype=torch.float64); J = torch.eye(32, dtype=torch.float64)
    gen = torch.Generator().manual_seed(1)
    for _ in range(50):
        h = torch.tanh(W @ h + 0.1 * torch.randn(32, dtype=torch.float64, generator=gen))
        J = torch.diag(1 - h**2) @ W @ J
    print(f"|largest eigenvalue| = {torch.linalg.eigvals(W).abs().max():.2f}  ->  ||dh_50/dh_0|| = {J.norm():.3e}")
