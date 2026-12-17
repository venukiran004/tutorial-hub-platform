"""Lesson 9.2 — Fine-Tuning an Encoder."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden('''
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
''')
SETUP = C.code("Data, tokeniser and a small pretrained BERT (executed)", '''
import time, numpy as np, torch, torch.nn.functional as F
from datasets import load_dataset
from transformers import AutoModel, AutoModelForSequenceClassification, AutoTokenizer, DataCollatorWithPadding
name = "google/bert_uncased_L-4_H-256_A-4"                      # 4 layers, 11 million parameters: trains on a laptop
tok = AutoTokenizer.from_pretrained(name)
ds = load_dataset("cornell-movie-review-data/rotten_tomatoes").map(lambda b: tok(b["text"], truncation=True, max_length=64), batched=True)
collate = DataCollatorWithPadding(tok)                          # pads each batch to its own longest sentence
def loader(split, size, shuffle=False, n=None, seed=0):
    d = ds[split].remove_columns("text"); d = d.shuffle(seed=seed).select(range(n)) if n else d
    return torch.utils.data.DataLoader(d, batch_size=size, shuffle=shuffle, collate_fn=collate)
m = AutoModelForSequenceClassification.from_pretrained(name, num_labels=2)
print({k: f"{sum(p.numel() for p in v.parameters()):,}" for k, v in (("body", m.bert), ("new head", m.classifier))})
b = next(iter(loader("train", 4))); print({k: tuple(v.shape) for k, v in b.items()})
''')
LOOP = C.code("A training loop you can read (executed)", '''
@torch.no_grad()
def accuracy(m, split):
    m.eval(); return sum((m(**b).logits.argmax(-1) == b["labels"]).sum().item() for b in loader(split, 128)) / len(ds[split])
def train(lr=1e-4, epochs=3, freeze=False, pretrained=True, warmup=.1, decay=1.0, n=None, seed=0, size=32, track=None):
    torch.manual_seed(seed)
    m = AutoModelForSequenceClassification.from_pretrained(name, num_labels=2)
    if not pretrained: m = AutoModelForSequenceClassification.from_config(m.config)
    if freeze: m.bert.requires_grad_(False)
    groups = [{"params": [p for p in m.classifier.parameters()], "lr": lr}]
    for k, layer in enumerate([m.bert.embeddings, *m.bert.encoder.layer, m.bert.pooler]):      # lower layers can get a smaller rate
        ps = [p for p in layer.parameters() if p.requires_grad]
        if ps: groups.append({"params": ps, "lr": lr * decay ** (len(m.bert.encoder.layer) + 1 - k)})
    opt = torch.optim.AdamW(groups, weight_decay=.01); dl = loader("train", size, True, n, seed); total = len(dl) * epochs; w = max(1, int(warmup * total))
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda i: min((i + 1) / w, (total - i) / max(1, total - w)))
    for ep in range(epochs):
        m.train()
        if freeze: m.bert.eval()
        for b in dl:
            loss = m(**b).loss; loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step(); sched.step(); opt.zero_grad()
        if track is not None: track.append((ep + 1, loss.item(), accuracy(m, "validation")))
    return m
t0 = time.time(); log = []; full = train(track=log); print([(e, round(v, 3)) for e, _, v in log], f"validation accuracy per epoch, {time.time() - t0:.0f} s")
print("test", round(accuracy(full, "test"), 3))
''')
WAYS = C.code("Four ways to use the same checkpoint (executed)", '''
runs = {"frozen body, new head": dict(freeze=True, lr=1e-3), "from scratch": dict(pretrained=False, lr=1e-4), "full fine-tuning": dict(lr=1e-4), "full, lower layers slower": dict(lr=2e-4, decay=.8)}
res = {}
for k, a in runs.items():
    v = [accuracy(train(seed=s, **a), "test") for s in range(3)]; res[k] = v; print(f"{k:26} test {np.mean(v):.3f} (from {min(v):.3f} to {max(v):.3f} over 3 seeds)")
''')
LR = C.code("The learning rate decides whether it works (executed)", '''
lrs = {}
for lr in (1e-5, 5e-5, 1e-4, 5e-4, 2e-3, 1e-2): lrs[lr] = accuracy(train(lr=lr, epochs=2), "validation"); print(f"lr {lr:.0e}  validation {lrs[lr]:.3f}")
''')
SIZE = C.code("How many labels are enough? (executed)", '''
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
sizes = []
for n in (50, 200, 1000, 4000, None):
    ep = max(3, round(400 * 32 / (n or 8530))) if n and n < 4000 else 3
    sub = ds["train"].shuffle(seed=0).select(range(n)) if n else ds["train"]
    v = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True); c = LogisticRegression(C=10, max_iter=2000).fit(v.fit_transform(sub["text"]), sub["label"])
    sizes.append((n or 8530, accuracy(train(n=n, epochs=min(ep, 30)), "test"), c.score(v.transform(ds["test"]["text"]), ds["test"]["label"]))); print(f"{sizes[-1][0]:5d} labels   BERT {sizes[-1][1]:.3f}   TF-IDF + logistic regression {sizes[-1][2]:.3f}")
''')
HEAD = C.code("The four heads, and the shapes they produce (executed)", '''
from transformers import AutoModelForQuestionAnswering, AutoModelForTokenClassification, AutoModelForMultipleChoice
e = tok("Who wrote it?", "Amy wrote the report.", return_tensors="pt")
print("sentence classification", tuple(AutoModelForSequenceClassification.from_pretrained(name, num_labels=3)(**e).logits.shape), "(batch, labels)")
print("token classification   ", tuple(AutoModelForTokenClassification.from_pretrained(name, num_labels=9)(**e).logits.shape), "(batch, tokens, labels)")
q = AutoModelForQuestionAnswering.from_pretrained(name)(**e); print("question answering     ", tuple(q.start_logits.shape), tuple(q.end_logits.shape), "start and end score per token")
print("multiple choice        ", tuple(AutoModelForMultipleChoice.from_pretrained(name)(**{k: v[None].repeat(1, 4, 1) for k, v in e.items()}).logits.shape), "(batch, choices)")
''')
TRAINER = C.code("The same run with the Trainer (executed)", '''
import tempfile
from transformers import EarlyStoppingCallback, Trainer, TrainingArguments, set_seed
set_seed(0)
args = TrainingArguments(output_dir=tempfile.mkdtemp(), learning_rate=1e-4, num_train_epochs=5, per_device_train_batch_size=32, per_device_eval_batch_size=128, warmup_steps=.1, weight_decay=.01,
                         eval_strategy="epoch", save_strategy="epoch", load_best_model_at_end=True, metric_for_best_model="accuracy", save_total_limit=1, report_to="none", logging_strategy="no", disable_tqdm=True)
tr = Trainer(model=AutoModelForSequenceClassification.from_pretrained(name, num_labels=2), args=args, train_dataset=ds["train"], eval_dataset=ds["validation"], data_collator=collate,
             compute_metrics=lambda p: {"accuracy": float((p.predictions.argmax(-1) == p.label_ids).mean())}, callbacks=[EarlyStoppingCallback(early_stopping_patience=2)])
import contextlib, io
with contextlib.redirect_stdout(io.StringIO()): tr.train()
hist = [(h["epoch"], round(h["eval_accuracy"], 3), round(h["eval_loss"], 3)) for h in tr.state.log_history if "eval_accuracy" in h]
print("epoch, validation accuracy, validation loss:", hist[:5]); print("best checkpoint on test:", round(tr.predict(ds["test"]).metrics["test_accuracy"], 3))
''')
C.data("plots", 'print(json.dumps({"lrs": [[k, v] for k, v in lrs.items()], "sizes": sizes, "hist": hist}))')
SOL = C.solution("solution.py", '''
from sklearn.metrics import confusion_matrix
@torch.no_grad()
def probs(m, split): m.eval(); return torch.cat([m(**b).logits.softmax(-1)[:, 1] for b in loader(split, 128)]).numpy()
y = np.array(ds["test"]["label"]); P = [probs(train(seed=s), "test") for s in range(3)]
for s, p in enumerate(P): print(f"seed {s}: accuracy {np.mean((p > .5) == y):.3f}")
avg = np.mean(P, 0); print(f"average of the three: {np.mean((avg > .5) == y):.3f}; the seeds disagree on {np.mean(np.std([p > .5 for p in P], 0) > 0):.1%} of reviews")
def ece(p, bins=10):
    conf = np.maximum(p, 1 - p); ok = (p > .5) == y; e = 0
    for lo in np.linspace(.5, 1, bins + 1)[:-1]: k = (conf > lo) & (conf <= lo + .5 / bins); e += k.mean() * abs(ok[k].mean() - conf[k].mean()) if k.any() else 0
    return e
print(f"calibration error: one model {ece(P[0]):.3f}, the average {ece(avg):.3f}")
wrong = np.where((avg > .5) != y)[0]; wrong = wrong[np.argsort(-np.abs(avg[wrong] - .5))]
for i in wrong[:3]: print(f"P(positive) {avg[i]:.2f}, label {'positive' if y[i] else 'negative'}: {ds['test'][int(i)]['text'][:110]}")
''', ["The average of three seeds gets 0.811, above each of them (0.794 to 0.806), and the seeds disagree on 12.6% of the reviews. Averaging costs three times the compute at prediction time. The gain is about half a point over the best seed, less than the sampling error of a 1,066-review test set, so call it *promising*, not proven.", "Both calibration errors mean overconfidence: with 0.078, confidence and accuracy differ by about 8 points on average. The errors made with 0.98 confidence are worth reading: *an encouraging effort from mccrudden* is labelled negative, and most people would disagree with the label. Some of the remaining error is in the data, and no model can fix that."])
C.run(timeout=14000)
D = C["plots"]
import math
lrp = [(math.log10(a), b) for a, b in D["lrs"]]; bert = [(math.log10(a), b) for a, b, _ in D["sizes"]]; tf = [(math.log10(a), c) for a, _, c in D["sizes"]]
lrplot = PLOT("The learning rate", "Validation accuracy after two epochs, one run per rate.", [
    {"label": "too small", "series": [S(lrp[:3], "accent", label="BERT", dots=True)], "hlines": [{"y": .5, "tone": "muted", "label": "guessing"}], "note": "**From 1e-5 to 1e-4** the result climbs. At 1e-5 nothing breaks; two epochs at such small steps only reach 0.718."},
    {"label": "too large", "series": [S(lrp, "accent", label="BERT", dots=True)], "hlines": [{"y": .5, "tone": "muted", "label": "guessing"}], "note": "**At 2e-3 and above** the accuracy is exactly 0.500: the model gives the same answer for every review. The first large steps destroyed the pretrained weights, and nothing recovered them."}],
    xlim=[-5.2, -1.8], ylim=[.45, .95], xlabel="learning rate, as a power of ten (-4 is 0.0001)", ylabel="validation accuracy", hint="Two steps")
szplot = PLOT("How many labels?", "Test accuracy, one run per size.", [
    {"label": "TF-IDF", "series": [S(tf, "warn", label="TF-IDF + logistic regression", dots=True)], "note": "**The classical model** starts near guessing with 50 labels and keeps rising to 0.791."},
    {"label": "fine-tuned BERT", "series": [S(tf, "warn", label="TF-IDF + logistic regression", dots=True), S(bert, "accent", label="fine-tuned BERT", dots=True)], "note": "**BERT** is ahead at every size. The gap is widest at 200 labels, 0.689 against 0.601, and shrinks to 1.5 points with all 8,530."}],
    xlim=[1.5, 4.1], ylim=[.5, .98], xlabel="labelled reviews, as a power of ten (2 is 100, 3 is 1,000)", ylabel="test accuracy", hint="Two steps")
blocks = [
    H2("01", "what", "What fine-tuning changes"),
    P("A pretrained encoder turns tokens into vectors that already carry a lot about language. Fine-tuning adds a small new layer, the **head**, and continues training on your labels, with small steps so that the pretrained knowledge survives."), SETUP,
    P("The body has 11,170,560 weights and the new head **514**: 256 × 2 weights and 2 biases. Only those 514 start at random. The second line shows what goes in: four reviews, padded to the longest one in this batch, with a mask that says which positions are real."),
    MATH(r"\mathcal{L} = -\log \operatorname{softmax}(W\,h_{\text{[CLS]}} + b)_y", "One vector per text goes into the head. Its error flows back through all four layers, so the body learns to put what the task needs into that vector."),
    H2("02", "loop", "The loop"), LOOP,
    TABLE(["Line", "What it does", "Without it"], [
        ["`LambdaLR` with `warmup`", "raises the rate over the first 10% of steps, then lowers it to zero", "large steps while the new head is still random"],
        ["`clip_grad_norm_`", "limits the length of the gradient to 1", "one odd batch can cause a huge step"],
        ["`weight_decay`", "pulls the weights gently towards zero", "a little more overfitting"],
        ["`m.eval()` in `accuracy`", "switches dropout off", "a random, lower score"],
        ["`DataCollatorWithPadding`", "pads per batch, not to a fixed 64", "the same result, slower"]]),
    P("Three epochs took 320 s on a CPU. Nearly everything is learnt in the first two: 0.741, 0.791, 0.792."),
    H2("03", "ways", "Frozen, from scratch, or everything"), WAYS,
    P("Three findings. **Frozen body:** 0.673. The `[CLS]` vector of this checkpoint was not made for sentiment, and 514 weights cannot repair that. TF-IDF, further down, gets 0.791, so freezing is no safe default. **From scratch:** 0.773, so pretraining is worth about 3 points here. **Slower lower layers:** 0.800 against 0.801. The trick changes nothing in this setting."),
    CALLOUT("insight", "How large must a difference be?", "The test set has 1,066 reviews. At 80% accuracy the standard error is √(0.8 × 0.2 / 1066), about 1.2 points, and another seed moves the result by up to 1.2 points as well. Differences of a point or less on this test set mean nothing."),
    H2("04", "lr", "The learning rate"), LR, lrplot,
    P("This is the setting to tune first. For full fine-tuning, values between 1e-5 and 1e-4 are the usual range; this small model likes the upper end, and large models usually want less. A model that always gives the same class is the typical sign of a rate that is too high."),
    H2("05", "labels", "How many labels do you need?"), SIZE, szplot,
    P("The small sets got more epochs, up to 30, so that the number of steps stays comparable. Two conclusions. With 50 labels neither model is usable. And with all the labels, a model that trains in seconds comes within 1.5 points of this BERT, which is inside the noise. A larger encoder would widen the gap; measure whether you need it before you pay for it."),
    H2("06", "heads", "Four heads"), HEAD,
    P("The body is the same each time. The task decides which vectors the head reads: one per text, one per token, or one per choice. Question answering gives two scores for each token, one for *the answer starts here* and one for *it ends here*. The model class also decides the loss."),
    H2("07", "trainer", "The same with the Trainer"), TRAINER,
    P("The `Trainer` brings saving, early stopping, mixed precision and several GPUs. It also shows something worth knowing. The validation **loss** is lowest after epoch 2 (0.450) and then rises to 0.638, while the **accuracy** stays between 0.784 and 0.793. The model is getting more and more sure of its mistakes. If you only need the label, choose by accuracy. If you use the probability, choose by loss."),
    P("The chosen checkpoint gets 0.817 on the test set. That is one run and one seed. It sits above our loop's 0.794 to 0.806, and the settings are nearly the same, so most of that difference is probably luck."),
    CALLOUT("trap", "A forgotten argument that gives no error", "`from_pretrained(name)` without `num_labels` builds a head with two outputs, whatever your data has. With five classes the loss raises an error, which is lucky. If the *names* in `id2label` are in another order than your label numbers, nothing fails: training runs, accuracy looks right, and the service shows the wrong names. Set `num_labels`, `id2label` and `label2id`, and check three predictions by eye."),
    TABLE(["Symptom", "Likely cause", "First thing to try"], [
        ["always the same class", "rate too high", "divide it by ten"],
        ["loss hardly moves", "rate too low, or the body is frozen", "print which weights have `requires_grad`"],
        ["training good, validation poor", "overfitting", "fewer epochs, more labels"],
        ["good in training, poor in use", "other tokeniser or other cleaning", "compare the token ids on both sides"],
        ["result changes with every run", "small data, seed noise", "report several seeds"]]),
    EX("Three seeds and an honest error analysis", "advanced", 35, [
        "Train three seeds. (a) Compare each with the average of their probabilities. (b) Compute the calibration error. (c) Read the mistakes made with the highest confidence."],
       ["State how often the seeds disagree", "Say whether the average is a proven improvement", "Find at least one questionable label"],
       "Average the probabilities, not the labels. With three models there are few distinct votes.", SOL),
    CALLOUT("scenario", "The model that said *billing*", "A support team fine-tunes a model with a rate copied from an article about another architecture. Accuracy is 61%, which looks like a weak start, and they collect more labels for a month. Then somebody prints the confusion matrix: every ticket is *billing*, and 61% of the tickets are. One run at a tenth of the rate fixes it. Since then, the first line of every report is the share of the most common class."),
]
L = lesson("9.2",
    lede="**Fine-tuning is a short training loop with one setting that can ruin it.** Write the loop, break it with the learning rate, measure what pretraining is worth, and find out how many labels you need.",
    objectives=["Write a complete fine-tuning loop", "Compare freezing, full training and training from scratch", "Recognise a learning rate that is too high", "Judge whether a difference is larger than the noise", "Choose the head and the stopping rule for a task"],
    prerequisites=["2.10", "5.1", "9.1"], blocks=blocks,
    takeaways=["Only the head starts at random; the body needs small steps.", "Tune the learning rate first.", "One class for every input is the mark of a rate that is too high.", "A frozen body can lose to TF-IDF.", "Always run a classical baseline on the same split.", "Report several seeds and the size of the test set.", "Accuracy can stay level while the confidence gets worse.", "Read the mistakes; some of them are wrong labels."],
    quiz=[Q("After raising the rate to 2e-3, validation accuracy is exactly 0.500 on balanced data. What happened?", ["The validation set was shuffled between the epochs", "The model now gives one class for every input", "The head needs more epochs before it can learn", "The tokeniser cut the reviews at the wrong length"], 1, "Exactly half right on balanced data means a constant answer. The large steps destroyed the pretrained weights."),
          Q("Model A gets 0.801 and model B 0.806 on 1,066 reviews, one seed each. What can you say?", ["B is better, because its measured accuracy is the higher one", "A is better, because a lower score overfits less", "The difference is smaller than the noise of the test", "Both models make the same mistakes on these reviews"], 2, "The standard error alone is about 1.2 points, and seeds add more. Half a point says nothing."),
          Q("Validation accuracy stays at 0.79 while validation loss rises from 0.45 to 0.64. What does it mean?", ["The wrong answers are given with more confidence", "The learning rate has become much too small by now", "The validation set has changed between two epochs", "The accuracy has been computed with dropout active"], 0, "Accuracy only counts which side of the cut-off a prediction is on. The loss also counts how sure the model was."),
          Q("You have 8,530 labels and TF-IDF is 1.5 points behind a small BERT. What is a sensible next step?", ["Use BERT, because newer models are always preferable", "Drop both models and write a prompt for a large one", "Freeze the body of the BERT model to close this small gap", "Decide whether a larger gain is needed, then test for it"], 3, "The gap is within the noise, and the classical model is cheaper to run. A larger encoder is worth a test if the product needs more accuracy.")],
    interview=[IQ("Beginner", "What happens when you fine-tune BERT for classification?", "Body, new head, small learning rate.", "I keep the pretrained encoder, add a linear layer on the vector of the first token, and train everything on my labels with a small learning rate for a few epochs. The head starts at random, and the encoder only needs to shift a little.", "**Likely follow-up:** *Why a small rate?* Large steps wipe out the pretrained weights. **Misconception:** that freezing the encoder is the safe choice. Here it cost 13 points."),
               IQ("Intermediate", "Why use warmup?", "The random head, and Adam's early estimates.", "At the start the head is random, so its gradients are large and say little. Adam's running averages are also based on few steps. A rate that rises over the first few percent of steps keeps that phase from damaging the encoder. After that I let the rate fall to zero.", "**Likely follow-up:** *How long?* Often 5 to 10% of the steps."),
               IQ("Advanced", "How do you decide between a fine-tuned encoder and a classical model?", "Same split, several seeds, cost of running.", "I run both on the same split, with several seeds for the encoder, and compare the gap with the error of the test set. Then I add latency, hardware and upkeep. If the gap is inside the noise I take the simple model, and keep the encoder for tasks where word order or meaning matters.", "**Likely follow-up:** *When does the encoder clearly win?* With few labels, with paraphrases, and on token-level tasks."),
               IQ("Expert", "Accuracy is fine, but the product team says the probabilities are useless. What do you do?", "Calibration, choice of checkpoint, temperature scaling.", "I plot confidence against accuracy on validation data. Fine-tuned models are often overconfident, and training past the lowest validation loss makes it worse. I choose the checkpoint by loss, fit a temperature on held-out data, and check the calibration again for each important group. Averaging seeds helps too, at a higher cost.", "**Likely follow-up:** *Does temperature scaling change the accuracy?* No. It keeps the order of the classes and only changes how sure the model sounds.")])
emit(L, "courses/nlp/lessons/09_training/9.2.js", "Fine-Tuning an Encoder")
