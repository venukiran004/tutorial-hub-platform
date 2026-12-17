# %% 0 | hidden
import torch, torch.nn.functional as F
from transformers import CLIPModel, AutoTokenizer
torch.set_printoptions(precision=3, sci_mode=False)
# %% 1 | CLIP's two towers (executed)
clip = CLIPModel.from_pretrained("openai/clip-vit-base-patch32").eval()
tok = AutoTokenizer.from_pretrained("openai/clip-vit-base-patch32")
count = lambda m: sum(p.numel() for p in m.parameters())
print(f"image tower {count(clip.vision_model):,} parameters, output {clip.config.vision_config.hidden_size} -> {clip.config.projection_dim}")
print(f"text tower  {count(clip.text_model):,} parameters, output {clip.config.text_config.hidden_size} -> {clip.config.projection_dim}")

# %% 2 | Five captions in the shared space (executed)
texts = ["a photo of a dog", "a photo of a puppy", "a photo of a cat", "a photo of a car", "an aerial view of a city"]
batch = tok(texts, padding=True, return_tensors="pt")
with torch.no_grad(): v = F.normalize(clip.text_projection(clip.text_model(**batch).pooler_output), dim=-1)
for t, row in zip(texts, v @ v.T): print(f"{t:26s}" + "".join(f"{c:7.3f}" for c in row))

# %% 3 | The temperature CLIP learned (executed)
s = clip.logit_scale.item(); print(f"logit_scale {s:.4f}   exp(logit_scale) = {torch.tensor(s).exp():.2f}")

# %% 4 | What one image costs in tokens (executed)
for side, p in ((224, 14), (336, 14), (384, 16), (672, 14), (1024, 14)):
    n = (side // p) ** 2; print(f"{side} x {side}, patch {p}: {n:5,} tokens = {n / 4096:6.1%} of a 4,096-token context")
