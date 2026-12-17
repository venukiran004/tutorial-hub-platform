# %% 1 | Pixels against latents (executed)
for side in (256, 512, 1024):
    pixels, latent = side * side * 3, (side // 8) ** 2 * 4          # 8x smaller on each side, 4 channels
    print(f"{side:4} x {side:<4}  pixels {pixels:9,}   latent {side // 8} x {side // 8} x 4 = {latent:6,}   {pixels / latent:.0f}x fewer numbers")

# %% 2 | Noise level along the schedule (executed)
import torch
torch.manual_seed(0)
betas = torch.linspace(1e-4, 0.02, 1000)
alpha_bar = torch.cumprod(1 - betas, dim=0)
z0, eps = torch.randn(4096), torch.randn(4096)
print("   t  alpha_bar  signal   noise  correlation with the clean latent")
for t in (0, 100, 300, 500, 700, 900, 999):
    a = alpha_bar[t]; zt = a.sqrt() * z0 + (1 - a).sqrt() * eps
    print(f"{t:4}  {a:.6f}  {a.sqrt():.4f}  {(1 - a).sqrt():.4f}  {torch.corrcoef(torch.stack([zt, z0]))[0, 1]:7.4f}")

# %% 3 | From the noise back to the clean latent (executed)
for t in (100, 500, 999):
    a = alpha_bar[t]; zt = a.sqrt() * z0 + (1 - a).sqrt() * eps
    exact = (zt - (1 - a).sqrt() * eps) / a.sqrt()
    rough = (zt - (1 - a).sqrt() * (eps + 0.05 * torch.randn(4096))) / a.sqrt()      # the noise predicted with a 5% error
    print(f"t {t:3}: with the true noise, largest error {(exact - z0).abs().max():.1e}; with 5% error in the noise, typical error {(rough - z0).std():.2f}")

# %% 4 | Guidance as a line through two predictions (executed)
uncond, cond = torch.tensor([0.10, -0.20, 0.30]), torch.tensor([0.25, -0.05, 0.20])
for w in (0.0, 1.0, 3.0, 7.5, 15.0):
    g = uncond + w * (cond - uncond)
    print(f"w {w:4}: {[round(v, 3) for v in g.tolist()]}   distance from the conditional prediction {(g - cond).norm():.4f}")

# %% 5 | U-Net calls for one image (executed)
for steps in (20, 50, 100):
    print(f"{steps:3} steps: {steps:3} calls without guidance, {2 * steps:3} with it")

# %% 6 | table
[["Step in the lineage", "What changed"],
 ["GANs (2014)", "a generator learns to fool a second network; sharp images, unstable training"],
 ["VAEs", "an encoder and a decoder with a smooth latent space; stable, blurry"],
 ["Diffusion (2020 onwards)", "learn to remove noise step by step; stable and sharp, many steps"],
 ["Latent diffusion (Stable Diffusion)", "run the diffusion on compressed latents, guided by a CLIP text encoder"],
 ["DiT and flow matching (Stable Diffusion 3, Flux)", "a transformer in place of the U-Net, and straighter paths that need fewer steps"]]
