# %% 1 | CLIPScore for seven captions of one image (executed)
import torch
from PIL import Image, ImageDraw
from transformers import CLIPModel, CLIPProcessor
name = "openai/clip-vit-base-patch32"
clip = CLIPModel.from_pretrained(name).eval(); processor = CLIPProcessor.from_pretrained(name)
image = Image.new("RGB", (224, 224), "white"); d = ImageDraw.Draw(image)
d.rectangle((20, 72, 92, 144), fill="blue"); d.rectangle((132, 72, 204, 144), fill="blue")       # exactly two blue squares
captions = ["two blue squares", "three blue squares", "one blue square", "two red squares", "two blue circles",
            "a blue square on the left and a blue square on the right", "a photograph of a cat"]
with torch.no_grad(): out = clip(**processor(text=captions, images=image, return_tensors="pt", padding=True))
score = (2.5 * (out.text_embeds @ out.image_embeds.T)[:, 0]).clamp(min=0)                        # CLIPScore = 2.5 x cosine
for c, s in zip(captions, score.tolist()): print(f"{s:.4f}  {s - score[0].item():+.4f}  {c}")

# %% 2 | Can it count? One hundred images with one to five squares (executed)
import random
random.seed(0)
def squares(n, colour="blue"):                     # n squares in random cells of a 4 x 4 grid
    im = Image.new("RGB", (224, 224), "white"); d = ImageDraw.Draw(im)
    for x, y in random.sample([(x * 56 + 8, y * 56 + 8) for x in range(4) for y in range(4)], n): d.rectangle((x, y, x + 38, y + 38), fill=colour)
    return im
def choose(images, texts):
    with torch.no_grad(): return clip(**processor(text=texts, images=images, return_tensors="pt", padding=True)).logits_per_image.argmax(1).tolist()

numbers = ["one blue square", "two blue squares", "three blue squares", "four blue squares", "five blue squares"]
right = 0
for n in range(1, 6):
    picks = choose([squares(n) for _ in range(20)], numbers); right += picks.count(n - 1)
    print(f"{n} drawn: " + ", ".join(f"'{numbers[k].split()[0]}' {picks.count(k)}" for k in range(5) if k in picks))
print(f"count right in {right} of 100; always guessing one number would get 20")

colours = ["red", "green", "blue", "yellow", "black"]
hits = sum(choose([squares(3, c) for _ in range(20)], [f"three {k} squares" for k in colours]).count(i) for i, c in enumerate(colours))
print(f"colour right in {hits} of 100")
