# %% 1 | IoU by hand, checked against torchvision (executed)
import time, torch
from torchvision.ops import box_iou, nms
def iou(a, b):
    w = max(0, min(a[2], b[2]) - max(a[0], b[0]))                # overlap width: never negative
    h = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = w * h
    union = (a[2]-a[0])*(a[3]-a[1]) + (b[2]-b[0])*(b[3]-b[1]) - inter
    return inter, union, inter / union
A = (0, 0, 10, 10)
for name, B in [("identical", (0, 0, 10, 10)), ("half overlap", (5, 0, 15, 10)), ("corner quarter", (5, 5, 15, 15)),
                ("touching, no area", (10, 0, 20, 10)), ("disjoint", (20, 20, 30, 30))]:
    i, u, v = iou(A, B)
    tv = box_iou(torch.tensor([A]).float(), torch.tensor([B]).float()).item()
    print(f"{name:18s} intersection={i:4d} union={u:4d}  IoU={v:.4f}  torchvision={tv:.4f}")

# %% 2 | Two-stage against one-stage, timed on one CPU (executed; untrained weights, so speed only)
from torchvision.models import detection as D
img = [torch.rand(3, 320, 320)]
for name, build in [("Faster R-CNN, ResNet-50 (two-stage)", lambda: D.fasterrcnn_resnet50_fpn(weights=None, weights_backbone=None, min_size=320, max_size=320)),
                    ("SSDLite, MobileNetV3 (one-stage)", lambda: D.ssdlite320_mobilenet_v3_large(weights=None, weights_backbone=None))]:
    m = build().eval()
    with torch.no_grad():
        m(img)                                                   # warm up
        t = time.perf_counter()
        for _ in range(5): m(img)
    ms = (time.perf_counter() - t) / 5 * 1000
    print(f"{name:37s} {sum(p.numel() for p in m.parameters()) / 1e6:5.1f} M parameters  {ms:6.0f} ms per image")

# %% 3 | Non-maximum suppression at four thresholds (executed)
boxes = torch.tensor([[10., 10, 60, 60], [12, 11, 61, 62], [9, 12, 58, 61], [100, 100, 150, 160], [102, 98, 151, 158]])
conf = torch.tensor([0.95, 0.90, 0.75, 0.88, 0.80])
print(f"IoU of box 0 with box 1: {box_iou(boxes[:1], boxes[1:2]).item():.4f}   with box 3: {box_iou(boxes[:1], boxes[3:4]).item():.4f}")
for t in (0.3, 0.5, 0.7, 0.95):
    keep = nms(boxes, conf, t).tolist()
    print(f"NMS at IoU {t:.2f} keeps {len(keep)} boxes: {keep}")

# %% 4 | One prediction, two benchmarks (executed)
v = box_iou(torch.tensor([[0., 0, 100, 100]]), torch.tensor([[3., 4, 98, 98]])).item()
thresholds = [round(0.5 + 0.05 * i, 2) for i in range(10)]
hits = [int(v >= t) for t in thresholds]
print(f"IoU with the ground truth: {v:.4f}")
print("thresholds:", thresholds)
print("hit?      :", hits)
print(f"score at 0.5 alone: {hits[0]:.2f}   averaged over 0.5 to 0.95: {sum(hits) / 10:.2f}")

# %% 5 | Average precision, one prediction at a time (executed)
tp, n_truth = [1, 0, 1, 1, 0], 3                                 # predictions sorted by confidence
rec, prec, hit = [], [], 0
print("rank  correct  recall  precision")
for rank, t in enumerate(tp, 1):
    hit += t; rec.append(hit / n_truth); prec.append(hit / rank)
    print(f"{rank:3d}   {t:5d}    {rec[-1]:.3f}   {prec[-1]:.3f}")
ap, last = 0.0, 0.0
for i, r in enumerate(rec):
    ap += (r - last) * max(prec[i:]); last = r                   # interpolated: best precision at this recall or beyond
print(f"AP (interpolated) = {ap:.4f}")
