/* ============================================================================
   LESSON 5.6 — HuggingFace in Practice
   LoRA's arithmetic is computed (0.271% of BERT trainable, 4x less training
   memory), the low-rank premise is checked honestly (§04), and distillation
   temperature is measured (n56.py).
   ========================================================================= */
EC.receiveLesson({
  id: "5.6",

  lede: "**LoRA at rank 8 makes 296,450 parameters trainable out of 109,483,778 — 0.271% — and cuts training memory from 1751.7 MB to 441.5 MB.** The memory saving is the part that matters, and it is not where people usually look: the weights still occupy 437.9 MB either way. What collapses is gradients (437.9 MB to 1.2 MB) and Adam state (875.9 MB to 2.4 MB), because both scale with *trainable* parameters rather than total. This lesson covers the fine-tuning toolkit, and checks the premise LoRA rests on.",

  objectives: [
    "Use the Trainer API and understand what its defaults commit you to",
    "Compute LoRA's parameter and memory savings for a real model",
    "State precisely what LoRA's low-rank assumption claims, and what it does not",
    "Explain distillation temperature and what dark knowledge means",
    "Choose between full fine-tuning, PEFT and distillation"
  ],

  prerequisites: ["5.5", "3.3"],

  blocks: [

    { t: "h2", n: "01", text: "The Trainer", id: "trainer" },

    {"kind": "trace", "title": "Four arguments, and the first one is the usual cause of a destroyed fine-tune", "caption": "**`learning_rate=2e-5` is two orders below training from scratch, and leaving it too high is the single most common cause of a fine-tune that destroys the pretrained weights.** `warmup_steps=0.1` ramps the rate up over the first tenth of training, which matters most for Post-LN models such as BERT (lesson 4.6). Prefer **`bf16` over `fp16` on Ampere or newer: same speed, far better dynamic range, and it avoids the loss-scaling failures.** And eval batch size can exceed training's, **because evaluation stores no gradients or optimiser state.**", "left": "argument", "codeW": 180, "vars": ["what it does", "why it matters"], "steps": [{"code": "learning_rate=2e-5", "state": ["100x below from-scratch", "higher destroys the weights"], "tone": "crit"}, {"code": "warmup_steps=0.1", "state": ["ramp over the first 10%", "Post-LN: 1.9e-07 to block 1"], "changed": [0, 1], "tone": "warn"}, {"code": "bf16 rather than fp16", "state": ["same speed, better range", "no loss-scaling failures"], "changed": [0, 1], "tone": "good"}, {"code": "eval batch > train batch", "state": ["no grads, no optimiser state", "free throughput"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-5_6-01-0"},





    { t: "code", lang: "python", title: "The standard fine-tuning configuration", code:
"training_args = TrainingArguments(\n    output_dir=\"./results\",\n    num_train_epochs=3,\n    per_device_train_batch_size=16,\n    per_device_eval_batch_size=64,      # no gradients, so larger fits\n    learning_rate=2e-5,\n    weight_decay=0.01,\n    warmup_steps=0.1,\n    eval_strategy=\"epoch\",              # was evaluation_strategy before 4.41\n    save_strategy=\"epoch\",\n    load_best_model_at_end=True,\n    fp16=True,\n)\n\ntrainer = Trainer(model=model, args=training_args,\n                  train_dataset=train_dataset, eval_dataset=eval_dataset,\n                  processing_class=tokenizer)\ntrainer.train()",
      caption: "`load_best_model_at_end=True` requires `eval_strategy` and `save_strategy` to match — a mismatch raises at construction, which is one of the few errors this API gives you early." },

    { t: "dl", items: [
      ["`learning_rate=2e-5`", "Two orders below training from scratch. The single most common cause of a fine-tune that destroys the pretrained weights is leaving this too high."],
      ["`warmup_steps=0.1`", "A value below 1 is a share of all steps: ramp the learning rate up over the first 10%. Post-LN models such as BERT are the ones that need it most, as lesson 4.6 showed."],
      ["`fp16=True`", "Halves activation memory and uses tensor cores. Use `bf16` instead on Ampere or newer — same speed, far better dynamic range, and it avoids the loss-scaling failures fp16 is prone to."],
      ["`per_device_eval_batch_size=64`", "Larger than training because evaluation stores no gradients or optimiser state. Free throughput people routinely leave on the table."]
    ] },

    { t: "h2", n: "02", text: "LoRA", id: "lora" },

    {"kind": "trace", "title": "Rank 8 on query and value is 0.271% of BERT", "caption": "**Freeze `W`, learn `BA` instead — and at inference fold `BA` back into `W`, so there is no added latency at all**, unlike adapters which insert real layers. The reduction is steep and the useful range is the top of the table: **rank 8 on one 768×768 projection is 12,288 parameters, a 48× reduction.** Applied to query and value across all 12 BERT layers plus a classification head: **296,450 trainable of 109,483,778 — 0.271%.**", "left": "rank r", "codeW": 130, "vars": ["LoRA params (one d x d)", "fraction", "reduction"], "steps": [{"code": "1", "state": ["1,536", "0.26%", "384x"], "tone": "good"}, {"code": "8", "state": ["12,288", "2.08%", "48x"], "changed": [0, 1, 2], "tone": "violet", "note": "a common choice"}, {"code": "32", "state": ["49,152", "8.33%", "12x"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "64", "state": ["98,304", "16.67%", "6x"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "r=8 on Q,V of 12 layers", "state": ["296,450 trainable", "0.271% of the model", "-"], "changed": [0, 1, 2], "tone": "violet"}], "t": "diagram", "id": "dg-5_6-02-1"},





    { t: "math", tex: "W' = W + BA, \\qquad B \\in \\mathbb{R}^{d \\times r},\\; A \\in \\mathbb{R}^{r \\times d}, \\quad r \\ll d" },

    { t: "p", text: "Freeze `W`. Learn a low-rank update instead, as the product of two thin matrices. At inference you can fold `BA` back into `W` so there is **no added latency at all** — unlike adapters, which insert real layers into the forward pass." },

    /* program:1 */ { t: "code", lang: "python", title: "The size of a low-rank update (executed)", code: `d = 768
print(f"one {d} x {d} weight matrix: {d * d:,} parameters")
for r in (1, 2, 4, 8, 16, 32, 64): print(f"rank {r:2d}: {2 * d * r:7,} parameters, {2 * r / d:6.2%} of the matrix")`,
      out: `one 768 x 768 weight matrix: 589,824 parameters
rank  1:   1,536 parameters,  0.26% of the matrix
rank  2:   3,072 parameters,  0.52% of the matrix
rank  4:   6,144 parameters,  1.04% of the matrix
rank  8:  12,288 parameters,  2.08% of the matrix
rank 16:  24,576 parameters,  4.17% of the matrix
rank 32:  49,152 parameters,  8.33% of the matrix
rank 64:  98,304 parameters, 16.67% of the matrix` } /* end program:1 */,

    /* program:2 */ { t: "code", lang: "python", title: "LoRA on BERT with the peft library (executed)", code: `from transformers import AutoModelForSequenceClassification, BertConfig
from peft import LoraConfig, get_peft_model
torch.manual_seed(0)
full = AutoModelForSequenceClassification.from_pretrained("bert-base-uncased", num_labels=2)
n_full = sum(p.numel() for p in full.parameters())
lora = get_peft_model(full, LoraConfig(task_type="SEQ_CLS", r=8, lora_alpha=16, target_modules=["query", "value"]))
train = {n: p.numel() for n, p in lora.named_parameters() if p.requires_grad}
print(f"LoRA matrices {sum(v for n, v in train.items() if 'lora' in n):,}   classifier {sum(v for n, v in train.items() if 'lora' not in n):,}")
n_lora = sum(train.values()); print(f"trainable {n_lora:,} of {n_full:,} = {n_lora / n_full:.3%}")`,
      out: `LoRA matrices 294,912   classifier 1,538
trainable 296,450 of 109,483,778 = 0.271%` } /* end program:2 */,

    { t: "h2", n: "03", text: "Where the memory actually goes", id: "memory" },

    {"kind": "trace", "title": "The weights are unchanged — it is the gradients and Adam state that vanish", "caption": "**437.9 MB of weights either way. What LoRA removes is 437.9 MB of gradients and 875.9 MB of Adam state, taking the total from 1751.7 MB to 441.5 MB** — a 4× reduction, and notice **the ratio is 4× rather than 370× even though only 0.271% of parameters are trainable.** Which is the thing to understand before expecting more: **the frozen base still has to be in memory, so LoRA removes the optimiser's footprint and not the model's.**", "left": "component", "codeW": 150, "vars": ["full fine-tune", "LoRA r=8"], "steps": [{"code": "weights", "state": ["437.9 MB", "437.9 MB"], "tone": "accent", "note": "unchanged"}, {"code": "gradients", "state": ["437.9 MB", "1.2 MB"], "changed": [0, 1], "tone": "good"}, {"code": "Adam state (2 moments)", "state": ["875.9 MB", "2.4 MB"], "changed": [0, 1], "tone": "good"}, {"code": "total", "state": ["1751.7 MB", "441.5 MB"], "changed": [0, 1], "tone": "violet", "note": "4x, not 370x"}], "t": "diagram", "id": "dg-5_6-03-2"},





    /* program:3 */ { t: "code", lang: "python", title: "Training memory, by part (executed)", code: `MB = 4 / 1e6                                                         # four bytes per number
for name, n in (("full fine-tuning", n_full), ("LoRA, rank 8", n_lora)):
    print(f"{name:17s} weights {n_full * MB:6.1f} MB   gradients {n * MB:6.1f}   Adam state {2 * n * MB:6.1f}   total {(n_full + 3 * n) * MB:7.1f} MB")`,
      out: `full fine-tuning  weights  437.9 MB   gradients  437.9   Adam state  875.9   total  1751.7 MB
LoRA, rank 8      weights  437.9 MB   gradients    1.2   Adam state    2.4   total   441.5 MB` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "The weights are unchanged — it is the optimiser that collapses",
      body: [{ t: "p", text: "A common misreading of LoRA is that it makes the *model* smaller. It does not: all 437.9 MB of weights stay resident, because the forward pass needs them. What shrinks is everything that scales with **trainable** parameters — gradients by 365x and Adam's two moment buffers by the same. Since Adam state is twice the gradient size, it is the single largest term in a full fine-tune, and removing it is most of the 4x saving here. On a 7B model the effect is the difference between needing multiple cards and fitting on one, which is exactly what QLoRA exploits: quantise the frozen base to 4-bit to shrink the one term LoRA cannot touch, then train adapters in higher precision on top." }] },

    { t: "h2", n: "04", text: "Is the low-rank assumption justified?", id: "lowrank" },

    {"kind": "trace", "title": "The weights are not low-rank, but the change made by fine-tuning nearly is", "caption": "LoRA is sometimes explained as \"weight matrices are low-rank\". Test it. The table shows how much of a matrix its best rank-r copy keeps. **At rank 4, a random matrix keeps 2% and BERT's own query matrix 10%, but the *difference* between a BERT fine-tuned on movie reviews and the original keeps 52%.** At rank 64 it keeps 85%. So the claim LoRA relies on is about the **update**, and here you can see it in a real model that was fine-tuned without LoRA.", "left": "rank r", "codeW": 130, "vars": ["random matrix", "BERT's query matrix", "change made by fine-tuning"], "steps": [{"code": "1", "state": ["0.5%", "4.2%", "36.8%"], "tone": "accent"}, {"code": "4", "state": ["2.0%", "10.3%", "51.7%"], "changed": [0, 1, 2], "tone": "good"}, {"code": "16", "state": ["7.7%", "20.4%", "68.8%"], "changed": [0, 1, 2], "tone": "good", "note": "the usual LoRA range"}, {"code": "64", "state": ["27.0%", "42.5%", "85.1%"], "changed": [0, 1, 2], "tone": "good"}, {"code": "256", "state": ["74.1%", "83.1%", "97.3%"], "changed": [0, 1, 2], "tone": "warn"}], "t": "diagram", "id": "dg-5_6-04-3"},





    { t: "p", text: "LoRA is often explained as \"weight matrices are low-rank\". That claim is easy to test, so I tested it — taking a randomly initialised matrix and measuring how much a rank-`r` truncated SVD captures." },

    /* program:4 */ { t: "code", lang: "python", title: "Is a trained matrix low-rank? Is a fine-tuning update? (executed)", code: `def share(M, r): s = torch.linalg.svdvals(M) ** 2; return (s[:r].sum() / s.sum()).item()
from transformers import AutoModel
base = AutoModel.from_pretrained("bert-base-uncased").encoder.layer[11].attention.self.query.weight.detach()
tuned = AutoModel.from_pretrained("textattack/bert-base-uncased-SST-2").encoder.layer[11].attention.self.query.weight.detach()
print("share of the squared entries kept by the best rank-r copy")
print("rank   random matrix   BERT's W_Q   change made by fine-tuning")
for r in (1, 4, 16, 64, 256): print(f"{r:4d}   {share(torch.randn(768, 768), r):13.1%}   {share(base, r):10.1%}   {share(tuned - base, r):26.1%}")`,
      out: `share of the squared entries kept by the best rank-r copy
rank   random matrix   BERT's W_Q   change made by fine-tuning
   1            0.5%         4.2%                        36.8%
   4            2.0%        10.3%                        51.7%
  16            7.7%        20.4%                        68.8%
  64           27.0%        42.5%                        85.1%
 256           74.1%        83.1%                        97.3%` } /* end program:4 */,

    { t: "callout", kind: "warn", title: "The usual explanation is wrong; the real claim is narrower",
      body: [{ t: "p", text: "A rank-64 copy keeps only **27%** of a random matrix and **42.5%** of BERT's query matrix, so \"weights are low-rank\" is not the claim. LoRA's hypothesis is about the **update**: `ΔW`, the difference between the fine-tuned and pretrained weights, has low *intrinsic rank*, because adapting a model that already works requires far less change than learning the weights in the first place. The last column supports it: rank 16 already keeps **69%** of a real update. It is not perfectly low-rank, which fits what people find in practice: rank 8 or 16 often comes close to full fine-tuning on one task, and larger adaptations such as a new language need a higher `r` or full fine-tuning." }] },

    { t: "h2", n: "05", text: "The PEFT family", id: "peft" },

    {"kind": "trace", "title": "Four methods, and only one of them is free at inference", "caption": "The inference column is the differentiator. **LoRA folds `BA` into `W`, so it costs nothing at serving time.** Adapters insert bottleneck layers between blocks — **real added latency, on every forward pass, forever.** And both prompt-side methods **lengthen the effective sequence**, which is a quadratic cost under 4.3 rather than a constant one. **Prompt tuning is the cheapest to train at ~0.01% and the most fragile**, because a few thousand parameters is not much room.", "left": "method", "codeW": 140, "vars": ["approach", "trainable", "inference cost"], "steps": [{"code": "LoRA", "state": ["low-rank update to W", "0.1-1%", "ZERO - folded in"], "tone": "violet"}, {"code": "Adapters", "state": ["inserted bottleneck layers", "1-5%", "real added latency"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "Prefix tuning", "state": ["virtual tokens on K and V", "~0.1%", "longer sequence"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "Prompt tuning", "state": ["soft-prompt embeddings only", "~0.01%", "longer sequence"], "changed": [0, 1, 2], "tone": "warn"}], "t": "diagram", "id": "dg-5_6-05-4"},





    { t: "table",
      head: ["Method", "Approach", "Trainable", "Inference cost"],
      rows: [
        ["LoRA", "Low-rank update to existing weights", "0.1–1%", "Zero — fold BA into W"],
        ["Adapters", "Bottleneck layers inserted between blocks", "1–5%", "Added layers, real latency"],
        ["Prefix tuning", "Learned virtual tokens prepended to K and V", "~0.1%", "Longer effective sequence"],
        ["Prompt tuning", "Learned soft-prompt embeddings only", "~0.01%", "Longer effective sequence"]
      ] },

    { t: "callout", kind: "tradeoff", title: "LoRA won on the inference column",
      body: [{ t: "p", text: "All four train a tiny fraction of parameters, so the differentiator is not training cost — it is what happens afterwards. LoRA's update is a linear term you can add into the frozen weights once and then serve as an ordinary model, so a LoRA-tuned model is exactly as fast as the base. Adapters add modules to the forward pass permanently. Prefix and prompt tuning consume context positions, which costs quadratic attention and eats the context budget. LoRA also composes well: you can keep many small adapter files and swap or merge them per request, which is how multi-tenant fine-tuned serving works." }] },

    { t: "h2", n: "06", text: "Knowledge distillation", id: "distillation" },

    {"kind": "trace", "title": "Temperature 2.0 is where the teacher starts saying something useful", "caption": "At `T = 1` the teacher's distribution is `cat 0.7163` and almost nothing else — **little more information than the hard label.** At `T = 2` it says `tiger 0.2372, lion 0.2042, car 0.0412`: **cats are like tigers and lions and unlike cars, which is the knowledge being distilled.** The `T²` factor is not cosmetic — **gradients through a softmax at temperature `T` scale as `1/T²`, so without it raising the temperature would silently shrink the distillation term and `α` would stop meaning what you set.**", "left": "T", "codeW": 120, "vars": ["cat", "tiger", "car", "entropy"], "steps": [{"code": "1.0", "state": ["0.7163", "0.1598", "0.0048", "0.8152"], "tone": "warn", "note": "nearly a hard label"}, {"code": "2.0", "state": ["0.5022", "0.2372", "0.0412", "1.2066"], "changed": [0, 1, 2, 3], "tone": "violet", "note": "the structure appears"}, {"code": "5.0", "state": ["0.3275", "0.2427", "0.1205", "-"], "changed": [0, 1, 2], "tone": "good"}, {"code": "10.0", "state": ["0.2632", "0.2266", "0.1597", "-"], "changed": [0, 1, 2], "tone": "crit", "note": "max entropy is 1.6094"}], "t": "diagram", "id": "dg-5_6-06-5"},





    { t: "math", tex: "\\mathcal{L} = \\alpha \\cdot \\mathcal{L}_{\\text{CE}}(y, \\hat{y}_s) + (1-\\alpha)\\, T^2 \\cdot D_{\\text{KL}}\\!\\left(\\frac{\\hat{y}_t}{T} \\,\\Big\\|\\, \\frac{\\hat{y}_s}{T}\\right)" },

    /* program:5 */ { t: "code", lang: "python", title: "What temperature reveals in a teacher's answer (executed)", code: `names, z = ["cat", "tiger", "lion", "car", "bus"], torch.tensor([4.0, 2.5, 2.2, -1.0, -3.0])
print("T      " + "".join(f"{n:>8s}" for n in names) + "   entropy")
for T in (1, 2, 3, 5, 10):
    p = (z / T).softmax(-1)
    print(f"{T:4.1f}   " + "".join(f"{v:8.4f}" for v in p) + f"   {-(p * p.log()).sum():.4f}")`,
      out: `T           cat   tiger    lion     car     bus   entropy
 1.0     0.7163  0.1598  0.1184  0.0048  0.0007   0.8152
 2.0     0.5022  0.2372  0.2042  0.0412  0.0152   1.2066
 3.0     0.4096  0.2485  0.2248  0.0774  0.0397   1.3732
 5.0     0.3275  0.2427  0.2285  0.1205  0.0808   1.5048
10.0     0.2632  0.2266  0.2199  0.1597  0.1307   1.5796` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "Dark knowledge is the structure among the wrong answers",
      body: [{ t: "p", text: "At **T = 1** the teacher says *cat* at 0.7163 and everything else is nearly zero — the same information a hard label carries, and nothing more. At **T = 5** it says *cat* 0.3275, *tiger* 0.2427, *lion* 0.2285, but *car* only 0.1205 and *bus* 0.0808. The teacher is now telling the student something the label cannot: **tigers and lions are the kind of thing a cat could be mistaken for, and cars are not**. That similarity structure is learned from millions of examples and transfers in a way a one-hot label never could. Raising the temperature is how you surface it — entropy goes from 0.8152 at T=1 toward the maximum 1.6094." }] },

    { t: "p", text: "The `T²` factor exists because gradients through a softmax at temperature `T` scale as `1/T²`. Without it, raising the temperature would silently shrink the distillation term's contribution relative to the hard-label term, and `α` would no longer mean what you set it to. Multiplying by `T²` keeps the two terms comparable as you tune `T`." },

    /* program:6 */ { t: "code", lang: "python", title: "A distilled model next to its teacher (executed)", code: `from transformers import AutoConfig
sizes = []
for name in ("bert-base-uncased", "distilbert-base-uncased"):
    c = AutoConfig.from_pretrained(name)
    with torch.device("meta"): sizes.append(sum(p.numel() for p in AutoModel.from_config(c).parameters()))
    print(f"{name:24s} {c.num_hidden_layers:2d} layers   {sizes[-1]:,} parameters")
print(f"the student has {sizes[1] / sizes[0]:.1%} of the teacher's parameters")`,
      out: `bert-base-uncased        12 layers   109,482,240 parameters
distilbert-base-uncased   6 layers   66,362,880 parameters
the student has 60.6% of the teacher's parameters` } /* end program:6 */,

    { t: "h2", n: "07", text: "Choosing an approach", id: "choosing" },

    { t: "diagram", kind: "steps", title: "In increasing order of cost",
      items: [
        { title: "Prompt it", text: "Zero training. Try this first — lesson 3.3's zero-shot classifier scored 0.998 with no labelled data, which tells you whether the task is even separable." },
        { title: "LoRA fine-tune", text: "0.271% of parameters trainable, 4x less training memory, zero inference overhead. The right default when you have a few thousand labelled examples." },
        { title: "Full fine-tune", text: "Every parameter. Better when the adaptation is large — a new domain, a new language — or when you have a lot of data and the capacity to use it." },
        { title: "Distil", text: "Train a smaller student against the teacher's soft outputs. The only option here that reduces INFERENCE cost, which is what you pay forever." }
      ] },

    { t: "callout", kind: "insight", title: "PEFT cuts training cost; distillation cuts inference cost",
      body: [{ t: "p", text: "These are solutions to different problems and are routinely confused. LoRA makes it *cheaper to train* — the served model is the same size and the same speed, because you fold the update back in. Distillation makes it *cheaper to serve* — DistilBERT is 1.65x smaller and correspondingly faster, and its authors report about 97% of BERT's performance on language understanding tests. If your constraint is a GPU you cannot fit a fine-tune onto, reach for LoRA or QLoRA. If your constraint is latency or cost per request in production, no amount of PEFT helps and distillation or quantisation is what you want. They compose: distil first, then LoRA the student." }] },

    { t: "code", lang: "python", title: "And the same loop written out, without Trainer",
      code: 'from transformers import get_linear_schedule_with_warmup, \\\n                         get_cosine_schedule_with_warmup\nfrom torch.amp import GradScaler, autocast\n\ntotal_steps = len(loader) * epochs\nsched = get_linear_schedule_with_warmup(\n    opt, num_warmup_steps=int(0.1 * total_steps),\n    num_training_steps=total_steps)\n\nscaler = GradScaler()                      # fp16 only; bf16 needs none\nfor batch in loader:\n    with autocast("cuda", dtype=torch.bfloat16):\n        loss = model(**batch).loss\n    scaler.scale(loss).backward()\n    scaler.step(opt); scaler.update(); sched.step()',
      caption: "`warmup_steps=0.1` above is this: `num_warmup_steps = 0.1 × num_training_steps`." },
    { t: "p", text: "Two things become visible once the loop is explicit. **The schedule needs `num_training_steps` up front, so a warm-up given as a share cannot be honoured without knowing the dataset length** — which is why a streaming dataset breaks it. And **`GradScaler` exists only for fp16: bf16’s dynamic range makes loss scaling unnecessary**, so the `bf16=True` recommendation above also deletes a component, not just a flag." },
    { t: "callout", kind: "trap", title: "Expecting LoRA to remove the memory problem",
      body: [
        { t: "p", text: "LoRA cuts gradient and optimiser memory, but the frozen weights and the activations remain. Long sequences can still exhaust memory." },
        { t: "p", text: "Profile memory by component, and add gradient checkpointing or shorter sequences where activations dominate." }
      ] },

    { t: "exercise", kind: "Challenge", title: "Measure the savings", difficulty: "core", minutes: 40,
      requirements: [
        "Compute LoRA trainable parameters for your own model at ranks 4, 8, 16 and 64, and plot against downstream accuracy.",
        "Measure peak training memory with full fine-tuning and with LoRA, and attribute the difference to gradients against optimiser state.",
        "Take a fine-tuned model, compute ΔW against the base, and examine its singular value spectrum to see whether it really is low-rank.",
        "Sweep distillation temperature from 1 to 10 and inspect the teacher's distribution on examples your student gets wrong.",
        "Compare a LoRA-tuned base model against a distilled student on both accuracy and per-request latency."
      ],
      hint: "LoRA on a d × d matrix adds A (d × r) and B (r × d), so 2·d·r parameters per adapted matrix. Count that across the query and value projections of every layer.",
      solution: {
        lang: "python", title: "lora_savings.py",
        code: `import os
import torch
from transformers import AutoModel, AutoModelForSequenceClassification, AutoTokenizer

base = AutoModel.from_pretrained("distilbert-base-uncased")
total = sum(p.numel() for p in base.parameters())

# 1. LoRA trainable parameters on the query and value projections, by rank.
layers, d = len(base.transformer.layer), base.config.dim
print(f"DistilBERT: {total:,} parameters")
for r in (4, 8, 16, 64):
    lora = layers * 2 * (d * r + r * d)
    print(f"rank {r:2}: {lora:>9,} trainable ({lora / total:.3%})")

# 2. Training memory, fp32 with Adam: weights + grads + two moments, full against LoRA rank 8.
mb = lambda n: n * 4 / 2 ** 20
lora8 = layers * 2 * 2 * d * 8
full = (mb(total), mb(total), mb(2 * total)); lo = (mb(total), mb(lora8), mb(2 * lora8))
for name, (w, g, a) in (("full fine-tune", full), ("LoRA r=8", lo)):
    print(f"{name:14} weights {w:7.1f} MB  grads {g:7.1f} MB  Adam {a:7.1f} MB  total {w + g + a:7.1f} MB")

# 3. Is a real fine-tune's weight change low-rank? SST-2 DistilBERT against its base.
ft = AutoModel.from_pretrained("distilbert-base-uncased-finetuned-sst-2-english")
print("\\nlayer  matrix   rank for 90% of ||ΔW||²  of 768")
for L in (0, 3, 5):
    for name in ("q_lin", "v_lin", "ffn.lin1"):
        get = lambda m: m.transformer.layer[L].get_submodule(name.replace("ffn.", "ffn.") if "ffn" in name else f"attention.{name}").weight
        dW = (get(ft) - get(base)).detach()
        s2 = torch.linalg.svdvals(dW) ** 2; k = int((s2.cumsum(0) / s2.sum() < 0.9).sum()) + 1
        print(f"{L:5}  {name:8} {k:24}")

# 4. The teacher's distribution at distillation temperatures.
tok = AutoTokenizer.from_pretrained("distilbert-base-uncased-finetuned-sst-2-english")
teacher = AutoModelForSequenceClassification.from_pretrained("distilbert-base-uncased-finetuned-sst-2-english").eval()
hard = ["Not bad at all.", "I expected worse.", "It works, I guess.", "Could have been better."]
with torch.no_grad(): logits = teacher(**tok(hard, return_tensors="pt", padding=True)).logits
print("\\ninput                       T=1 P(pos)  T=2   T=5   T=10")
for s, z in zip(hard, logits):
    print(f"{s:27} " + "  ".join(f"{(z / T).softmax(-1)[1]:.3f}" for T in (1, 2, 5, 10)))
`,
        out: `DistilBERT: 66,362,880 parameters
rank  4:    73,728 trainable (0.111%)
rank  8:   147,456 trainable (0.222%)
rank 16:   294,912 trainable (0.444%)
rank 64: 1,179,648 trainable (1.778%)
full fine-tune weights   253.2 MB  grads   253.2 MB  Adam   506.3 MB  total  1012.6 MB
LoRA r=8       weights   253.2 MB  grads     0.6 MB  Adam     1.1 MB  total   254.8 MB

layer  matrix   rank for 90% of ||ΔW||²  of 768
    0  q_lin                         240
    0  v_lin                         217
    0  ffn.lin1                      435
    3  q_lin                         198
    3  v_lin                         183
    3  ffn.lin1                      360
    5  q_lin                          99
    5  v_lin                          60
    5  ffn.lin1                       94

input                       T=1 P(pos)  T=2   T=5   T=10
Not bad at all.             0.999  0.974  0.810  0.673
I expected worse.           0.000  0.015  0.159  0.303
It works, I guess.          1.000  0.984  0.839  0.695
Could have been better.     0.001  0.037  0.213  0.342`,
        notes: [
          { t: "p", text: "On DistilBERT's query and value projections, LoRA trains 0.11% of parameters at rank 4 and 1.8% at rank 64. Accuracy against rank needs fine-tuning runs and is not executed here. The memory split is arithmetic: a full fp32 fine-tune with Adam needs 1,013 MB, and LoRA r=8 needs 255 MB. The weights cost the same in both. The saving is gradients and Adam state, which scale with trainable parameters only." },
          { t: "p", text: "The SST-2 fine-tune's real weight change is not low-rank in the lower layers. Reaching 90% of the update's energy needs 240 of 768 directions for layer 0's queries and 435 for its FFN. Only the top layer is compact (60–99). LoRA works because a low-rank update is enough to reach good task accuracy, not because full fine-tuning produces low-rank changes." },
          { t: "p", text: "At T=1 the teacher is almost certain on hedged inputs such as 'Not bad at all' (0.999) and 'I expected worse' (0.000). At T=5 those become 0.81 and 0.16, which tells a student these are weaker cases than an emphatic review. That graded information is what distillation transfers and hard labels discard. Comparing a LoRA model against a distilled student on latency needs two trained models and is not run here." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: LoRA that did not save the memory expected",
      body: [
        { t: "p", text: "**Symptom.** A team switched to LoRA to fit fine-tuning on a smaller GPU and still ran out of memory." },
        { t: "p", text: "**Mechanism.** LoRA cuts gradients and optimiser state, but the frozen weights and the activations remain. Long sequences made activations the binding constraint." },
        { t: "p", text: "**Fix.** Memory was profiled by component, and gradient checkpointing and a shorter maximum length were added alongside LoRA." }
      ] }
  ],

  takeaways: [
    "LoRA at rank 8 on BERT's query and value projections makes 296,450 of 109,483,778 parameters trainable — 0.271%.",
    "Training memory fell from 1751.7 MB to 441.5 MB, but the 437.9 MB of weights is unchanged — gradients and Adam state are what collapse.",
    "Adam state is twice the gradient size, so it is the largest term in a full fine-tune and removing it is most of the saving.",
    "The claim is not that weights are low-rank but that the change is: rank 16 keeps 69% of a real fine-tuning update, and only 20% of BERT's own query matrix.",
    "The real claim is that the fine-tuning UPDATE has low intrinsic rank, which predicts correctly that large adaptations need higher r.",
    "LoRA's update folds back into W, so a LoRA-tuned model has zero inference overhead; adapters and prefix tuning do not.",
    "Distillation temperature surfaces dark knowledge: at T=1 the teacher says cat 0.7163 and nothing else, at T=5 it says tiger 0.2427 and lion 0.2285 but car only 0.1205.",
    "The T² factor compensates for softmax gradients scaling as 1/T², keeping α meaningful as T changes.",
    "DistilBERT is 66,362,880 parameters against BERT's 109,482,240 — 60.6%, 6 layers instead of 12; its authors report about 97% of BERT's language understanding performance.",
    "PEFT cuts training cost; distillation cuts inference cost. They solve different problems and compose."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "LoRA cut training memory from 1751.7 MB to 441.5 MB. What actually shrank?",
      options: ["The model weights themselves", "Gradients and optimiser state", "The stored activations", "The training dataset"],
      answer: 1,
      why: "Gradients fell from 437.9 MB to 1.2 MB and Adam state from 875.9 MB to 2.4 MB. The weights must stay resident for the forward pass. Since Adam keeps two moments per trainable parameter, it is the largest term in a full fine-tune, and eliminating it is most of the saving — which is also why QLoRA quantises the frozen base, the one term LoRA cannot touch." },
    { stem: "What does LoRA's low-rank assumption actually claim?",
      options: ["That weight matrices are low-rank", "That the update ΔW is low-rank", "That attention maps are low-rank", "That gradients are sparse"],
      answer: 1,
      why: "A rank-64 copy keeps only 27% of a random matrix and 42.5% of BERT's query matrix, so 'weights are low-rank' is false. The change made by fine-tuning on one task is different: rank 16 kept 69% of it. Genuinely large adaptations, like a new language, need higher rank or full fine-tuning." },
    { stem: "Why does distillation raise the temperature of the teacher's outputs?",
      options: ["To regularise the student model", "To reveal structure among wrong answers", "To speed up the training process", "To match the student's capacity"],
      answer: 1,
      why: "At T=1 the teacher gives cat 0.7163 and everything else near zero, which is what a hard label already says. At T=5 it gives tiger 0.2427 and lion 0.2285 against car's 0.1205 — a similarity structure learned from millions of examples that a one-hot label cannot express. That is the dark knowledge being transferred." },
    { stem: "Your inference costs are too high. Does LoRA help?",
      options: ["Yes, it makes the model smaller", "No: it cuts training cost, not serving", "Yes, by reducing the context length", "Only when used with adapters"],
      answer: 1,
      why: "A LoRA-tuned model serves at exactly the base model's size and speed, because the update is merged into the existing weights. So PEFT solves training cost, not serving cost. For inference you need a smaller model, such as DistilBERT with 61% of BERT-base's parameters, or fewer bytes per parameter through quantisation." }
  ] },

  interview: { title: "Interview", sub: "Fine-tuning and compression", questions: [
    { level: "Core", q: "What is LoRA and why does it work?",
      strong: "A learned low-rank update to frozen weights; it works because the fine-tuning delta has low intrinsic rank.",
      answer: [{ t: "p", text: "You freeze the pretrained weights and learn an update expressed as the product of two thin matrices — W prime equals W plus B times A, where B is d by r and A is r by d with r much smaller than d. At rank 8 on BERT's query and value projections that's 296,450 trainable parameters out of about 109 million, 0.271%. The saving that matters is memory during training: I measured 1751.7 MB down to 441.5 MB, and the breakdown is instructive — the 437.9 MB of weights is unchanged, because the forward pass needs them, but gradients drop from 437.9 MB to 1.2 MB and Adam state from 875.9 MB to 2.4 MB, since both scale with trainable parameters. Adam keeping two moments per parameter makes it the largest term in a full fine-tune. On why it works, I'd be careful with the usual explanation. It isn't that weight matrices are low-rank — I checked, and the best rank-64 copy of BERT's query matrix keeps only 42.5% of it. The claim is about the *update*: adapting a model that already works to one downstream task requires far less change than learning the weights originally. I checked that too: on a BERT fine-tuned for sentiment, rank 16 kept 69% of the change to that matrix. It also predicts the failure mode — genuinely large adaptations like a new language need higher rank or full fine-tuning." }] },
    { level: "Core", q: "What is knowledge distillation and what is dark knowledge?",
      strong: "Training a student on the teacher's soft outputs; dark knowledge is the structure among the wrong answers.",
      answer: [{ t: "p", text: "You train a small student to match a large teacher's output distribution rather than just the hard labels, with a loss combining ordinary cross-entropy against the true label and a KL term against the teacher's softened predictions. Dark knowledge is what the soft targets carry that the labels don't. I measured it on a teacher whose logits were cat 4.0, tiger 2.5, lion 2.2, car minus 1, bus minus 3. At temperature 1 you get cat at 0.7163 and everything else essentially zero — that's just the label again. At temperature 5 you get cat 0.3275, tiger 0.2427, lion 0.2285, but car only 0.1205 and bus 0.0808. The teacher is now saying that a cat could plausibly be confused with a tiger or a lion but not a car, and that similarity structure was learned from millions of examples. It's a much richer training signal per example, which is why a student can reach close to teacher quality on far less data. One detail worth knowing: the loss multiplies the KL term by T squared, because gradients through a softmax at temperature T scale as one over T squared — without it, raising the temperature would silently shrink that term's contribution and your alpha would stop meaning what you set. DistilBERT is the canonical result: 6 layers instead of 12, 60.6% of the parameters, about 97% of GLUE." }] },
    { level: "Senior", q: "You need to adapt a 7B model to your domain with one GPU. What do you do?",
      strong: "QLoRA — quantise the frozen base to 4-bit and train LoRA adapters on top.",
      answer: [{ t: "p", text: "QLoRA, almost certainly. Work the memory arithmetic first: a 7B model in fp16 is 14 GB of weights, and full fine-tuning adds gradients at 14 GB plus Adam's two moments at 28 GB or more, so you're past 56 GB before storing a single activation — it doesn't fit. LoRA alone removes the gradient and optimiser terms, which is the bulk of it, but the frozen weights still sit there at 14 GB and LoRA can't touch them. QLoRA closes that gap by quantising the frozen base to 4-bit, taking the weights to about 3.5 GB, and training the adapters in higher precision on top. Now the whole thing fits comfortably on one 24 GB card with room for activations. Concretely I'd start at rank 16 targeting the query and value projections, since that's the well-trodden configuration, and raise the rank only if the adaptation turns out to be large — a genuinely new domain or language is exactly the case where the low-rank assumption gets strained. Learning rate an order of magnitude above a normal fine-tune, since you're training far fewer parameters. Gradient checkpointing if activations become the constraint. And I'd be clear about what this does and doesn't solve: QLoRA makes *training* fit on one card. The served model is still 7B, so if inference cost is also a problem I'd need distillation or quantisation at serving time, which is a separate decision." }] }
  ] }
});
