"""Lesson 9.3 — LoRA and QLoRA in Practice."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden('''
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
''')
LAYER = C.code("LoRA is a wrapper around a linear layer (executed)", '''
import copy, math, numpy as np, torch, torch.nn as nn
class LoRALinear(nn.Module):
    def __init__(self, base, r=8, alpha=16, drop=0.0):
        super().__init__(); self.base = base.requires_grad_(False); self.scale = alpha / r; self.drop = nn.Dropout(drop)
        self.A = nn.Parameter(torch.empty(r, base.in_features)); self.B = nn.Parameter(torch.zeros(base.out_features, r)); nn.init.kaiming_uniform_(self.A, a=math.sqrt(5))
    def forward(self, x): return self.base(x) + self.drop(x) @ self.A.T @ self.B.T * self.scale
    def merged(self):
        out = copy.deepcopy(self.base); out.weight.data += self.scale * self.B @ self.A; return out
torch.manual_seed(0); base = nn.Linear(256, 256); lora = LoRALinear(base, r=8); x = torch.randn(4, 256)
print("at the start the output is unchanged:", torch.equal(base(x), lora(x)))
loss = lora(x).pow(2).sum(); loss.backward(); print("first gradients:  A", lora.A.grad.abs().max().item(), "  B", round(lora.B.grad.abs().max().item(), 2))
with torch.no_grad(): lora.B += torch.randn_like(lora.B) * .01
print(f"merged layer gives the same output: largest difference {(lora(x) - lora.merged()(x)).abs().max():.1e}")
print(f"trainable {lora.A.numel() + lora.B.numel():,} of {base.weight.numel():,} weights ({(lora.A.numel() + lora.B.numel()) / base.weight.numel():.1%})")
''')
SETUP = C.code("The task from the last lesson, now with adapters (executed; your times will differ)", '''
import time
from datasets import load_dataset
from peft import LoraConfig, TaskType, get_peft_model
from transformers import AutoModelForSequenceClassification, AutoTokenizer, DataCollatorWithPadding
name = "google/bert_uncased_L-4_H-256_A-4"; tok = AutoTokenizer.from_pretrained(name); collate = DataCollatorWithPadding(tok)
ds = load_dataset("cornell-movie-review-data/rotten_tomatoes").map(lambda b: tok(b["text"], truncation=True, max_length=64), batched=True).remove_columns("text")
def loader(split, size, shuffle=False): return torch.utils.data.DataLoader(ds[split], batch_size=size, shuffle=shuffle, collate_fn=collate)
@torch.no_grad()
def accuracy(m, split): m.eval(); return sum((m(**b).logits.argmax(-1) == b["labels"]).sum().item() for b in loader(split, 128)) / len(ds[split])
def fresh(): return AutoModelForSequenceClassification.from_pretrained(name, num_labels=2)
def train(m, lr, epochs=3):
    ps = [p for p in m.parameters() if p.requires_grad]; opt = torch.optim.AdamW(ps, lr=lr, weight_decay=.01); dl = loader("train", 32, True); T = len(dl) * epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda i: min((i + 1) / (T // 10), (T - i) / (T - T // 10))); m.train()
    for _ in range(epochs):
        for b in dl: m(**b).loss.backward(); torch.nn.utils.clip_grad_norm_(ps, 1.0); opt.step(); sched.step(); opt.zero_grad()
    return m
def lora(r=8, targets=("query", "value"), seed=0):
    torch.manual_seed(seed); return get_peft_model(fresh(), LoraConfig(task_type=TaskType.SEQ_CLS, r=r, lora_alpha=2 * r, lora_dropout=.05, target_modules=list(targets)))
count = lambda m: sum(p.numel() for p in m.parameters() if p.requires_grad)
rows = []
for label, make, lr in (("only the new head", lambda s: fresh(), 1e-3), ("LoRA, r = 8, query + value", lambda s: lora(seed=s), 1e-3), ("LoRA, r = 8, all linear layers", lambda s: lora(targets=("query", "key", "value", "dense"), seed=s), 1e-3), ("full fine-tuning", lambda s: fresh(), 1e-4)):
    accs, t0 = [], time.time()
    for s in range(3):
        torch.manual_seed(s); m = make(s)
        if label.startswith("only"): m.bert.requires_grad_(False)
        torch.manual_seed(s); accs.append(accuracy(train(m, lr), "test"))
    rows.append((label, count(m), np.mean(accs))); print(f"{label:31} trainable {count(m):>10,}   test {np.mean(accs):.3f} ({min(accs):.3f}-{max(accs):.3f})   {(time.time() - t0) / 3:4.0f} s")
''')
RANK = C.code("Rank: more is not always better (executed)", '''
ranks = []
for r in (1, 2, 4, 8, 16, 64): m = train(lora(r), 1e-3); ranks.append((r, count(m), accuracy(m, "validation"))); print(f"r = {r:2d}   trainable {ranks[-1][1]:>8,}   validation {ranks[-1][2]:.3f}")
''')
SAVE = C.code("Save the adapter, merge it, swap it (executed)", '''
import pathlib, tempfile
from peft import PeftModel
m = train(lora(8), 1e-3); d = pathlib.Path(tempfile.mkdtemp()); m.save_pretrained(d / "reviews"); fresh_full = fresh(); fresh_full.save_pretrained(d / "full")
size = lambda p: sum(f.stat().st_size for f in p.rglob("*.safetensors")) / 1e6
print(f"adapter on disk {size(d / 'reviews'):.2f} MB, full model {size(d / 'full'):.1f} MB")
back = PeftModel.from_pretrained(fresh(), d / "reviews").eval(); merged = copy.deepcopy(back).merge_and_unload().eval(); m.eval()
b = next(iter(loader("test", 64))); b.pop("labels")
with torch.no_grad():
    print(f"reloaded matches: {(m(**b).logits - back(**b).logits).abs().max():.1e}   merged matches: {(back(**b).logits - merged(**b).logits).abs().max():.1e}")
    def ms(f): [f(**b) for _ in range(5)]; t = time.perf_counter(); [f(**b) for _ in range(30)]; return (time.perf_counter() - t) / 30 * 1000
    print(f"time per batch: adapter {ms(back):.1f} ms, merged {ms(merged):.1f} ms")
''')
NF4 = C.code("What four bits do to a weight matrix (executed)", '''
from scipy.stats import norm
from transformers import AutoModel
def nf4_levels():                                               # 16 values placed where a bell curve has its mass
    off = .9677083; pos = norm.ppf(torch.linspace(off, .5, 9)[:-1].numpy()); neg = -norm.ppf(torch.linspace(off, .5, 8)[:-1].numpy())
    v = np.sort(np.concatenate([pos, [0.0], neg])); return torch.tensor(v / v.max(), dtype=torch.float32)
LV = {"NF4": nf4_levels(), "INT4": torch.arange(-8, 8) / 8, "INT8": torch.arange(-128, 128) / 128}
def quant(W, kind, block=64):
    w = W.flatten(); pad = (-len(w)) % block; w = torch.cat([w, w.new_zeros(pad)]).view(-1, block); s = w.abs().max(1, keepdim=True).values.clamp(min=1e-12)
    ix = torch.bucketize(w / s, (LV[kind][1:] + LV[kind][:-1]) / 2); q = LV[kind][ix] * s; return q.flatten()[:W.numel()].view_as(W)
print("NF4 levels:", [round(v, 3) for v in LV["NF4"].tolist()])
W = AutoModel.from_pretrained("bert-base-uncased").encoder.layer[5].intermediate.dense.weight.detach()
for k, bits in (("INT8", 8), ("INT4", 4), ("NF4", 4)): print(f"{k:5} relative error {(quant(W, k) - W).norm() / W.norm():.4f}   size {(bits + 32 / 64) / 32:.1%} of 32-bit")
''')
QLORA = C.code("QLoRA's idea: freeze a 4-bit body, train a 32-bit adapter (executed)", '''
def squeeze(m, kind):
    for n, p in m.named_parameters():
        if p.dim() == 2 and "encoder" in n and "lora" not in n: p.data = quant(p.data, kind)
    return m
print(f"frozen body in 32-bit  LoRA test accuracy {rows[1][2]:.3f} (from the table above)")
for kind in ("INT8", "NF4"):
    accs = []
    for s in range(3):
        m = lora(8, seed=s); m = squeeze(m, kind); accs.append(accuracy(train(m, 1e-3), "test"))
    print(f"frozen body in {kind:6}  LoRA test accuracy {np.mean(accs):.3f} ({min(accs):.3f}-{max(accs):.3f})")
''')
MEM = C.code("Memory to train a 7-billion-parameter model (executed)", '''
N = 7e9; r, layers, d = 16, 32, 4096
lora_p = layers * 4 * 2 * r * d                                 # query, key, value and output projections
GB = 1e9
for label, w, tr in (("full, 32-bit", 4 * N, N), ("full, 16-bit weights", 2 * N, N), ("LoRA on 16-bit weights", 2 * N, lora_p), ("QLoRA, 4-bit weights", (4.5 / 8) * N, lora_p)):
    state = tr * (4 + 8) if "32" in label or tr < N else tr * (2 + 8)      # gradient, and Adam's two 32-bit averages
    print(f"{label:24} weights {w / GB:5.1f} GB   gradients and Adam {state / GB:5.1f} GB   total {(w + state) / GB:6.1f} GB")
print(f"LoRA parameters at r = {r}: {lora_p / 1e6:.1f} million. Activations come on top and depend on batch and length.")
''')
CONF = {"t": "code", "lang": "python", "title": "QLoRA on a GPU with bitsandbytes (not run here)", "code": '''import torch
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from transformers import AutoModelForCausalLM, BitsAndBytesConfig

quant = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)
model = AutoModelForCausalLM.from_pretrained("your-org/your-7b-model", quantization_config=quant, device_map="auto")
model = prepare_model_for_kbit_training(model)                  # casts norms to 32-bit and enables gradient checkpointing
model = get_peft_model(model, LoraConfig(task_type="CAUSAL_LM", r=16, lora_alpha=32, lora_dropout=0.05, target_modules="all-linear"))
model.print_trainable_parameters()'''}
C.data("plots", 'print(json.dumps({"ranks": ranks, "rows": [[a, b, float(c)] for a, b, c in rows], "w": [round(v, 4) for v in W.flatten()[::2000].tolist()][:800], "lv": LV["NF4"].tolist()}))')
SOL = C.solution("solution.py", '''
def mine(r=8, seed=0):                                          # the same method with our own layer
    torch.manual_seed(seed); m = fresh(); m.bert.requires_grad_(False)
    for layer in m.bert.encoder.layer:
        s = layer.attention.self; s.query, s.value = LoRALinear(s.query, r, 2 * r, .05), LoRALinear(s.value, r, 2 * r, .05)
    return m
a, b = mine(), lora(8); print(f"trainable: mine {count(a):,}, peft {count(b):,}")
torch.manual_seed(0); a = accuracy(train(a, 1e-3), "test"); torch.manual_seed(0); b = accuracy(train(b, 1e-3), "test"); print(f"test accuracy: mine {a:.3f}, peft {b:.3f}")
full = train(fresh(), 1e-4); start = dict(fresh().named_parameters())
for n, p in full.named_parameters():
    if "layer.3" in n and n.endswith(("query.weight", "value.weight")):
        s = torch.linalg.svdvals(p.detach() - start[n].detach()); e = (s ** 2).cumsum(0) / (s ** 2).sum(); print(f"{n.split('encoder.')[1]:38} rank 8 holds {e[7]:.0%} of the full update, rank 64 {e[63]:.0%}")
''', ["The hand-written layer and the PEFT library train the same 33,282 weights and reach 0.763 and 0.764. The scores are not identical because the two versions draw their random starting weights and dropout in a different order. The method is the short class at the top of this lesson; the library adds saving, loading, merging and support for many model types.", "The last lines look at what full fine-tuning did. The rank-8 part holds 72% and 80% of the squared size of the update in these two matrices. So the change is concentrated in few directions, but not completely: the missing quarter fits with LoRA being a few points behind full training here. It does not prove that this is the reason."])
C.run(timeout=14000)
D = C["plots"]; lv = D["lv"]
w = D["w"]; rel = [v / max(abs(u) for u in w[i:i + 64]) for i in range(0, len(w) // 64 * 64, 64) for v in w[i:i + 64]]
bins = [(-1 + .125 * k, sum(-1.0625 + .125 * k <= v < -.9375 + .125 * k for v in rel) / len(rel) * 100) for k in range(17)]
hist = S(bins, "accent", area=True); even = [k / 8 for k in range(-8, 8)]
levels = PLOT("Sixteen values for a whole matrix", "768 weights sampled from BERT, in groups of 64, each divided by the largest of its group. Dashed lines: the 16 values that four bits can name.", [
    {"label": "weights", "series": [hist], "note": "**The weights form a bell.** Most are small compared with the largest of their block."},
    {"label": "even steps", "series": [hist], "vlines": [{"x": v, "tone": "muted"} for v in even], "note": "**INT4 spaces its values evenly.** Many of them sit at the edges, where there are few weights. Relative error 0.1006."},
    {"label": "NF4", "series": [hist], "vlines": [{"x": v, "tone": "good"} for v in lv], "note": "**NF4 puts its values where a bell curve has its mass**, closer together near zero. Relative error 0.0924, about 8% lower with the same number of bits."}],
    xlim=[-1.08, 1.08], ylim=[0, max(b for _, b in bins) * 1.3], xlabel="weight, relative to the largest in its block", ylabel="% of weights", hint="Three steps")
blocks = [
    H2("01", "idea", "Train a small correction"),
    P("Full fine-tuning changes every weight, and stores a gradient and two Adam averages for each. For a model with 7 billion weights that is far more memory than the model itself. **LoRA** freezes the matrix W and learns a correction that is the product of two thin matrices."),
    MATH(r"h = Wx + \frac{\alpha}{r}\,B A x \qquad A \in \mathbb{R}^{r \times d_{in}},\; B \in \mathbb{R}^{d_{out} \times r}", "For a 256 × 256 matrix and r = 8, A and B have 4,096 numbers instead of 65,536. The factor α/r keeps the size of the correction similar when you change r."), LAYER,
    P("Four properties, each checked by the run. B starts at zero, so the model is **unchanged at the start**. For the same reason A has gradient 0 in the first step, and B moves first. Only 6.2% of the weights are trained. And W + (α/r)BA can be computed once and stored, which gives the same output up to rounding."),
    H2("02", "task", "Compare it on a real task"), SETUP,
    TABLE(["What is trained", "Weights", "Test accuracy (3 seeds)"], [["only the head", "514", "0.669"], ["LoRA on query and value", "33,282", "0.753"], ["LoRA on all linear layers", "152,066", "0.776"], ["everything", "11,171,074", "0.811"]]),
    P("With 0.3% of the weights, LoRA closes more than half of the gap between the bare head and full training. With 1.4% it closes three quarters. It does **not** reach full fine-tuning here. The encoder is small, the learning rate of 1e-3 was not tuned, and the body did not know much about sentiment, so it has to change a lot."),
    P("Look at the times too: 318 and 571 s against 334 s. LoRA saves **memory**, not necessarily time. The forward pass gets longer, and the gradient still has to travel through the frozen layers. If a small model fits in memory, full fine-tuning is the better choice."),
    H2("03", "rank", "The rank"), RANK,
    P("From r = 1 to r = 64 the validation accuracy wanders between 0.739 and 0.766 without a trend. With one run per rank that is mostly noise. The finding is that the rank matters **less than which layers get an adapter**: adding the other linear layers gained 2 points in three-seed averages. Start with r = 8 or 16 on all linear layers, and tune the learning rate before the rank."),
    H2("04", "save", "Save, swap, merge"), SAVE,
    P("The adapter is 0.14 MB and the model 44.7 MB. This is what makes LoRA attractive in operation: one base model in memory and a small file for each customer or task. Merging removes the extra work, 139.5 ms instead of 155.5 ms per batch here, but a merged model serves only one task."),
    CALLOUT("trap", "An adapter without its base model is worthless", "The adapter is a correction to one exact set of weights. On another version of the base model it often loads without an error, because the shapes fit, and gives poor answers. Store the name **and the revision** of the base model with it, and test a few fixed inputs after loading."),
    H2("05", "nf4", "Four bits per weight"), NF4, levels,
    P("Quantisation stores for each block of 64 weights one scale, and for each weight the number of the nearest allowed value. Four bits give 16 values. Together with the scale that is 14.1% of the 32-bit size. The weights come back with an error of 9 to 10%, against 0.6% with eight bits."),
    H2("06", "qlora", "QLoRA"),
    P("You cannot train 4-bit weights with small steps: the steps would vanish in the rounding. QLoRA does not try. The body is frozen **in 4 bits**, and the adapter on top is trained in 16 or 32 bits. The adapter can also make up for part of the rounding error."), QLORA,
    P("The body was rounded to the NF4 values, and LoRA still gets 0.747 instead of 0.753. The ranges over the seeds overlap, so no loss is visible in this test. Note what was simulated: the **values** are 4-bit values, but they were stored in 32 bits. The experiment shows the effect on accuracy, not the memory saving."),
    DIAGRAM("compare", "Three ways to train the same model", "What is frozen decides the memory.", columns=[
        {"title": "Full", "tone": "warn", "items": ["all weights change", "gradient and Adam for all", "a full copy per task"]},
        {"title": "LoRA", "tone": "accent", "items": ["body frozen in 16 bits", "only the adapter has gradients", "a small file per task"]},
        {"title": "QLoRA", "tone": "good", "items": ["body frozen in 4 bits", "adapter in 16 or 32 bits", "slower per step, least memory"]}]),
    H2("07", "memory", "The memory for 7 billion weights"), MEM,
    P("This is arithmetic, not a measurement. The large step comes from LoRA: 84 GB become 14 GB, because gradients and Adam averages are needed for 16.8 million weights instead of 7 billion. Four bits then shrink the body itself to about 4 GB. Add the activations, which grow with batch size and text length; gradient checkpointing reduces them and costs time."), CONF,
    P("This configuration needs an NVIDIA GPU and the `bitsandbytes` package, and it was **not run for this lesson**. *Double quantisation* also compresses the scales. The compute type is the format in which the 4-bit weights are unpacked for each multiplication."),
    TABLE(["Situation", "Choice"], [["a small encoder that fits easily", "full fine-tuning"], ["a large model, one good GPU", "LoRA on all linear layers"], ["it does not fit in 16 bits", "QLoRA"], ["many tasks or customers, one model", "one adapter each, not merged"], ["one task, latency counts", "merge the adapter"], ["the facts change every week", "retrieval, not training"]]),
    EX("Replace the library, then look inside", "advanced", 40, [
        "(a) Put your own `LoRALinear` into every query and value layer and compare with PEFT. (b) Take a fully fine-tuned model, subtract the starting weights, and measure with an SVD how much of the change fits into rank 8."],
       ["The number of trained weights must match exactly", "Compare the accuracies and explain the difference", "Say what the SVD shows and what it does not prove"],
       "Replace the layers through `m.bert.encoder.layer[i].attention.self`. The share held by rank r is the sum of the first r squared singular values over the sum of all.", SOL),
    CALLOUT("scenario", "Forty customers, one GPU", "A company fine-tunes a copy of a 7-billion-weight model for each of 40 customers. At 14 GB each, the copies need 560 GB, and only one fits on the GPU at a time. They change to one base model with 40 adapters of about 34 MB in 16 bits. One quarter later the base model is updated, the adapters still load, and the answers get worse for everybody. The release check now compares the revision written in each adapter with the revision on the server."),
]
L = lesson("9.3",
    lede="**LoRA trains a small correction and leaves the model alone.** Write the layer by hand, check it against the PEFT library, measure what it gives up, and work out why a 7-billion-weight model then fits on one GPU.",
    objectives=["Derive and implement a LoRA layer", "Compare adapters with full fine-tuning", "Save, load and merge an adapter", "Explain NF4 and what four bits cost", "Estimate the memory needed for training"],
    prerequisites=["4.10", "9.2"], blocks=blocks,
    takeaways=["LoRA freezes W and learns a low-rank correction BA.", "B starts at zero, so training begins at the original model.", "The saving is in gradients and Adam averages.", "LoRA saves memory; it need not save time.", "Which layers get adapters can matter more than the rank.", "A small model that fits is better fine-tuned in full.", "QLoRA freezes a 4-bit body and trains a finer adapter.", "Store the exact base revision with each adapter."],
    quiz=[Q("Why is B set to zero at the start?", ["Zeros take up less space in the saved adapter file", "The model then starts with exactly its old outputs", "Both A and B then get large gradients in step one", "The frozen matrix would otherwise be overwritten soon"], 1, "With B = 0 the correction BA is zero. In the first step only B gets a gradient; A follows once B is no longer zero."),
          Q("LoRA trains 0.3% of the weights and took 318 s instead of 334 s. Why so little saving?", ["The adapter was stored in 32 bits instead of 16 bits", "Adam needs more steps when there are few weights", "The rank was much too high for a model of this small size", "The whole model still runs forward, and errors flow back"], 3, "The frozen layers are computed as before, and the gradient has to pass through them to reach lower adapters. Memory is what shrinks."),
          Q("For 7 billion weights, training memory falls from 84 to 14 GB with LoRA. Where does it come from?", ["Gradients and Adam averages for the body disappear", "The weights of the body are stored in fewer bits", "The activations of the frozen layers are not needed", "The batch is processed in several smaller parts here"], 0, "The 14 GB of weights stay. What goes is 70 GB of gradients and averages. Fewer bits are the additional step that QLoRA takes."),
          Q("An adapter loads without errors on a newer base model and the answers are poor. What is wrong?", ["The adapter has to be merged before it can be used", "Its rank is too low for the newer base model's layers", "It corrects weights that are no longer there", "The tokeniser must be trained again with the adapter"], 2, "The shapes match, so loading works. But BA was learnt as a correction to the old W.")],
    interview=[IQ("Beginner", "What is LoRA?", "Frozen weights, low-rank correction, less memory.", "I freeze the pretrained weights and add to chosen linear layers a product of two small matrices. Only these are trained. Gradients and optimiser state are then needed for a tiny part of the model, and the result is a small file that can be merged into the weights.", "**Likely follow-up:** *What does the rank do?* It limits how complex the correction can be. **Misconception:** that LoRA makes inference faster. Unmerged it is slower, and merged it is the same."),
               IQ("Intermediate", "When would you not use LoRA?", "Small models, large shifts, facts.", "When the model fits in memory with full training, because that is often at least as good. When the task is far from what the model knows, for example a new language. And when the problem is changing facts; then I use retrieval.", "**Likely follow-up:** *How do you decide?* Run both on a small version with several seeds."),
               IQ("Advanced", "Explain QLoRA and where precision is lost.", "Frozen 4-bit body, NF4, compute type, merging.", "The body is stored in blocks with one scale and 4-bit codes whose values follow a bell curve. In the forward pass a layer is unpacked to 16 bits and multiplied. Gradients go only into the adapter, which has full precision. The rounding of the body is a fixed error, and the adapter can correct part of it. I merge into the 16-bit weights, because rounding again after merging would add a new error.", "**Likely follow-up:** *Why not train the 4-bit weights?* Small steps would disappear in the rounding."),
               IQ("Expert", "Design a service with 200 customer-specific models.", "Shared base, adapter routing, versions, isolation.", "One base model per GPU, adapters loaded on demand with a cache for the most used. Requests carry the customer, and the server groups them so that one batch can hold several adapters if the engine supports it. Each adapter stores base revision, data version and test results. An update of the base means training all adapters again, with a test per customer before the switch. Customer data stays separate in training, and an adapter may only be loaded for its owner.", "**Likely follow-up:** *When do you merge?* For a customer with enough traffic to fill a GPU.")])
emit(L, "courses/nlp/lessons/09_training/9.3.js", "LoRA and QLoRA in Practice")
