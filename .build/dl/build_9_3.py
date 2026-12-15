"""Lesson 9.3 — Training at Scale."""
from mk import (CALLOUT, Cells, DIAGRAM, DISCLOSE, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, UL, emit, lesson)

C = Cells()
ACC = C.code("Four small batches equal one large batch (executed)", '''
import copy, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(0)
x, y = torch.randn(64, 20), torch.randint(0, 3, (64,))
def grads(m, parts, divide=True):
    m.zero_grad()
    for xb, yb in zip(x.chunk(parts), y.chunk(parts)):
        loss = F.cross_entropy(m(xb), yb)
        (loss / parts if divide else loss).backward()            # .grad adds up until zero_grad
    return torch.cat([p.grad.flatten() for p in m.parameters()]).clone()
plain = nn.Sequential(nn.Linear(20, 32), nn.ReLU(), nn.Linear(32, 3))
big = grads(plain, 1)
print(f"largest difference, 4 x 16 against 1 x 64: {(grads(plain, 4) - big).abs().max():.1e}")
print(f"without dividing by 4, the gradient is {grads(plain, 4, False).norm() / big.norm():.2f} times too large")
bn = nn.Sequential(nn.Linear(20, 32), nn.BatchNorm1d(32), nn.ReLU(), nn.Linear(32, 3)); b1 = grads(bn, 1)
print(f"with batch norm the two differ by {(grads(bn, 4) - b1).norm() / b1.norm():.0%} of the gradient")
''')
CKPT = C.code("Checkpointing: what is kept for the backward pass (executed)", '''
from torch.utils.checkpoint import checkpoint
class Deep(nn.Module):
    def __init__(self, depth=24, d=256, save_memory=False):
        super().__init__(); self.save_memory, self.calls = save_memory, 0
        self.blocks = nn.ModuleList(nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d)) for _ in range(depth))
    def step(self, block, x): self.calls += 1; return x + block(x)
    def forward(self, x):
        for b in self.blocks: x = checkpoint(self.step, b, x, use_reentrant=False) if self.save_memory else self.step(b, x)
        return x
def measure(m, x):
    own, seen = {id(p) for p in m.parameters()}, {}
    def pack(t):
        if id(t) not in own and t._base is None: seen[t.data_ptr()] = t.numel() * t.element_size()
        return t
    with torch.autograd.graph.saved_tensors_hooks(pack, lambda t: t): out = m(x)
    kept = sum(seen.values()) / 1e6
    out.pow(2).mean().backward(); return kept, m.calls, m.blocks[0][0].weight.grad.clone()
torch.manual_seed(0); a = Deep(); b = copy.deepcopy(a); b.save_memory = True
xs = torch.randn(512, 256)
(ka, ca, ga), (kb, cb, gb) = measure(a, xs), measure(b, xs)
print(f"normal        keeps {ka:6.1f} MB of activations, runs {ca} blocks forward")
print(f"checkpointed  keeps {kb:6.1f} MB of activations, runs {cb} blocks forward")
print("same gradients:", torch.allclose(ga, gb, atol=1e-7))
''')
AMP = C.code("Three number formats (executed)", '''
for t in (torch.float32, torch.float16, torch.bfloat16):
    i = torch.finfo(t); print(f"{str(t)[6:]:9s} {i.bits} bits   largest {i.max:.1e}   smallest normal {i.smallest_normal:.1e}   1 + eps: {1 + i.eps:.9g}")
g = torch.tensor(2e-8)
print(f"a gradient of 2e-8: float16 stores {g.half().item()}, bfloat16 stores {g.bfloat16().item():.1e}")
print(f"scaled by 65,536 first, float16 stores {(g * 65536).half().item():.2e} -> divided again {(g * 65536).half().float().item() / 65536:.1e}")
m = nn.Sequential(nn.Linear(8, 8), nn.LayerNorm(8), nn.Linear(8, 2))
with torch.autocast("cpu", dtype=torch.bfloat16):
    out = m(torch.randn(4, 8)); loss = F.cross_entropy(out, torch.tensor([0, 1, 0, 1]))
loss.backward()
print(f"under autocast: output {str(out.dtype)[6:]}, loss {str(loss.dtype)[6:]}, weights and gradients {str(m[0].weight.grad.dtype)[6:]}")
''')
LOOP = C.code("All of it in one training step (executed)", '''
def train_step(model, batches, opt, *, device="cpu", dtype=torch.bfloat16, scaler=None, clip=1.0):
    """One optimiser step over a list of micro-batches."""
    scaler = scaler or torch.amp.GradScaler(device, enabled=dtype == torch.float16)
    opt.zero_grad(set_to_none=True); total = 0.0
    for xb, yb in batches:
        with torch.autocast(device, dtype=dtype): loss = F.cross_entropy(model(xb.to(device)), yb.to(device)) / len(batches)
        scaler.scale(loss).backward(); total += loss.item()
    scaler.unscale_(opt)                                         # clip the real gradients, not the scaled ones
    norm = nn.utils.clip_grad_norm_(model.parameters(), clip)
    scaler.step(opt); scaler.update()                            # skips the step if a gradient is inf or nan
    return total, norm.item()
torch.manual_seed(0); m = copy.deepcopy(plain); opt = torch.optim.AdamW(m.parameters(), lr=1e-2)
for s in range(0, 61):
    loss, norm = train_step(m, list(zip(x.chunk(4), y.chunk(4))), opt)
    if s % 20 == 0: print(f"step {s:2d}: loss {loss:.3f}, gradient norm {norm:.3f}")
''')
DDP = C.code("Two processes, one model (executed with two CPU processes)", r"""
from pathlib import Path
import os, subprocess, sys
Path("ddp_demo.py").write_text('''
import os, torch, torch.nn as nn, torch.nn.functional as F, torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel as DDP
from torch.utils.data import DataLoader, DistributedSampler, TensorDataset

dist.init_process_group("gloo")                                  # "nccl" on GPUs
rank, world = dist.get_rank(), dist.get_world_size()
torch.manual_seed(0)
data = TensorDataset(torch.randn(64, 20), torch.randint(0, 3, (64,)))
sampler = DistributedSampler(data, shuffle=True, seed=0)         # a different share for each process
loader = DataLoader(data, batch_size=16, sampler=sampler)
model = DDP(nn.Sequential(nn.Linear(20, 32), nn.ReLU(), nn.Linear(32, 3)))
opt = torch.optim.SGD(model.parameters(), lr=0.1)
for epoch in range(2):
    sampler.set_epoch(epoch)                                     # or every epoch has the same order
    for x, y in loader:
        loss = F.cross_entropy(model(x), y); opt.zero_grad(); loss.backward(); opt.step()
mine = torch.tensor([loss.item()]); both = [torch.zeros(1) for _ in range(world)]; dist.all_gather(both, mine)
w = model.module[0].weight.detach().flatten()[:1].clone(); ws = [torch.zeros(1) for _ in range(world)]; dist.all_gather(ws, w)
if rank == 0:
    print(f"{world} processes, {len(sampler)} examples each, {len(loader)} steps per epoch")
    print("last local losses:", [round(v.item(), 4) for v in both])
    print("first weight in each process:", [round(v.item(), 6) for v in ws])
dist.destroy_process_group()
''')
env = dict(os.environ, MASTER_ADDR="127.0.0.1", MASTER_PORT="29571", WORLD_SIZE="2", USE_LIBUV="0", OMP_NUM_THREADS="1")
ps = [subprocess.Popen([sys.executable, "ddp_demo.py"], env=dict(env, RANK=str(r), LOCAL_RANK=str(r)), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True) for r in range(2)]
print(ps[0].communicate(timeout=300)[0].strip()); ps[1].wait()      # on Linux: torchrun --nproc-per-node=2 ddp_demo.py
""")
SOL = C.solution("solution.py", '''
torch.manual_seed(1); m = nn.Sequential(nn.Linear(20, 32), nn.ReLU(), nn.Linear(32, 3))
def local(xb, yb):
    m.zero_grad(); F.cross_entropy(m(xb), yb).backward(); return [p.grad.clone() for p in m.parameters()]
whole = local(x, y)
workers = [local(x[r::4], y[r::4]) for r in range(4)]            # each "process" sees a quarter
mean = [torch.stack(g).mean(0) for g in zip(*workers)]           # what all-reduce computes
print(f"equal shares: largest difference {max((a - b).abs().max() for a, b in zip(whole, mean)):.1e}")
parts = [slice(0, 40), slice(40, 64)]; w2 = [local(x[p], y[p]) for p in parts]
naive = [torch.stack(g).mean(0) for g in zip(*w2)]; right = [(40 * a + 24 * b) / 64 for a, b in zip(*w2)]
for name, g in (("shares of 40 and 24, plain mean", naive), ("shares of 40 and 24, weighted", right)):
    print(f"{name}: largest difference {max((a - b).abs().max() for a, b in zip(whole, g)):.1e}")
''', ["The mean of the workers' gradients equals the gradient of the full batch only when all the shares have the same size.",
      "This is why `DistributedSampler` pads or drops examples to give every process the same number."])
C.run()
trace = GRID("One all-reduce, two workers", "Two workers hold the same weights and see different data. Three weights, gradients in the two middle steps.", [
    {"label": "same weights", "colLabels": ["w₁", "w₂", "w₃"], "rowLabels": ["worker 0", "worker 1"], "cells": [[0.5, -0.2, 0.1], [0.5, -0.2, 0.1]], "note": "**Both workers start with identical weights.** DDP copies them from worker 0 when it wraps the model."},
    {"label": "local gradients", "colLabels": ["g₁", "g₂", "g₃"], "rowLabels": ["worker 0", "worker 1"], "cells": [[0.4, 0.0, -0.2], [0.2, 0.6, 0.0]], "note": "**Each runs forward and backward on its own data.** The gradients differ because the data differs."},
    {"label": "all-reduce", "colLabels": ["g₁", "g₂", "g₃"], "rowLabels": ["worker 0", "worker 1"], "cells": [[0.3, 0.3, -0.1], [0.3, 0.3, -0.1]], "note": "**All-reduce: everybody gets the mean.** (0.4 + 0.2) / 2 = 0.3, and so on. DDP does this during `backward()`, layer by layer, while earlier layers are still being computed."},
    {"label": "same step", "colLabels": ["w₁", "w₂", "w₃"], "rowLabels": ["worker 0", "worker 1"], "cells": [[0.47, -0.23, 0.11], [0.47, -0.23, 0.11]], "note": "**Each takes the same optimiser step** (learning rate 0.1), so the weights are still identical. They are never sent over the network again."}], hint="Four steps")
blocks = [
    H2("01", "what", "Which limit did you hit?"),
    P("Everything in this lesson is a trade. Find out first what is limiting you, because each technique fixes a different problem."),
    TABLE(["You run out of", "Technique", "What you pay"], [
        ["Memory, and you want a larger batch", "Gradient accumulation", "Nothing extra per example, but fewer optimiser steps per epoch"],
        ["Memory, and one example barely fits", "Activation checkpointing", "A second forward pass"],
        ["Memory and time", "Mixed precision", "Care with small and large numbers"],
        ["Time, and the model fits on one GPU", "Data parallel (DDP)", "More GPUs and some communication"],
        ["Memory, and the model does not fit on one GPU", "Sharding (FSDP), tensor or pipeline parallel", "Complexity; use a library"]]),
    P("Training memory holds four things: the weights, their gradients, the optimiser state (two extra numbers per weight for Adam), and the **activations** saved for the backward pass. Only the last one grows with the batch size."),
    H2("02", "accumulate", "Gradient accumulation"),
    P("PyTorch adds each new gradient to `.grad` until you clear it. So you can run several small batches and step once:"),
    ACC,
    P("The loss is a mean, so each micro-batch must be divided by the number of micro-batches. Forget it and the gradient is 4 times too large here. Batch norm breaks the equality, since it computes its statistics on each micro-batch. Layer norm and group norm do not have this problem."),
    H2("03", "checkpoint", "Checkpointing: compute again instead of remembering"),
    CKPT,
    P("The checkpointed model keeps only the input of each block and recomputes the inside when the backward pass reaches it. Here that keeps 9 times less, for exactly twice the block evaluations. Since a backward pass costs roughly two forward passes, one extra forward adds about a third to the total, as a rule of thumb."),
    H2("04", "amp", "Mixed precision"),
    P("Sixteen-bit numbers take half the memory, and GPUs multiply them much faster. The two 16-bit formats split their bits differently:"),
    AMP,
    P("**float16** has a small range: tiny gradients become zero. A `GradScaler` multiplies the loss by a large number first and divides the gradients afterwards. **bfloat16** has the range of float32 with fewer digits, so it needs no scaler. Use bfloat16 where the hardware supports it. In both cases the weights stay in float32, because a small update added to a 16-bit weight can round away."),
    H2("05", "step", "The complete training step"),
    LOOP,
    CALLOUT("trap", "Clip after unscaling, and step the schedule per update", "With a `GradScaler`, the gradients are scaled until `unscale_` is called. Clip before that and you clip to the wrong size, silently. With accumulation, the learning-rate schedule must advance once per optimiser step, not once per micro-batch, or it finishes four times too early."),
    H2("06", "ddp", "Data parallel: the same model on several devices"),
    trace, DDP,
    P("The local losses differ because the data differs, and the weights are identical. With real GPUs use the `nccl` backend, put each process on its own device, and start them with `torchrun`."),
    DIAGRAM("matrix", "What to do once or everywhere in DDP", "Most DDP bugs are something running on the wrong set of processes.", cols=["Where", "If you forget"],
            rows=["Different data shard", "sampler.set_epoch(epoch)", "Save checkpoints, log", "Evaluate", "Batch norm"],
            cells=[["every process", "all GPUs compute the same thing"], ["every process", "the same order in every epoch"], ["rank 0 only", "several processes write one file"], ["every process, then combine counts", "a score from one shard only"], ["SyncBatchNorm if batches are small", "noisy statistics per GPU"]]),
    CALLOUT("note", "When the model itself does not fit", "**FSDP** shards the weights, gradients and optimiser state over the GPUs and gathers each layer just when it is needed. **Tensor parallelism** splits single matrices, and **pipeline parallelism** puts different layers on different GPUs. This page did not run these: they need several GPUs to be worth testing."),
    EX("Be the all-reduce", "advanced", 30, ["Simulate data-parallel training in one process. Split a batch of 64 into four shares of 16, compute each share's gradient, and average them. Compare with the full-batch gradient. Then use shares of 40 and 24. What goes wrong, and how do you correct it?"],
       ["Equal shares reproduce the full-batch gradient", "Unequal shares with a plain mean do not", "Weighting by share size repairs it"], "Each local loss is already a mean over its own share.", SOL),
    CALLOUT("scenario", "Eight GPUs, worse accuracy", "A team moves from one GPU to eight, keeps 64 images per GPU, and changes nothing else. Epochs are much faster and the final accuracy is clearly lower. The effective batch is now 512, so the model takes eight times fewer steps per epoch at the same learning rate. Raising the rate, with a warm-up, is the usual first correction; then compare the runs at an equal number of examples and tune the rate again."),
]
L = lesson("9.3",
    lede="**The model runs, but it is too big or too slow.** Four techniques solve most such cases: accumulate gradients, recompute activations, use 16-bit numbers, and share the work between devices. All four are shown here on a CPU, so you can see exactly what each does.",
    objectives=["Name what uses memory during training", "Simulate a large batch by gradient accumulation", "Trade time for memory with checkpointing", "Use autocast and a gradient scaler correctly", "Explain and run distributed data parallel"],
    prerequisites=["1.12", "7.3"], blocks=blocks,
    takeaways=["Only activation memory grows with the batch size.", "Divide the loss by the number of micro-batches when you accumulate.", "Batch norm still sees the small batch during accumulation.", "Checkpointing recomputes activations: 9 times less kept here, for twice the forward work.", "float16 needs loss scaling; bfloat16 does not.", "Unscale before clipping.", "DDP averages gradients, so identical weights stay identical.", "When you add GPUs, the effective batch grows and the learning rate needs another look."],
    quiz=[Q("You accumulate over 8 micro-batches and forget to divide the loss. What happens?", ["Only the last micro-batch counts", "The gradient is about 8 times too large", "The result is the same because Adam is used", "PyTorch raises a shape error at the step"], 1, "The gradients are added, and each comes from a mean loss. Adam hides most of it by normalising, but clipping and SGD are strongly affected."),
          Q("What does activation checkpointing save?", ["A copy of the weights on disk", "Memory, by recomputing activations", "Time, by skipping the backward pass", "Communication between several GPUs"], 1, "It keeps only each block's input and runs the block again in the backward pass. Despite the name, it has nothing to do with saving model files."),
          Q("Why does float16 training need a GradScaler?", ["Small gradients would round to zero", "The weights are stored as integers", "The optimiser accepts only large numbers", "Autocast does not work on linear layers"], 0, "The smallest values float16 can hold are far larger than many real gradients. Scaling the loss moves them into range, and dividing afterwards restores the true size."),
          Q("In DDP, what is sent between the processes at every step?", ["All training examples in the batch", "The gradients, to be averaged", "The complete weights of the model", "The activations of every layer"], 1, "Weights start equal and receive the same averaged gradient, so they stay equal without being sent again. Batch-norm buffers are the exception: they are copied from rank 0.")],
    interview=[IQ("Junior", "Your batch does not fit in GPU memory. What do you do?", "Cheap options first, with their side effects.", "First mixed precision, which cuts activation memory by nearly half. Then a smaller micro-batch with gradient accumulation, dividing the loss by the number of micro-batches. If even a small batch fails, activation checkpointing. I also check for a simple bug: storing `loss` instead of `loss.item()` in a list keeps every graph alive.", "**Likely follow-up:** *Is accumulation identical to a large batch?* Yes for layers that treat examples separately. Not for batch norm."),
               IQ("Mid", "Explain what DDP does during one step.", "Replicas, shards, all-reduce in backward, same update.", "Each process has a full copy of the model and its own share of the data. Forward runs locally. During backward, as gradients become ready they are grouped in buckets and averaged over all processes with all-reduce. Every process then makes the same optimiser step, so the copies stay equal. The sampler must give distinct shards, and I call `set_epoch` so the shuffle changes.", "**Likely follow-up:** *Why not `DataParallel`?* It runs in one process, copies the model every step and collects outputs on one GPU, so it is slower. PyTorch recommends DDP instead."),
               IQ("Senior", "Training on 8 GPUs is only 4 times faster than on one. How do you investigate?", "Measures where time goes before changing anything.", "I profile one step and split it into data loading, forward and backward, and waiting for communication. GPUs idle at the start of a step mean the input pipeline is too slow: more workers, cheaper decoding, caching. A large all-reduce share means small batches per GPU or a slow network: raise the local batch, use mixed precision, or accumulate with `no_sync`. One slow worker holds up all the others, so I compare times by rank. Then I measure time to a target accuracy and not only images per second, since a larger effective batch may need more epochs.", "**Likely follow-up:** *What does `no_sync` do?* It skips the all-reduce on intermediate micro-batches, so gradients are exchanged once per update.")])
emit(L, "courses/dl/lessons/09_engineering/9.3.js", "Training at Scale")
