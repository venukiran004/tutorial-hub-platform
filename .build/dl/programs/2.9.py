# %% hidden | hidden
import torch, torch.nn.functional as F
# %% use | hidden
Hooks, and the one that silently breaks
# %% 1 | The four steps, with their shapes (executed)
import torch, torch.nn.functional as F
from torchvision import models
model = models.resnet18(weights="IMAGENET1K_V1").eval()
def activations_and_gradients(image, cls):
    store = {}
    h = model.layer4.register_forward_hook(lambda m, i, o: store.update(A=o))
    logits = model(image); h.remove()
    dA, = torch.autograd.grad(logits[0, cls], store["A"])
    return logits, store["A"].detach(), dA
torch.manual_seed(0)
logits, A, dA = activations_and_gradients(torch.randn(1, 3, 224, 224), 0)
alpha = dA.mean(dim=(2, 3), keepdim=True)
cam = F.interpolate(F.relu((alpha * A).sum(1, keepdim=True)), size=(224, 224), mode="bilinear", align_corners=False)
print("1. forward pass: logits", tuple(logits.shape))
print("2. activations A", tuple(A.shape), "  gradients dy/dA", tuple(dA.shape))
print("3. alpha = mean of the gradients over space", tuple(alpha.shape))
print("4. cam = ReLU(sum of alpha * A), upsampled", tuple(cam.shape[2:]))

# %% 2 | A real photograph through ResNet-18 (executed; dog.jpg is the PyTorch Hub example image)
from torchvision.io import decode_image
weights = models.ResNet18_Weights.IMAGENET1K_V1
image = weights.transforms()(decode_image("dog.jpg"))[None]
p = model(image).softmax(1)[0]
for v, i in zip(*p.topk(5)):
    print(f"{v:7.2%}  class {i.item():3d}  {weights.meta['categories'][i]}")

# %% 3 | Grad-CAM for the predicted class (executed)
def raw_cam(cls):
    _, A, dA = activations_and_gradients(image, cls)
    return (dA.mean(dim=(2, 3), keepdim=True) * A).sum(1, keepdim=True)      # before the ReLU
def describe(cls):
    raw = raw_cam(cls)
    cam = F.interpolate(F.relu(raw), size=(224, 224), mode="bilinear", align_corners=False)[0, 0]
    print(f"{weights.meta['categories'][cls]}: p = {p[cls]:.1e}   raw map min {raw.min():.3f}, max {raw.max():.3f}, {(raw < 0).float().mean():.0%} negative")
    return cam
cam = describe(p.argmax().item())
row, col = torch.meshgrid(torch.arange(224.0), torch.arange(224.0), indexing="ij")
print(f"pixels above half the maximum: {(cam > cam.max() / 2).float().mean():.1%}")
print(f"centre of mass: row {(cam * row).sum() / cam.sum():.0f}, column {(cam * col).sum() / cam.sum():.0f} of 224")

# %% 4 | Ask about a class the network rejects (executed)
cam = describe(133)
print(f"maximum left after the ReLU: {cam.max():.3f}")

# %% 5 | How different are the maps of similar classes? (executed)
top = p.topk(3).indices.tolist()
names = [weights.meta["categories"][i] for i in top]
maps = [raw_cam(i).flatten() for i in top]
for a, b in ((0, 1), (0, 2), (1, 2)):
    print(f"{names[a]:20s} vs {names[b]:20s} correlation {torch.corrcoef(torch.stack([maps[a], maps[b]]))[0, 1]:+.3f}")

# %% 6 | The resolution of the map (executed)
h = A.shape[-1]
print(f"layer4 is {h}x{h}; each value covers a {224 // h}x{224 // h} block of the 224x224 input")
