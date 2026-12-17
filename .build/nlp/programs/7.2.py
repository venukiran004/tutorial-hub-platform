# %% 1 | table
[["Part", "What it does"],
 ["Image encoder", "a vision transformer or a ResNet turns an image into one vector"],
 ["Text encoder", "a transformer turns a caption into one vector of the same size"],
 ["Comparison", "cosine similarity between the two vectors"],
 ["Training data", "400 million pairs of an image and its text, collected from the web"],
 ["Objective", "matching pairs get a high similarity, all other pairs in the batch a low one"]]

# %% use
InfoNCE, symmetric

# %% after:InfoNCE, symmetric | The loss at its two extremes (executed)
import math, torch
torch.manual_seed(0)
images = torch.randn(8, 16)                                  # 8 pairs, 16 numbers each
print(f"caption vector equals image vector: {clip_loss(images, images).item():.4f}")
print(f"no relation at all:                 {clip_loss(images, torch.randn(8, 16)).item():.4f}")
print(f"guessing equally among 8 captions:  ln(8) = {math.log(8):.4f}")

# %% 2 | Chance level and negatives per image (executed)
for n in (8, 32, 256, 1024, 32768):
    print(f"batch {n:6,}: ln(batch) {math.log(n):7.4f}   negatives per image {n - 1:6,}")

# %% 3 | What the temperature does (executed)
torch.manual_seed(0)
a = torch.randn(8, 16)
noisy, unrelated = a + 0.6 * torch.randn(8, 16), torch.randn(8, 16)           # captions that roughly match, and captions that do not
for temperature in (0.01, 0.07, 0.20, 1.00):
    print(f"temperature {temperature:.2f}: loss {clip_loss(a, noisy, temperature).item():7.4f} for matching pairs, {clip_loss(a, unrelated, temperature).item():8.4f} for unrelated ones")

# %% 4 | Four drawn images, four labels (executed)
from PIL import Image, ImageDraw, ImageFont
from transformers import CLIPModel, CLIPProcessor
clip = CLIPModel.from_pretrained("openai/clip-vit-base-patch32").eval()
processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")

def draw(what):
    im = Image.new("RGB", (224, 224), "white"); d = ImageDraw.Draw(im)
    if what == "red circle": d.ellipse((50, 50, 174, 174), fill="red")
    if what == "blue square": d.rectangle((50, 50, 174, 174), fill="blue")
    if what == "green triangle": d.polygon([(112, 40), (40, 180), (184, 180)], fill="green")
    if what == "black bars":
        for y in range(40, 190, 24): d.rectangle((30, y, 194, y + 10), fill="black")
    if what == "real words": d.multiline_text((24, 60), "The cat sat\non the mat", fill="black", font=ImageFont.load_default(34))
    return im

def classify(image, labels):
    with torch.no_grad():
        return clip(**processor(text=labels, images=image, return_tensors="pt", padding=True)).logits_per_image.softmax(-1)[0]

labels = ["a photo of a circle", "a photo of a square", "a photo of a triangle", "a photo of text"]
print(f"{'image':15} circle  square triangle  text")
for name in ("red circle", "blue square", "green triangle", "black bars", "real words"):
    print(f"{name:15}" + "  ".join(f"{p:.4f}" for p in classify(draw(name), labels).tolist()))

# %% 5 | The same image, four ways to write the labels (executed)
for wording in ("a photo of a {}", "a {}", "{}"):
    p = classify(draw("red circle"), [wording.format(s) for s in ("red circle", "blue square", "green triangle")])
    q = classify(draw("red circle"), [wording.format(s) for s in ("circle", "square", "triangle")])
    print(f"{wording!r:20} with the colour {p[0]:.4f}   without it {q[0]:.4f}")
