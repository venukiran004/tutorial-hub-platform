# %% 1 | Patches per image (executed)
for side, p in ((224, 16), (224, 32), (384, 16), (448, 16)):
    print(f"{side} x {side}, patch {p}: {side // p} x {side // p} = {(side // p) ** 2:3d} patches of {p * p * 3:,} numbers")

# %% 2 | ViT-Base, taken apart (executed)
import torch
from transformers import ViTConfig, ViTModel
torch.manual_seed(0)
vit = ViTModel(ViTConfig()).eval(); c = vit.config                  # the configuration of google/vit-base-patch16-224, untrained
conv = vit.embeddings.patch_embeddings.projection
print(f"hidden {c.hidden_size}, layers {c.num_hidden_layers}, heads {c.num_attention_heads}, {sum(p.numel() for p in vit.parameters()):,} parameters")
print(f"patch embedding: Conv2d, {conv.in_channels} -> {conv.out_channels}, kernel {conv.kernel_size}, stride {conv.stride}")
x = torch.randn(1, 3, 224, 224)
with torch.no_grad(): out = vit(x).last_hidden_state
print(f"image {tuple(x.shape)} -> {tuple(out.shape)}: 196 patches and one [CLS]")
patches = x.unfold(2, 16, 16).unfold(3, 16, 16).permute(0, 2, 3, 1, 4, 5).reshape(1, 196, 768)
linear = patches @ conv.weight.reshape(768, 768).T + conv.bias
print("cutting patches and multiplying by one matrix gives the same:", torch.allclose(linear, conv(x).flatten(2).transpose(1, 2), atol=1e-5))

# %% 3 | Where the parameters are (executed)
total = sum(p.numel() for p in vit.parameters())
group = {"embeddings": 0, "attention": 0, "feed-forward": 0, "other": 0}
for n, p in vit.named_parameters():
    group["embeddings" if n.startswith("embeddings") else "attention" if any(k in n for k in ("attention", "q_proj", "k_proj", "v_proj", "o_proj")) else "feed-forward" if any(k in n for k in ("mlp", "intermediate", "output")) else "other"] += p.numel()
for name, n in group.items(): print(f"{name:13s} {n:>11,}   {n / total:6.1%}")
print(f"GPT-2 small's token table: {50257 * 768:,} of 124,439,808 = {50257 * 768 / 124439808:.1%}")

# %% 4 | Resolution against attention (executed)
for side in (224, 384, 448, 896):
    n = (side // 16) ** 2 + 1
    print(f"{side} x {side}: {n:5,} tokens, {n * n:>10,} attention entries per head and layer, {n * n / 197 ** 2:6.1f}x")

# %% 5 | table
[["Pretraining data", "Images", "Outcome reported in the ViT paper"], ["ImageNet-1k", "1.3 million", "ResNets ahead"], ["ImageNet-21k", "14 million", "About equal"], ["JFT-300M", "300 million", "ViT ahead"]]

# %% 6 | Windows of 7 x 7 patches (executed)
for side in (224, 448, 896):
    n = (side // 16) ** 2
    print(f"{side} x {side}: {n:5,} patches   all pairs {n * n:>9,}   inside 7 x 7 windows {n * 49:>7,}   {n / 49:.0f}x fewer")
