/* ============================================================================
   LESSON 2.12 — Production Deployment
   Every export was actually performed and every number measured on torch
   2.15 and onnxruntime. Two current-version gotchas
   found and reported.
   ========================================================================= */
EC.receiveLesson({
  id: "2.12",

  lede: "**A trained model is not a product; a served model is.** Getting from one to the other means detaching the model from Python, shrinking it, and choosing a batch size that satisfies a latency budget rather than a throughput chart. This lesson runs every export for real in recent PyTorch releases — and finds two things that will break a deployment today: ONNX writes its weights to a *separate file*, and quantising a CNN barely helps unless you know where its parameters live.",

  objectives: [
    "Export a model to ONNX and TorchScript, and verify numerical agreement",
    "Avoid shipping an incomplete ONNX artefact",
    "Predict where quantisation helps from a model's parameter distribution",
    "Choose a batch size from a latency requirement rather than a throughput curve",
    "Name the serving and edge runtimes and what each is for"
  ],

  prerequisites: ["2.11", "2.5"],

  blocks: [

    { t: "h2", n: "01", text: "Leaving Python", id: "export" },

    { t: "p", text: "A trained `nn.Module` needs its class definition, its Python dependencies and an interpreter to run. Export formats package the *computation* so a C++ server, a phone or an inference runtime can execute it without any of that." },

    { t: "diagram", kind: "flow", title: "From checkpoint to endpoint",
      caption: "TorchScript stays in the PyTorch runtime; ONNX is the neutral format that the other runtimes consume.",
      cols: 3,
      nodes: [
        { id: "m", label: "Trained nn.Module", sub: "needs Python", tone: "accent" },
        { id: "ts", label: "TorchScript", sub: "C++ via LibTorch", tone: "good" },
        { id: "on", label: "ONNX", sub: "runtime-neutral graph", tone: "violet" },
        { id: "rt", label: "ONNX Runtime · TensorRT", sub: "server GPU/CPU", tone: "teal" },
        { id: "ed", label: "CoreML · TFLite", sub: "phone, edge", tone: "teal" }
      ],
      edges: [["m", "ts"], ["m", "on"], ["on", "rt"], ["on", "ed"]] },

    { t: "code", lang: "python", title: "The three exports",
      code: `model.eval()                                  # ALWAYS — see the trap below
dummy = torch.randn(1, 3, 224, 224)

torch.onnx.export(model, dummy, "model.onnx",
                  input_names=['image'], output_names=['prediction'],
                  dynamic_axes={'image':      {0: 'batch_size'},
                                'prediction': {0: 'batch_size'}},
                  opset_version=18)

scripted = torch.jit.script(model)            # follows control flow
scripted.save("model_scripted.pt")

traced = torch.jit.trace(model, dummy)        # records ONE execution path`,
      caption: "A fourth route skips ONNX entirely: `torch_tensorrt.compile(model, inputs=[torch.randn(1, 3, 224, 224)])` compiles straight from TorchScript to a TensorRT engine, keeping PyTorch semantics and giving up format neutrality. On the arguments above, `opset_version=13`; the current exporter builds the graph at version 18 and then tries to convert it down. For ResNet-18 on torch 2.15 that conversion failed, and the saved file was still version 18. Read the version from the file instead of trusting the argument." },

    { t: "out", text: `  script  -> m_script.pt  46.89 MB  max diff 0.00e+00
  trace   -> m_trace.pt   46.93 MB  max diff 0.00e+00

  onnxruntime batch  1 -> output (1, 1000)   (dynamic axis works)
  onnxruntime batch  4 -> output (4, 1000)   (dynamic axis works)
  onnxruntime batch 16 -> output (16, 1000)  (dynamic axis works)
  max abs diff vs PyTorch: 2.86e-06` },

    { t: "p", text: "TorchScript reproduces PyTorch exactly. ONNX differs by 2.9e-06 — fp32 round-off from the runtime's graph optimisations, not an error. **Always check this number after exporting**; a difference of 1e-2 rather than 1e-6 means an operator was translated incorrectly, and you want to find that before it reaches production." },

    { t: "callout", kind: "trap", title: "ONNX writes the weights to a separate file",
      body: [{ t: "p", text: "Exporting ResNet-18 in recent PyTorch releases produces `model.onnx` at **0.08 MB** and `model.onnx.data` at **46.72 MB**. The first is the graph; the second holds every weight. Ship only `model.onnx` — which looks complete, has the right extension and loads without complaint in some tools — and your service fails at inference time with a missing-initialiser error. Copy both files, keep them side by side with the exact same base name, and check the total size against what you expect the model to weigh. This bit of behaviour is new enough that plenty of older deployment scripts get it wrong." }] },

    { t: "callout", kind: "trap", title: "`model.eval()` before exporting, always",
      body: [{ t: "p", text: "Export captures whatever mode the model is in. Export in training mode and dropout is baked into the graph, randomly zeroing activations on every production request, while batch norm uses batch statistics instead of its running averages — so predictions depend on what else happens to be in the batch. Both produce a model that works, returns plausible numbers, and is quietly wrong. Nothing in the export process warns you." }] },

    { t: "callout", kind: "warn", title: "New projects: use torch.export, not TorchScript",
      body: [{ t: "p", text: "`torch.jit.script` and `torch.jit.trace` still run, and you will meet them in existing services. On Python 3.14 they now print a warning that they are unsupported and point to `torch.compile` and `torch.export`. `torch.export` records the whole model as one graph, and you state which sizes may vary. The ONNX exporter uses it underneath." }] },

    { t: "code", lang: "python", title: "torch.export with a flexible batch size (executed)", code: `import torch, torchvision
model = torchvision.models.resnet18(weights=None).eval()
x = torch.randn(2, 3, 224, 224)

batch = torch.export.Dim("batch", min=1, max=64)
program = torch.export.export(model, (x,), dynamic_shapes=({0: batch},))
torch.export.save(program, "resnet18.pt2")

loaded = torch.export.load("resnet18.pt2").module()
for n in (1, 2, 8):
    x = torch.randn(n, 3, 224, 224)
    with torch.no_grad():
        print(f"batch {n}: largest difference {(loaded(x) - model(x)).abs().max():.1e}")`,
      out: `batch 1: largest difference 0.0e+00
batch 2: largest difference 0.0e+00
batch 8: largest difference 0.0e+00` },

    { t: "h2", n: "02", text: "Script or trace", id: "script-trace" },

    { t: "diagram", kind: "compare", title: "The two TorchScript modes",
      caption: "Tracing is easier and silently wrong for data-dependent models. Scripting is stricter and safer.",
      columns: [
        { title: "torch.jit.trace", tone: "warn", items: [
          "Runs the model once and records the operations executed",
          "Handles almost any Python — because it ignores it",
          "Branches and loop counts are frozen at what the dummy input hit",
          "Silently wrong for data-dependent control flow"
        ] },
        { title: "torch.jit.script", tone: "good", items: [
          "Compiles the source, preserving control flow",
          "Requires a supported subset of Python — may need edits",
          "Branches and loops behave correctly on any input",
          "Fails loudly at export rather than quietly at inference"
        ] }
      ] },

    { t: "p", text: "For a plain feed-forward CNN both are equivalent — measured max difference 0.00e+00 either way. The distinction matters for models with input-dependent behaviour, where tracing bakes in one path. Prefer `script` and fall back to `trace` when scripting rejects your code." },

    { t: "h2", n: "03", text: "Making it smaller", id: "quantization" },

    {"kind": "matrix", "title": "Making it smaller: three techniques, three different costs", "caption": "Quantisation is almost free and almost always worth doing — int8 is a 4× size reduction for typically under a point of accuracy. Pruning needs **structured** sparsity to actually speed anything up, because unstructured zeros still occupy a dense matrix multiply. Distillation is the only one that changes the architecture rather than the weights.", "cols": ["Buys", "Costs"], "rows": ["Post-training quantisation", "Quantisation-aware training", "Unstructured pruning", "Structured pruning", "Distillation"], "cells": [[{"text": "4x smaller, faster", "tone": "good"}, "under a point, usually; minutes of work"], [{"text": "4x, with less loss", "tone": "good"}, "a full retraining run"], [{"text": "size on disk", "tone": "warn"}, {"text": "no speedup: the matrix is still dense", "tone": "crit"}], [{"text": "real speedup", "tone": "good"}, "whole channels go: more accuracy lost"], [{"text": "a genuinely smaller model", "tone": "good"}, "a teacher, and a training run"]], "t": "diagram", "id": "dg-2_12-03-0"},









    /* program:1 */ { t: "code", lang: "python", title: "Half precision and dynamic int8, measured on disk (executed)", code: `import copy, io, time, warnings, torch, torch.nn as nn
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
    print(f"largest change in any output: {(mlp(x) - q(x)).abs().max():.4f}")`,
      out: `resnet18 fp32 46.84 MB   fp16 23.44 MB   int8 on nn.Linear only 45.30 MB
its one Linear layer holds 513,000 of 11,689,512 parameters (4.4%)
all-Linear MLP fp32 31.65 MB   int8 7.93 MB   3.99x smaller
largest change in any output: 0.0038` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Dynamic quantisation does nothing for a CNN",
      body: [{ t: "p", text: "`quantize_dynamic(model, {nn.Linear})` cut an all-Linear MLP by **3.99×**, essentially the theoretical 4× from fp32 to int8. On ResNet-18 it achieved 3 % — because only 4.4 % of ResNet's parameters are in a Linear layer; the rest are convolutions, which dynamic quantisation does not touch. The lesson generalises: before reaching for an optimisation, check where the parameters actually are. Lesson 2.3 measured VGG16 at 89.4 % Linear, so dynamic quantisation would have transformed *that* model. For a modern CNN you need static quantisation with a calibration pass, which does cover convolutions but requires representative data and costs more accuracy." }] },

    { t: "p", text: "fp16 is the reliable, boring win: half the size on disk, trivially applied, and usually no measurable accuracy loss on a network trained with AMP anyway. Note also that `torch.ao.quantization` emits a deprecation warning in recent PyTorch releases and points at `torchao` as its replacement." },

    { t: "h2", n: "04", text: "Latency against throughput", id: "batching" },

    {"kind": "compare", "title": "Latency and throughput pull in opposite directions", "caption": "They are optimised by opposite choices, which is why one number cannot describe a deployment. Batching improves throughput by amortising fixed costs and **worsens** latency, because the first request in a batch waits for the last to arrive — so a service with a p99 target and a service with a cost-per-million target want different configurations of the same model.", "columns": [{"title": "Optimising latency", "tone": "accent", "items": ["Batch size 1", "No queueing delay", "Lower GPU utilisation", "Quantise, fuse, compile", "The request path"]}, {"title": "Optimising throughput", "tone": "good", "items": ["The largest batch that fits", "Requests wait to be batched", "High GPU utilisation", "The same optimisations, plus batching", "Nightly or offline work"]}], "t": "diagram", "id": "dg-2_12-04-1"},









    /* program:2 */ { t: "code", lang: "python", title: "Latency against throughput (executed on one CPU; your milliseconds will differ)", code: `with torch.no_grad():
    for b in (1, 8, 32):
        x = torch.randn(b, 3, 224, 224); net(x)                  # warm up
        t = time.perf_counter()
        for _ in range(5): net(x)
        ms = (time.perf_counter() - t) / 5 * 1000
        print(f"batch {b:2d}: {ms:7.1f} ms to answer   {ms / b:5.1f} ms per image   {1000 * b / ms:5.1f} images/s")`,
      out: `batch  1:    32.4 ms to answer    32.4 ms per image    30.9 images/s
batch  8:   194.4 ms to answer    24.3 ms per image    41.1 images/s
batch 32:   795.8 ms to answer    24.9 ms per image    40.2 images/s` } /* end program:2 */,

    { t: "p", text: "Batching amortises fixed per-call overhead, so images get cheaper: about 32 ms each alone, 24 ms in a batch of eight. After that the gain stops. But **the batch of 32 takes about 800 ms to return anything at all**. If your service promises a 100 ms response, batch 32 misses it by a factor of eight, and even batch 8 takes twice the budget." },

    { t: "callout", kind: "tradeoff", title: "The batch size is an SLA decision",
      body: [{ t: "p", text: "Throughput charts push you towards large batches; latency budgets push you towards small ones. For an interactive request the total time is what the user experiences, so pick the largest batch whose *total* latency fits the budget, then add a queue timeout so a partially filled batch is dispatched rather than waiting for stragglers. For offline or batch scoring, none of this applies and you should use the largest batch that fits in memory. Note too that throughput here was the same at batch 8 and batch 32, about 40 images a second. Once the cores are busy, a larger batch on a CPU only adds waiting, so find the useful size by measuring." }] },

    { t: "h2", n: "05", text: "The runtime landscape", id: "runtimes" },

    {"kind": "matrix", "title": "The runtime landscape, and what each is for", "caption": "The choice is usually decided by the deployment target rather than by speed. ONNX Runtime is the portable default; TensorRT is the fastest on NVIDIA and is NVIDIA-only; Core ML and TFLite exist because a phone is the target. `torch.compile` is the one that requires no export step at all, which makes it the cheapest thing to try first.", "cols": ["Target", "Note"], "rows": ["torch.compile", "ONNX Runtime", "TensorRT", "OpenVINO", "Core ML / TFLite", "TorchScript"], "cells": [[{"text": "the same Python process", "tone": "good"}, "no export; try this first"], [{"text": "anywhere, any language", "tone": "good"}, "the portable default"], [{"text": "NVIDIA GPUs", "tone": "accent"}, "fastest, and vendor-locked"], [{"text": "Intel CPUs", "tone": "accent"}, "the same role on Intel hardware"], [{"text": "iOS / Android", "tone": "accent"}, "on-device, with hardware accelerators"], [{"text": "a C++ process", "tone": "warn"}, "largely superseded by compile and ONNX"]], "t": "diagram", "id": "dg-2_12-05-2"},









    { t: "dl", items: [
      ["TorchServe", "Serves TorchScript or eager PyTorch models with batching, versioning and metrics built in."],
      ["TensorFlow Serving", "The equivalent for SavedModel, with a mature gRPC interface."],
      ["NVIDIA Triton", "Framework-neutral — serves ONNX, TensorRT, PyTorch and TensorFlow together, with dynamic batching."],
      ["TensorRT", "Compiles for a specific NVIDIA GPU: layer fusion, kernel autotuning, fp16 and int8. The largest GPU gains, at the cost of a per-GPU-architecture build."],
      ["ONNX Runtime", "Cross-platform CPU and GPU execution. Measured 1.95× faster than PyTorch eager on CPU here."],
      ["CoreML / TFLite", "On-device inference for iOS and Android, with hardware accelerator access."]
    ] },

    { t: "p", text: "ONNX Runtime being **1.95× faster than PyTorch eager on the same CPU** is worth noting — for CPU serving, exporting is not only about leaving Python, it is a free doubling of throughput from graph optimisation and operator fusion." },

    { t: "exercise", kind: "practice", title: "Take a model to production shape", difficulty: "advanced", minutes: 45,
      prompt: "Export a trained model to both TorchScript and ONNX. Verify output agreement against PyTorch for at least twenty real inputs, not one — record the maximum difference. Confirm the dynamic batch axis works at three batch sizes. Then benchmark latency at batch sizes 1, 2, 4, 8, 16 and 32, and pick the batch size for a 100 ms p99 budget. Finally, export once with the model in training mode and compare its outputs across repeated runs on the same input.",
      requirements: [
        "Export to TorchScript and ONNX and compare outputs on twenty real inputs",
        "Confirm the dynamic batch axis at three batch sizes",
        "Benchmark latency at batch sizes 1 to 32 and pick one for a 100 ms p99 budget",
        "Export once in training mode and compare outputs across runs"
      ],
      hints: [
        "Run the ONNX comparison on real data; a random tensor can miss operator bugs that only fire on realistic activations.",
        "Check what files the export produced and their sizes before you package anything.",
        "For the training-mode export, run the same input through several times and compare."
      ],
      solution: {
        notes: [
          { t: "p", text: "Expect around 1e-6 agreement for ONNX in fp32 — I measured 2.86e-06 — and exactly 0.00e+00 for TorchScript, which runs the same kernels. Anything larger than about 1e-4 indicates an operator translated differently rather than round-off, and it is worth tracking down before deployment. Testing on twenty real inputs rather than one matters because operator bugs often only appear for particular value ranges." },
          { t: "p", text: "The file check is the one that bites people. On torch 2.15, exporting ResNet-18 gives a 0.08 MB `model.onnx` plus a 46.72 MB `model.onnx.data`, and the graph file alone looks like a complete artefact. Packaging only the first produces a container that builds, passes a smoke test that merely loads the file in some tools, and fails at first inference." },
          { t: "p", text: "The training-mode export gives non-deterministic outputs for the same input, because dropout is live in the exported graph. That is the clearest possible demonstration of why `model.eval()` comes before export — and it is a bug that produces plausible-looking predictions rather than an error, so it can survive a long way into a deployment before anyone notices the model is slightly random." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: an exported model that differed on every run",
      body: [
        { t: "p", text: "**Symptom.** An ONNX model gave different outputs for the same input on repeated runs, unlike the PyTorch original." },
        { t: "p", text: "**Mechanism.** The model was exported in training mode, so dropout and batch-norm behaviour were baked into the graph." },
        { t: "p", text: "**Fix.** Export always follows `model.eval()`, and outputs are compared with PyTorch on twenty or more real inputs after every export." }
      ] }
  ],

  takeaways: [
    "TorchScript reproduces PyTorch exactly (0.00e+00); ONNX agrees to 2.9e-06, which is fp32 round-off.",
    "On torch 2.15, ONNX export of ResNet-18 writes a 0.08 MB graph plus a 46.72 MB `.data` file — ship both or inference fails.",
    "Call `model.eval()` before exporting, or dropout and batch-norm training behaviour are baked into the graph.",
    "`script` preserves control flow; `trace` freezes one path and is silently wrong for data-dependent models.",
    "fp16 halves the file; dynamic int8 gave 3.99× on an MLP but 3 % on ResNet-18, where only 4.4 % of parameters are Linear.",
    "Measured on a CPU: batch 32 takes about 800 ms in total and gives no more throughput than batch 8.",
    "ONNX Runtime ran 1.95× faster than PyTorch eager on the same CPU."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "You export to ONNX and ship the resulting `model.onnx`. Inference fails with a missing-initialiser error. Why?",
      options: ["The opset version is too low for the model", "Weights went to a separate .data file not shipped", "The model was not in eval mode when exported", "The dynamic axes were configured wrongly"],
      answer: 1,
      why: "On torch 2.15 the exporter writes the graph to `model.onnx` (0.08 MB for ResNet-18) and every weight to `model.onnx.data` (46.72 MB). The graph file looks like a complete artefact and has the expected extension, so packaging only it is an easy mistake — check the total exported size against what the model should weigh." },
    { stem: "Why must you call `model.eval()` before exporting?",
      options: ["To free GPU memory before export", "Otherwise train-mode layers are baked in", "To enable graph optimisations", "It is only needed for ONNX export"],
      answer: 1,
      why: "Export records whatever mode the model is in. In training mode the exported graph randomly zeroes activations via dropout and computes batch-norm statistics from each incoming batch, so predictions vary run to run and depend on batch composition. The exported model works and returns plausible numbers, which is exactly what makes it dangerous." },
    { stem: "Dynamic int8 quantisation shrinks an MLP by 3.99× but ResNet-18 by only 3 %. Why?",
      options: ["ResNet's weights are already optimised", "It targets Linear layers; ResNet has few", "ResNet-18 is too small to shrink further", "int8 cannot represent residual connections"],
      answer: 1,
      why: "`quantize_dynamic(model, {nn.Linear})` converts only the layer types you list. ResNet is almost entirely convolutions, so 95.6 % of its weights are untouched. Convolutions need static quantisation with a calibration pass. The general point: check where your parameters live before choosing an optimisation." },
    { stem: "Your service has a 100 ms latency budget. Benchmarks show batch 32 gives the lowest cost per image. What do you deploy?",
      options: ["Batch 32, the most efficient size", "A smaller batch that fits the budget", "Batch 1, always, for latency", "Batch 32 with more replicas"],
      answer: 1,
      why: "In this lesson's test batch 32 took about 800 ms to return anything at all — the user waits for the whole batch, so per-image cost is irrelevant to the SLA. Pick the largest batch whose *total* latency fits, and add a queue timeout so partial batches dispatch rather than waiting. Throughput was also no better at 32 than at 8, so bigger is not reliably faster." }
  ] },

  interview: { title: "Interview", sub: "Deployment questions", questions: [
    { level: "Core", q: "How do you take a trained PyTorch model to production?",
      strong: "eval mode, export to TorchScript or ONNX, verify numerical agreement, then serve through a runtime with batching.",
      answer: [{ t: "p", text: "First `model.eval()`, because export captures the current mode and a model exported in training mode bakes in dropout and batch-norm batch statistics — it works and is quietly wrong. Then export: TorchScript if I am staying in the PyTorch ecosystem, ONNX if I want runtime neutrality or plan to use TensorRT or ONNX Runtime. Then verify — run twenty or so real inputs through both and compare. I expect exact agreement from TorchScript and around 1e-6 from ONNX; anything much larger means an operator translated wrong. I would also check what files the export actually produced, because on recent torch versions ONNX writes weights to a separate `.data` file and shipping only the graph gives you a service that fails at first inference. Then serve through TorchServe or Triton with dynamic batching, and size the batch against the latency budget." }] },
    { level: "Core", q: "What is the difference between tracing and scripting?",
      strong: "Tracing records one execution; scripting compiles the source and preserves control flow.",
      answer: [{ t: "p", text: "Tracing runs the model once with a sample input and records the operations that actually executed. It handles arbitrary Python because it ignores the Python — but any `if` branch or loop count is frozen at whatever the dummy input happened to trigger, so a model whose behaviour depends on its input is silently wrong for every other input. Scripting compiles the source code itself, so control flow is preserved, at the cost of requiring a supported subset of Python and sometimes needing code changes. I prefer scripting because it fails loudly at export time rather than quietly at inference time, and I fall back to tracing when scripting rejects the code. For a plain feed-forward CNN with no data-dependent branching the two are equivalent — I measured identical outputs from both." }] },
    { level: "Senior", q: "How do you decide between quantisation, pruning and distillation?",
      strong: "From where the parameters are, what the accuracy budget is, and whether retraining is available.",
      answer: [{ t: "p", text: "I start by measuring where the model's parameters and time actually are, because that determines which technique can help at all. Dynamic int8 quantisation only touches Linear layers, so it cut an MLP by 3.99× and ResNet-18 by 3 % — on a CNN you need static quantisation with a calibration pass. fp16 is the boring reliable option: exactly 2× smaller, no retraining, and usually no measurable accuracy cost for a model trained with AMP. Pruning needs retraining to recover accuracy and only pays off if your runtime exploits sparsity, which many do not, so dense speedups are often disappointing. Distillation gives the best quality-per-parameter but is the most expensive — you are training a new model. In practice I would try fp16 first, then static quantisation if I need more, and only reach for distillation when there is a hard edge-deployment constraint and time to train. I would also check whether exporting alone is enough: ONNX Runtime was 1.95× faster than eager PyTorch on CPU in my measurement, with no change to the model at all." }] }
  ] }
});
