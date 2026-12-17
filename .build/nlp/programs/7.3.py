# %% 1 | What each LLaVA training stage updates (executed)
import torch
from torch import nn
projector = nn.Sequential(nn.Linear(1024, 4096), nn.GELU(), nn.Linear(4096, 4096))   # CLIP width -> Vicuna width
p = sum(w.numel() for w in projector.parameters())
vision, llm = 303e6, 6.74e9                        # CLIP ViT-L/14 and Vicuna 7B, rounded
print(f"projector: {p:,} parameters")
print(f"stage 1 trains the projector only:        {p / (p + vision + llm):6.2%} of the system")
print(f"stage 2 trains projector + language model: {(p + llm) / (p + vision + llm):5.1%} of the system")

# %% 2 | What the language model's tokens look like (executed)
from transformers import AutoModelForCausalLM
e = AutoModelForCausalLM.from_pretrained("gpt2").get_input_embeddings().weight.detach()
print(f"GPT-2 token embeddings: {tuple(e.shape)}, standard deviation {e.std():.4f}, mean length {e.norm(dim=1).mean():.4f}")
x = torch.randn(1, 576, 1024)                      # 24 x 24 image patches from the vision encoder
print("projected patches:", tuple(projector(x).shape), "= 576 extra tokens in the prompt")

# %% 3 | Captions for two photographs and one drawing (executed)
from PIL import Image, ImageDraw
from sklearn.datasets import load_sample_image
from transformers import BlipForConditionalGeneration, BlipProcessor
name = "Salesforce/blip-image-captioning-base"
processor = BlipProcessor.from_pretrained(name); blip = BlipForConditionalGeneration.from_pretrained(name).eval()

def caption(image, text=None):
    with torch.no_grad(): out = blip.generate(**processor(images=image, text=text, return_tensors="pt"), max_new_tokens=20)
    return processor.decode(out[0], skip_special_tokens=True)

circle = Image.new("RGB", (384, 384), "white"); ImageDraw.Draw(circle).ellipse((90, 90, 294, 294), fill="red")
images = {"photo of a flower": Image.fromarray(load_sample_image("flower.jpg")),
          "photo of a pagoda": Image.fromarray(load_sample_image("china.jpg")), "drawn red circle": circle}
print(f"{sum(w.numel() for w in blip.parameters()):,} parameters")
for what, image in images.items(): print(f"{what:18} -> {caption(image)}")

# %% 4 | Asking for one fact at a time (executed)
for what, image in images.items():
    for start in ("the colour of this is", "there are"): print(f"{what:18} {start:22} -> {caption(image, start)}")
