"""Lesson 9.1 — Pretraining: Objectives, Data and What It Buys."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
OBJ = C.code("One sentence, three training tasks (executed)", '''
import torch
s = "the bank raised its interest rate on friday".split()
print("causal (GPT)      ", [(" ".join(s[:i]), s[i]) for i in (1, 4, 7)], "... every position is a question")
hide = {2, 5}
print("masked (BERT)     ", " ".join("[MASK]" if i in hide else w for i, w in enumerate(s)), " ->", [s[i] for i in sorted(hide)])
print("span corrupted (T5)", "the bank <X> interest rate <Y> friday", " -> <X> raised its <Y> on <Z>")
''')
MASK = C.code("BERT's masking rule, implemented and counted (executed)", '''
def mask_tokens(ids, mask_id, vocab, special, p=.15, g=None):
    labels, out = ids.clone(), ids.clone()
    chosen = (torch.rand(ids.shape, generator=g) < p) & ~special
    labels[~chosen] = -100                                      # cross_entropy ignores -100
    r = torch.rand(ids.shape, generator=g)
    out[chosen & (r < .8)] = mask_id                            # 80%: the mask token
    swap = chosen & (r >= .8) & (r < .9)                        # 10%: a random token
    out[swap] = torch.randint(0, vocab, ids.shape, generator=g)[swap]
    return out, labels                                          # 10%: left as it was, but still predicted
g = torch.Generator().manual_seed(0); ids = torch.randint(10, 8000, (2000, 64), generator=g)
out, lab = mask_tokens(ids, 4, 8000, torch.zeros_like(ids, dtype=torch.bool), g=g); c = lab != -100
print(f"chosen {c.float().mean():.3f} of tokens; of those: masked {(out[c] == 4).float().mean():.3f}, unchanged {(out[c] == ids[c]).float().mean():.3f}, random {((out[c] != ids[c]) & (out[c] != 4)).float().mean():.3f}")
''')
SOL = C.solution("solution.py", '''
import random
def corrupt(ids, p=.15, mean=3, rng=random):
    """T5: replace spans by sentinels <0>, <1>, ... and put the hidden words into the target."""
    n = len(ids); hidden = set()
    while len(hidden) < round(n * p):
        a = rng.randrange(n); hidden.update(range(a, min(n, a + mean, a + round(n * p) - len(hidden))))
    x, y, s = [], [], 0
    for i, t in enumerate(ids):
        if i in hidden:
            if i - 1 not in hidden or i == 0: x.append(f"<{s}>"); y.append(f"<{s}>"); s += 1
            y.append(t)
        else: x.append(t)
    return x, y + [f"<{s}>"]
def restore(x, y):
    parts, key = {}, None
    for t in y:
        if t.startswith("<"): key = t; parts[key] = []
        else: parts[key].append(t)
    return [w for t in x for w in (parts[t] if t.startswith("<") else [t])]
def whole_word(pieces, p, rng):                                 # hide all pieces of a word, or none
    words = []
    for i, t in enumerate(pieces): words[-1].append(i) if t.startswith("##") else words.append([i])
    hide = {i for w in words if rng.random() < p for i in w}; return ["[MASK]" if i in hide else t for i, t in enumerate(pieces)]
rng = random.Random(1); s = "the central bank raised its interest rate on friday because prices had risen faster than anybody expected last year".split()
x, y = corrupt(s, rng=rng); print("input ", " ".join(x)); print("target", " ".join(y))
ok = all(restore(*corrupt(d, rng=rng)) == d for d in ([f"w{i}" for i in range(rng.randrange(8, 200))] for _ in range(2000))); print("2,000 random texts restored exactly:", ok)
L = [corrupt([str(i) for i in range(512)], rng=rng) for _ in range(200)]; print("512 words: input", round(sum(len(a) for a, _ in L) / 200), " target", round(sum(len(b) for _, b in L) / 200))
pieces = "the un ##believ ##able goal by wolf ##sburg".split(); print(" ".join(whole_word(pieces, .4, random.Random(8))))
''', ["The test that matters is the third line: put the target back into the input, and 2,000 random texts come out exactly as they went in. Such a round trip finds nearly every mistake in data preparation. For 512 words the encoder reads 459 and the decoder writes only 102, so T5 pretraining is cheaper than rebuilding the whole text.", "The last line shows whole-word masking: a word is hidden with all its pieces or not at all. If only `##believ` were hidden, the pieces on both sides would give the answer away, and the model would learn spelling instead of meaning."])
C.run()
# The programs below train a model. They were not run for this lesson, so they carry no output.
DATA = {"t": "code", "lang": "python", "title": "1. Clean the text and train a tokeniser (not run here)", "code": '''import hashlib, re, time, numpy as np
from datasets import load_dataset
from tokenizers import Tokenizer, models, normalizers, pre_tokenizers, trainers
ds = load_dataset("fancyzhx/ag_news"); raw = ds["train"]["text"]
seen, text, why = set(), [], {"duplicate": 0, "too short": 0, "markup": 0}
for t in raw:                                                   # the same filters real pipelines start with
    key = hashlib.md5(re.sub(r"\\W+", " ", t.lower()).encode()).digest()
    if key in seen: why["duplicate"] += 1; continue
    seen.add(key)
    if len(t.split()) < 10: why["too short"] += 1; continue
    if t.count("&lt;") + t.count("href") > 2: why["markup"] += 1; continue
    text.append(t)
print(f"{len(raw):,} documents in, {len(text):,} kept; removed {why}")
tok = Tokenizer(models.WordPiece(unk_token="[UNK]")); tok.normalizer = normalizers.BertNormalizer(); tok.pre_tokenizer = pre_tokenizers.BertPreTokenizer()
tok.train_from_iterator(text, trainers.WordPieceTrainer(vocab_size=8000, special_tokens=["[PAD]", "[UNK]", "[CLS]", "[SEP]", "[MASK]"], show_progress=False))
print(tok.encode("The central bank raised interest rates unexpectedly").tokens)
L = 48
def encode(ts):
    out = np.zeros((len(ts), L), np.int64)
    for i, e in enumerate(tok.encode_batch(list(ts))): v = [2] + e.ids[:L - 2] + [3]; out[i, :len(v)] = v
    return torch.tensor(out)
corpus = encode(text); print("corpus", tuple(corpus.shape), f" {int((corpus > 4).sum()):,} tokens")'''}
PRE = {"t": "code", "lang": "python", "title": "2. Pretrain a small BERT (not run here)", "code": '''from transformers import BertConfig, BertForMaskedLM, BertForSequenceClassification
cfg = BertConfig(vocab_size=8000, hidden_size=128, num_hidden_layers=2, num_attention_heads=4, intermediate_size=512, max_position_embeddings=L, num_labels=4)
torch.manual_seed(0); lm = BertForMaskedLM(cfg); held, pool = corpus[:1000], corpus[1000:]
g = torch.Generator().manual_seed(1); hx, hy = mask_tokens(held, 4, 8000, held < 5, g=g)
opt = torch.optim.AdamW(lm.parameters(), lr=1e-3, weight_decay=.01); steps, log, t0 = 6000, [], time.time()
sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda i: min((i + 1) / 300, (steps - i) / (steps - 300)))
for i in range(steps):
    b = pool[torch.randint(0, len(pool), (64,), generator=g)]; b = b[:, :int((b > 0).sum(1).max())]
    x, y = mask_tokens(b, 4, 8000, b < 5, g=g); loss = lm(x, attention_mask=(b > 0).long(), labels=y).loss
    opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    if i in (0, 99, 499) or (i + 1) % 1000 == 0:
        lm.eval()
        with torch.no_grad(): o = lm(hx, attention_mask=(held > 0).long(), labels=hy)
        acc = (o.logits.argmax(-1) == hy)[hy != -100].float().mean().item(); log.append((i + 1, o.loss.item(), acc)); lm.train()
        print(f"step {i + 1:5d}  held-out loss {o.loss.item():.3f}  hidden words guessed {acc:.3f}")
print(f"{sum(p.numel() for p in lm.parameters()):,} parameters, {(time.time() - t0) / 60:.0f} minutes on a CPU")'''}
FILL = {"t": "code", "lang": "python", "title": "3. Ask it to fill gaps (not run here)", "code": '''lm.eval()
for t in ("oil [MASK] rose to a record high on monday", "the [MASK] won the world series", "microsoft released a new [MASK] for windows", "the prime [MASK] met leaders in iraq"):
    x = encode([t]); k = (x[0] == 4).nonzero()[0, 0]
    with torch.no_grad(): p = lm(x, attention_mask=(x > 0).long()).logits[0, k].softmax(-1).topk(4)
    print(f"{t:46}", [(tok.id_to_token(i), round(v, 2)) for v, i in zip(p.values.tolist(), p.indices.tolist())])'''}
USE = {"t": "code", "lang": "python", "title": "4. Fine-tune with and without pretraining (not run here)", "code": '''import copy
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
tx, ty = encode(ds["test"]["text"][:3000]), torch.tensor(ds["test"]["label"][:3000]); body = {k: v for k, v in lm.state_dict().items() if k.startswith("bert.")}
def finetune(n, pretrained, seed):
    torch.manual_seed(seed); m = BertForSequenceClassification(cfg)
    if pretrained: m.load_state_dict(body, strict=False)
    ix = np.random.default_rng(seed).choice(len(raw), n, replace=False); x, y = encode([raw[i] for i in ix]), torch.tensor([ds["train"]["label"][i] for i in map(int, ix)] if n < 300 else np.array(ds["train"]["label"])[ix])
    steps = 400; opt = torch.optim.AdamW(m.parameters(), lr=5e-4); m.train()
    for i in range(steps):
        for grp in opt.param_groups: grp["lr"] = 5e-4 * min((i + 1) / 40, (steps - i) / steps)
        b = torch.randint(0, n, (32,)); loss = m(x[b], attention_mask=(x[b] > 0).long(), labels=y[b]).loss; opt.zero_grad(); loss.backward(); opt.step()
    m.eval()
    with torch.no_grad(): return (m(tx, attention_mask=(tx > 0).long()).logits.argmax(-1) == ty).float().mean().item(), ix
table = []
for n in (40, 200, 1000, 5000):
    r = {}
    for name, pre in (("pretrained", True), ("from scratch", False)): r[name] = [finetune(n, pre, s)[0] for s in range(3)]
    base = []
    for s in range(3):
        ix = np.random.default_rng(s).choice(len(raw), n, replace=False); v = TfidfVectorizer(sublinear_tf=True)
        c = LogisticRegression(C=10, max_iter=1000).fit(v.fit_transform([raw[i] for i in ix]), np.array(ds["train"]["label"])[ix]); base.append(c.score(v.transform(ds["test"]["text"][:3000]), ty.numpy()))
    table.append([n, np.mean(r["pretrained"]), np.mean(r["from scratch"]), np.mean(base)])
    print(f"{n:5d} labels: " + "   ".join(f"{k} {np.mean(v):.3f} ({min(v):.3f}-{max(v):.3f})" for k, v in {**r, "TF-IDF": base}.items()))'''}
W = "the bank raised its interest rate on friday".split()
def fr(lab, see, tgt, good, note): return {"label": lab, "note": note, "rowLabels": ["sees", "predicts"], "colLabels": [str(i + 1) for i in range(8)], "cells": [see, tgt], "good": [[1, i] for i in good], "cur": [], "dim": []}
tasks = GRID("What counts for the loss", "Eight words. Green: the positions where the model has to predict something.", [
    fr("causal", W, W[1:] + ["end"], range(8), "**Causal (GPT).** Each position sees itself and everything to its left, and predicts the **next** word. All eight positions give a training signal."),
    fr("choose", W, ["", "", "?", "", "", "?", "", ""], [2, 5], "**Masked (BERT), step 1.** Choose about 15% of the positions. Here they are 3 and 6."),
    fr("mask", ["the", "bank", "[MASK]", "its", "interest", "[MASK]", "on", "friday"], ["", "", "raised", "", "", "rate", "", ""], [2, 5], "**Step 2.** Hide them. The model sees the words on **both sides** and predicts only the hidden ones. Two of eight positions give a signal."),
    fr("80-10-10", ["the", "bank", "[MASK]", "its", "interest", "piano", "on", "friday"], ["", "", "raised", "", "", "rate", "", ""], [2, 5], "**Step 3.** Of the chosen positions, 10% get a random word, here *piano*, and 10% stay as they are. The model cannot rely on seeing a mask, and in later use there are no masks."),
    fr("spans", ["the", "bank", "<X>", "interest", "rate", "<Y>", "friday", ""], ["<X>", "raised", "its", "<Y>", "on", "<Z>", "", ""], range(6), "**Span corruption (T5).** Whole spans are replaced by markers. The decoder writes the missing words, and only those. The two rows have different lengths and are no longer aligned.")], hint="Five steps")
blocks = [
    H2("01", "why", "Labels from nothing"),
    P("Labels are expensive, text is not. **Pretraining** hides a part of a text and asks the model to guess it. The text itself is the answer, so billions of examples cost nothing to label. To guess well, the model has to learn spelling, grammar, meaning and some facts."), OBJ, tasks,
    TABLE(["Objective", "Model family", "Sees", "Good for"], [
        ["causal", "GPT, Llama", "the left side", "writing text, and tasks given as a prompt"],
        ["masked", "BERT, RoBERTa", "both sides", "classifying, tagging, searching"],
        ["span corruption", "T5", "both sides in the encoder", "text in, text out: summaries, translation"],
        ["replaced words (ELECTRA)", "ELECTRA", "both sides", "like BERT; each position gives a signal"]]),
    H2("02", "maths", "The loss"),
    MATH(r"\mathcal{L}_{\text{causal}} = -\frac{1}{T}\sum_{t=1}^{T} \log p(x_t \mid x_{<t}) \qquad \mathcal{L}_{\text{masked}} = -\frac{1}{|M|}\sum_{i \in M} \log p(x_i \mid \tilde{x})", "M is the set of chosen positions and x̃ is the text after masking. Both are the cross-entropy you know from classification, with one class per token of the vocabulary."),
    P("This gives you a number to check at the first step. A model that knows nothing gives each of the V tokens the same probability, so its loss is ln V. With 8,000 tokens that is **8.99**. A new model should start near this value. Far above it, the starting weights are wrong; far below, the answer is visible in the input."),
    P("**Perplexity** is e to the power of the loss. A perplexity of 20 means that the model is as unsure as if it had to choose among 20 equally likely tokens. Compare it only between models with the *same* tokeniser and the *same* objective. A masked model sees both sides, so its number says nothing against that of a causal one."),
    H2("03", "mask", "Masking in code"), MASK,
    P("The counts agree with the rule: 15% chosen, and of those about 80%, 10% and 10%. Two details matter. The label is −100 everywhere else, so those positions do not count. And padding, `[CLS]` and `[SEP]` are excluded through `special`."),
    CALLOUT("trap", "Predicting what it can see", "If the labels are set for **all** positions, the model is paid for copying visible words. The loss falls quickly to a beautiful value and the model has learnt almost nothing. The same happens to a causal model without its mask. If a loss looks too good, count how many positions have a label, and check that none of them shows its answer. The unchanged 10% are the one exception, and they are there on purpose."),
    H2("04", "data", "The data decides"),
    P("Pretraining reads far more text than anybody can check by hand, so the filters are part of the model. A usual order:"),
    TABLE(["Step", "Why"], [
        ["remove exact and near duplicates", "repeated text is learnt by heart, and it can leak into the test"],
        ["filter by language and quality", "menus, spam and broken markup teach nothing useful"],
        ["remove personal data", "models can repeat what they have read"],
        ["remove the test sets of your benchmarks", "otherwise the score measures memory"],
        ["mix the sources on purpose", "the share of code, books and web pages shapes the skills"],
        ["train the tokeniser on the cleaned text", "its vocabulary should fit the data you keep"]]),
    P("How large should the model be for the data? Lesson 5.4 covers the scaling laws. The short version: for a given budget, the number of tokens should grow with the number of parameters."),
    H2("05", "program", "A complete pretraining program"),
    P("The next four blocks are one program: clean 120,000 news items, train a tokeniser, pretrain a BERT with two layers and 1.45 million parameters, and compare it with the same model without pretraining. **It was not run for this lesson, so no results are shown.** Plan for more than an hour on a CPU, or reduce `steps`. Write down your guess for each question in the table first."), DATA, PRE, FILL, USE,
    TABLE(["Question", "Where to look"], [
        ["Does the loss start near 8.99?", "the first line of step 2"],
        ["How often is a hidden word guessed after the last step?", "the last line of step 2"],
        ["Are the top four words at least the right *kind* of word?", "step 3"],
        ["With how many labels is pretraining worth most?", "step 4: compare the two models in each line"],
        ["Does the small BERT beat TF-IDF at all?", "step 4, last column; topics are easy for word counts"]]),
    H2("06", "worth", "What pretraining buys"),
    P("For a measured answer, look at the next lesson. It fine-tunes the same small BERT with and without its pretrained weights on 8,530 reviews. Three seeds give 0.801 with pretraining and 0.773 without. That is a real but modest gain, with many labels. As a rule, the gain is largest when labels are few."),
    TABLE(["Your situation", "What to do"], [
        ["normal text in a common language", "take a pretrained model and fine-tune it"],
        ["special text: law, medicine, logs", "continue pretraining on your own unlabelled text, then fine-tune"],
        ["a language or alphabet that no tokeniser covers", "a new tokeniser, and pretraining from the start"],
        ["not enough data or money for the line above", "a multilingual model, with added tokens"]]),
    P("The second line is called **domain-adaptive pretraining**. It uses the masking function from above with a small learning rate. Keep some general text in the mix and test on it too, because the model can forget what it knew."),
    EX("Span corruption and whole-word masking", "advanced", 35, [
        "Write (a) a function that turns a list of words into T5's input and target, (b) a function that restores the text from both, and (c) whole-word masking for WordPiece tokens. No model is needed."],
       ["Hide 15% of the words in spans of up to 3", "Prove with 2,000 random texts that nothing is lost", "Compare the lengths of input and target for 512 words"],
       "Mark the hidden positions first. Then walk through the text once and open a new marker whenever a hidden span begins. In the T5 vocabulary the markers are called `<extra_id_0>`, `<extra_id_1>` and so on.", SOL),
    CALLOUT("scenario", "The loss that was too good", "A team pretrains a model on its support tickets. After an hour the loss is 0.2, far better than in any paper, and they celebrate. The fine-tuned model is no better than one with random weights. A colleague prints one batch: the labels are a copy of the input, with no −100 anywhere. The model had learnt to copy. Since then a test counts the labelled positions in each batch and stops the run if they are not close to 15%."),
]
LES = lesson("9.1",
    lede="**The text is its own label.** Compare the three ways to hide a part of it, write BERT's masking rule and test it, learn which loss to expect at the first step, and decide when pretraining is worth it.",
    objectives=["Compare causal, masked and span objectives", "Implement BERT's masking rule and verify it", "Check a first loss against ln V", "Name the filters that pretraining data needs", "Decide between using, adapting and pretraining a model"],
    prerequisites=["4.8", "5.1", "5.4"], blocks=blocks,
    takeaways=["Pretraining hides part of a text and predicts it.", "Causal models see the left side; masked models see both.", "BERT chooses 15%, then masks, swaps or keeps them 80-10-10.", "An untrained model has a loss near ln V.", "A loss that is too good usually means a visible answer.", "Compare perplexity only with the same tokeniser and objective.", "Duplicates and test data must leave the corpus.", "Adapting a pretrained model is far cheaper than starting again."],
    quiz=[Q("A new model with 8,000 tokens shows a loss of 1.2 at the very first step. What do you suspect?", ["The learning rate has been set much too low", "The right answer can be seen in the input", "The vocabulary is too small for this corpus", "The batch holds too many different documents"], 1, "Without knowledge the loss is about ln 8000 = 8.99. A far lower value before any training means that the answer leaks."),
          Q("Why does BERT leave 10% of the chosen tokens unchanged?", ["To save the time that masking those tokens would take", "To keep the length of the text the same as it was before", "So that it also learns to represent visible words well", "Because rare words cannot be replaced by the mask token"], 2, "In later use there are no masks. The model has to build a good vector for a word it can see, and cannot know which words are being tested."),
          Q("Model A, causal, has perplexity 25. Model B, masked, has 6. Which is better?", ["They cannot be compared by these two numbers", "B, because it is less unsure about the words", "A, because a causal model has the harder task", "B, as long as both were tested on the same text"], 0, "B sees the words on both sides of the gap, so its task is easier. Different tokenisers would also make the numbers incomparable."),
          Q("You have 2 million unlabelled medical reports and 800 labelled ones. What is a good plan?", ["Pretrain a new model from nothing on the 800 reports", "Fine-tune on the reports without using any labels at all", "Label all the 2 million reports before any training starts", "Continue pretraining on the reports, then fine-tune"], 3, "The general model already knows the language. Further masked training on your text teaches the vocabulary of the field, and the 800 labels then go further.")],
    interview=[IQ("Beginner", "What does *self-supervised* mean?", "Labels come from the data.", "The training signal is taken from the data itself. A word is hidden or comes next, and the model has to predict it. Nobody labels anything, so huge amounts of text can be used.", "**Likely follow-up:** *Is it unsupervised?* The learning step is ordinary classification; only the labels are free."),
               IQ("Intermediate", "Why is BERT poor at writing text and GPT good at it?", "Objective and mask.", "BERT was trained to fill gaps with both sides visible. When writing, there is no right side. GPT was trained for exactly the writing situation: predict the next token from the left. BERT's view of both sides is an advantage for classifying and tagging.", "**Likely follow-up:** *Can GPT classify?* Yes, through a prompt or a head on the last token. **Misconception:** that the layers are very different. The main difference is the mask and the objective."),
               IQ("Advanced", "How did RoBERTa improve on BERT without a new architecture?", "Training choices matter.", "It drew new masks each time a text was read, dropped the next-sentence task, used larger batches and much more data, and trained longer. This showed that BERT had been trained too little.", "**Likely follow-up:** *And ELECTRA?* It detects replaced tokens, so every position gives a signal and training is more efficient."),
               IQ("Expert", "Would you pretrain a model for a company with ten years of legal documents?", "Cost, evidence, alternatives, rights.", "I start with a pretrained model and fine-tune it as the reference. Then I continue pretraining on the documents and measure the gain on real tasks. A new model from nothing only makes sense if the tokeniser splits the language badly or rules forbid existing weights. Before any of this I clear the rights to the documents, remove personal data and duplicates, and hold back the newest year for the test.", "**Likely follow-up:** *How do you notice forgetting?* With a general test set that is measured before and after.")])
emit(LES, "courses/nlp/lessons/09_training/9.1.js", "Pretraining: Objectives, Data and What It Buys")
