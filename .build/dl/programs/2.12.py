# %% 1 | Half precision and dynamic int8, measured on disk (executed)
import copy, io, time, warnings, torch, torch.nn as nn
from torchvision import models
warnings.filterwarnings("ignore")
def mb(m):
    buf = io.BytesIO(); torch.save(m.state_dict(), buf); return len(buf.getvalue()) / 1e6
quant = lambda m: torch.ao.quantization.quantize_dynamic(copy.deepcopy(m), {nn.Linear}, dtype=torch.qint8)
net = models.resnet18(weights=None).eval()
total, fc = sum(p.numel() for p in net.parameters()), sum(p.numel() for p in net.fc.parameters())
print(f"resnet18 fp32 {mb(net):.2f} MB   fp16 {mb(copy.deepcopy(net).half()):.2f} MB   int8 on nn.Linear only {mb(quant(net)):.2f} MB")
print(f"its one Linear layer holds {fc:,} of {total:,} parameters ({fc / total:.1%})")
torch.manual_seed(0)
mlp = nn.Sequential(nn.Linear(784, 2048), nn.ReLU(), nn.Linear(2048, 2048), nn.ReLU(), nn.Linear(2048, 1024), nn.ReLU(), nn.Linear(1024, 10)).eval()
q, x = quant(mlp), torch.randn(64, 784)
print(f"all-Linear MLP fp32 {mb(mlp):.2f} MB   int8 {mb(q):.2f} MB   {mb(mlp) / mb(q):.2f}x smaller")
with torch.no_grad():
    print(f"largest change in any output: {(mlp(x) - q(x)).abs().max():.4f}")

# %% 2 | Latency against throughput (executed on one CPU; your milliseconds will differ)
with torch.no_grad():
    for b in (1, 8, 32):
        x = torch.randn(b, 3, 224, 224); net(x)                  # warm up
        t = time.perf_counter()
        for _ in range(5): net(x)
        ms = (time.perf_counter() - t) / 5 * 1000
        print(f"batch {b:2d}: {ms:7.1f} ms to answer   {ms / b:5.1f} ms per image   {1000 * b / ms:5.1f} images/s")
