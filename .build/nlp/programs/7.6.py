# %% 1 | table
[["You have", "You can find", "Because"],
 ["a text query", "matching images", "both encoders write into the same space"],
 ["an image", "matching descriptions", "the comparison works in both directions"],
 ["a sound", "matching video clips", "an audio encoder was trained to land in that space too"]]

# %% 2 | Text queries against drawn images (executed)
import torch
from PIL import Image, ImageDraw
from transformers import CLIPModel, CLIPProcessor
name = "openai/clip-vit-base-patch32"
clip = CLIPModel.from_pretrained(name).eval(); processor = CLIPProcessor.from_pretrained(name)

def draw(what):
    im = Image.new("RGB", (224, 224), "white"); d = ImageDraw.Draw(im)
    if what == "circle": d.ellipse((50, 50, 174, 174), fill="red")
    if what == "square": d.rectangle((50, 50, 174, 174), fill="blue")
    if what == "triangle": d.polygon([(112, 40), (40, 180), (184, 180)], fill="green")
    return im

def embed(texts, images):
    with torch.no_grad(): out = clip(**processor(text=texts, images=images, return_tensors="pt", padding=True))
    return out.text_embeds, out.image_embeds       # both already have length 1

queries = ["a photo of a red circle", "a photo of a blue square", "a photo of a green triangle"]
T, I = embed(queries, [draw(w) for w in ("circle", "square", "triangle")])
S = T @ I.T
print(f"{'query':30} circle  square  triangle")
for q, row in zip(queries, S.tolist()): print(f"{q:30} " + "  ".join(f"{v:.4f}" for v in row))
print("retrieved correctly:", int((S.argmax(1) == torch.arange(3)).sum()), "of 3")

# %% 3 | Text against text, which CLIP never trained on (executed)
pairs = [("a photo of a red circle", "a photo of a crimson round shape"), ("a photo of a red circle", "a photo of a blue square"),
         ("a photo of a dog", "a photo of a puppy"), ("a photo of a dog", "a photo of an engine")]
for a, b in pairs:
    T, _ = embed([a, b], [draw("circle")])
    print(f"{(T[0] @ T[1]).item():.4f}  {a} / {b}")

# %% 4 | table
[["Pair", "Where it occurs naturally"],
 ["image and text", "captions on the web"],
 ["image and audio", "video with sound"],
 ["image and depth", "depth cameras"],
 ["image and thermal", "thermal cameras next to normal ones"],
 ["image and motion sensor", "video from a headset or a phone"]]

# %% 5 | table
[["Route", "Steps"],
 ["Text extraction", "PDF, find the layout, extract the text, embed the text, retrieve"],
 ["ColPali", "PDF, render each page as an image, embed the image patches with a vision model, retrieve"]]
