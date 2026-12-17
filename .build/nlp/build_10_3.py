"""Lesson 10.3 — Project: Dialogue Summarisation with T5."""
from mk import CALLOUT, Cells, DIAGRAM, DISCLOSE, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden("""
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
""")
LOAD = C.code("data.py: chats and their summaries (executed)", '''
import re, time, numpy as np, torch
from datasets import load_dataset
from rouge_score import rouge_scorer
ds = load_dataset("knkarthick/samsum"); test = ds["test"].select(range(200)); print({k: len(v) for k, v in ds.items()}); r = test[2]
print(r["dialogue"][:330]); print("\\nSUMMARY:", r["summary"])
w = lambda c: np.median([len(t.split()) for t in test[c]]); print(f"\\nmedian words: dialogue {w('dialogue'):.0f}, summary {w('summary'):.0f}")
''')
ROUGE = C.code("metrics.py: ROUGE, checked by hand (executed)", '''
sc = rouge_scorer.RougeScorer(["rouge1", "rouge2", "rougeL"], use_stemmer=True)
s = sc.score("Amy will bring the cake on Friday", "Amy brings cake Friday"); print({k: (round(v.precision, 2), round(v.recall, 2), round(v.fmeasure, 2)) for k, v in s.items()}, "(precision, recall, F1)")
def rouge(pred, gold): v = [sc.score(g, p) for p, g in zip(pred, gold)]; return {k: float(np.mean([x[k].fmeasure for x in v])) for k in ("rouge1", "rouge2", "rougeL")}
gold = list(test["summary"]); out = {}
def show(n, pred): out[n] = pred; r = rouge(pred, gold); print(f"{n:30} " + "  ".join(f"{k} {v:.3f}" for k, v in r.items()) + f"   {np.mean([len(p.split()) for p in pred]):4.1f} words")
turns = [[l.strip() for l in d.splitlines() if l.strip()] for d in test["dialogue"]]
show("first three turns", [" ".join(t[:3]) for t in turns]); show("longest three turns", [" ".join(sorted(t, key=lambda l: -len(l))[:3]) for t in turns])
''')
ZERO = C.code("baseline.py: T5 as downloaded (executed)", '''
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
tok = AutoTokenizer.from_pretrained("t5-small"); t5 = AutoModelForSeq2SeqLM.from_pretrained("t5-small").eval()
@torch.no_grad()
def write(m, ds_, beams=4):
    m.eval(); o = np.argsort([len(d) for d in ds_]); res = [None] * len(ds_)
    for k in range(0, len(ds_), 16):
        b = tok(["summarize: " + ds_[i] for i in o[k:k + 16]], padding=True, truncation=True, max_length=384, return_tensors="pt"); g = m.generate(**b, num_beams=beams, max_new_tokens=60, no_repeat_ngram_size=3)
        for i, t in zip(o[k:k + 16], tok.batch_decode(g, skip_special_tokens=True)): res[i] = t
    return res
show("T5-small, not fine-tuned", write(t5, test["dialogue"])); print("example:", out["T5-small, not fine-tuned"][2])
''')
TRAIN = C.code("finetune.py: teach it this format (executed; your times will differ)", '''
tr = ds["train"].shuffle(seed=0).select(range(6000)); tr = [(d, s) for d, s in zip(tr["dialogue"], tr["summary"]) if d and s]; torch.manual_seed(0)
opt = torch.optim.AdamW(t5.parameters(), lr=3e-4, weight_decay=.01); bs, t0 = 8, time.time(); rng = np.random.default_rng(0)
order = rng.permutation(len(tr)); chunks = [sorted(c, key=lambda j: len(tr[j][0])) for c in np.array_split(order, len(tr) // 400)]; bats = [c[k:k + bs] for c in chunks for k in range(0, len(c), bs)]; T = len(bats); hist = []; t5.train()
for i, j in enumerate(rng.permutation(T)):
    b = [tr[q] for q in bats[j]]; x = tok(["summarize: " + d for d, _ in b], padding=True, truncation=True, max_length=384, return_tensors="pt"); y = tok(text_target=[s for _, s in b], padding=True, truncation=True, max_length=80, return_tensors="pt")["input_ids"]
    for g in opt.param_groups: g["lr"] = 3e-4 * min((i + 1) / 50, (T - i) / T)
    loss = t5(**x, labels=y.masked_fill(y == tok.pad_token_id, -100)).loss; loss.backward(); torch.nn.utils.clip_grad_norm_(t5.parameters(), 1.0); opt.step(); opt.zero_grad(); hist.append(loss.item())
print(f"one epoch over {len(tr):,} dialogues, {(time.time() - t0) / 60:.0f} minutes; loss {np.mean(hist[:50]):.2f} -> {np.mean(hist[-50:]):.2f}")
show("T5-small, fine-tuned, beam 4", write(t5, test["dialogue"])); show("T5-small, fine-tuned, greedy", write(t5, test["dialogue"], 1)); print("example:", out["T5-small, fine-tuned, beam 4"][2])
''')
FACT = C.code("faithfulness.py: is it true? (executed)", '''
from transformers import AutoModelForSequenceClassification
nt = AutoTokenizer.from_pretrained("roberta-large-mnli"); nli = AutoModelForSequenceClassification.from_pretrained("roberta-large-mnli").eval()
@torch.no_grad()
def entail(prem, hyp): return nli(**nt(prem, hyp, padding=True, truncation="only_first", max_length=400, return_tensors="pt")).logits.softmax(-1)[:, [0, 2]].numpy()      # contradiction, entailment
n = 60; D = test["dialogue"][:n]
for name, S in (("human summary", gold), ("T5 fine-tuned", out["T5-small, fine-tuned, beam 4"]), ("summary of another chat", gold[1:] + gold[:1])):
    p = np.concatenate([entail(D[k:k + 12], S[:n][k:k + 12]) for k in range(0, n, 12)]); globals()["E_" + name.split()[0]] = p; print(f"{name:25} supported by the chat (entailment > 0.5) {np.mean(p[:, 1] > .5):.0%}   contradicted {np.mean(p[:, 0] > .5):.0%}")
low = np.argsort(E_T5[:, 1])[:3]
for i in low: print(f"\\nscore {E_T5[i, 1]:.2f}  MODEL: {out['T5-small, fine-tuned, beam 4'][i]}\\n            HUMAN: {gold[i]}")
''')
SOL = C.solution("solution.py", '''
names = lambda d: {l.split(":")[0].strip() for l in d.splitlines() if ":" in l}
nums = lambda t: set(re.findall(r"\\d+(?:[.:]\\d+)?", t))
S = out["T5-small, fine-tuned, beam 4"]; D = list(test["dialogue"])
cap = lambda t: set(re.findall(r"(?<!^)(?<![.!?] )\\b[A-Z][a-z]+", t)); flag = [i for i in range(len(S)) if (nums(S[i]) - nums(D[i])) or any(c not in D[i] for c in cap(S[i]))]
print(f"{len(flag)} of {len(S)} summaries contain a number or a name that is not in the chat"); [print("  ", S[i][:120]) for i in flag[:3]]
L = np.array([len(d.split()) for d in D]); f = np.array([sc.score(g, s)["rougeL"].fmeasure for g, s in zip(gold, S)])
for a, b in ((0, 60), (60, 120), (120, 9999)): k = (L >= a) & (L < b); print(f"dialogues of {a}-{b if b < 9999 else 'more'} words: n={k.sum():3d}  ROUGE-L {f[k].mean():.3f}")
cov = [len([x for x in names(d) if x in s]) / max(1, len(names(d))) for d, s in zip(D, S)]; print(f"share of speakers mentioned: model {np.mean(cov):.2f}, human {np.mean([len([x for x in names(d) if x in s]) / max(1, len(names(d))) for d, s in zip(D, gold)]):.2f}")
''', ["The rule finds nothing: every number and name in the 200 summaries occurs in the chat. The entailment test still marks 18% of the first 60 as contradicted. So this model does not invent facts; it connects the right names to the wrong actions. A name check is cheap and worth having, and it cannot see this kind of error.", "The score falls from 0.427 on short chats to 0.273 on long ones, and the model leaves out speakers more often than people do (0.74 against 0.86 mentioned). Both point to the same weakness: in long chats with several speakers the model follows one thread. Report the score by length, not only the average."])
C.run()


R = [("first three turns", .308, .081, .239), ("longest three turns", .322, .103, .226), ("T5, not fine-tuned", .279, .071, .217), ("T5 fine-tuned, greedy", .428, .180, .347), ("T5 fine-tuned, beam 4", .448, .207, .368)]
pts = lambda rows, tone: [{"x": x, "y": y, "tone": tone, "label": l} for x, y, l in rows]
low = pts([(23.2, .239, "first three turns"), (40.2, .226, "longest three turns")], "warn"); raw = pts([(24.2, .217, "")], "violet"); ft = pts([(17.9, .368, "fine-tuned, beam 4"), (16.2, .347, "greedy")], "good")
plot = PLOT("Score and length", "Average words per summary and ROUGE-L on 200 test chats. The line marks the median length of the human summaries.", [
    {"label": "rules", "points": low, "vlines": [{"x": 17, "tone": "accent", "label": "people: 17 words"}], "note": "**Two rules without training.** Copying turns gives about 0.23. The longest turns use 40 words and gain nothing on ROUGE-L, because F1 also counts precision."},
    {"label": "T5 as downloaded", "points": low + raw, "vlines": [{"x": 17, "tone": "accent", "label": "people: 17 words"}], "note": "**T5 before training** (the violet point) lies below both rules at 0.217. It learned summaries of news, and it copies turns."},
    {"label": "fine-tuned", "points": low + raw + ft, "vlines": [{"x": 17, "tone": "accent", "label": "people: 17 words"}], "note": "**After one epoch** it writes as briefly as people do and reaches 0.368. Part of the gain is style: it learned how long and in what form a summary should be."}],
    xlim=[10, 50], ylim=[.15, .42], xlabel="words per summary", ylabel="ROUGE-L", hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("Write one or two sentences that tell a colleague what a chat was about. The data is SAMSum: 14,731 training chats with a summary written by a person. You compare a model with two rules that need no training, fine-tune it, and then check what ROUGE does not measure: **is the summary true?**"),
    TABLE(["File", "Job"], [["`data.py`", "chats, summaries, their lengths"], ["`metrics.py`", "ROUGE, and two rules as a lower bar"], ["`baseline.py`", "T5 as downloaded"], ["`finetune.py`", "one epoch on 6,000 chats"], ["`faithfulness.py`", "does the chat support the summary?"]]),
    LOAD,
    P("The example shows why chats are hard. Nobody states the result in one sentence. The summary must work out who decided what, and even the human summary is debatable."),
    H2("02", "rouge", "ROUGE, checked by hand"),
    MATH("P = \\frac{\\text{matching n-grams}}{\\text{n-grams in the prediction}} \\quad R = \\frac{\\text{matching n-grams}}{\\text{n-grams in the reference}} \\quad F_1 = \\frac{2PR}{P + R}", "ROUGE-1 counts words, ROUGE-2 pairs of words. ROUGE-L uses the longest common sequence of words, in order but with gaps allowed."),
    ROUGE,
    P("Check the first line yourself. *Amy brings cake Friday* has 4 words and the reference 7. After stemming, all 4 match: precision 4/4 = 1, recall 4/7 = 0.57, F1 = 0.73. No pair of neighbours matches, so ROUGE-2 is 0, although the summary is good."),
    P("For news, the first three sentences are a famous and strong baseline. For chats it reaches only 0.239 ROUGE-L, because people start with greetings."),
    H2("03", "zero", "T5 as downloaded"), ZERO,
    P("T5 treats every task as text in, text out, and *summarize:* is the prefix it learned on news. On chats it copies a few turns and scores below both rules."),
    DIAGRAM("flow", "One training step", "The decoder sees the correct previous words, not its own.", cols=4,
            nodes=[N("d", "summarize: chat", "up to 384 tokens"), N("e", "encoder", "reads all at once", tone="accent"), N("c", "decoder", "gets the summary shifted by one", tone="accent"), N("l", "loss", "next word; padding set to −100", tone="good")], edges=[["d", "e"], ["e", "c"], ["c", "l"]]),
    H2("04", "finetune", "Fine-tune"), TRAIN,
    TABLE(["System", "ROUGE-1", "ROUGE-2", "ROUGE-L"], [[a, f"{b:.3f}", f"{c:.3f}", f"{d:.3f}"] for a, b, c, d in R], "200 test chats. Best values in the last row."),
    P("One epoch on 6,000 chats raises ROUGE-L from 0.217 to 0.368, and the length now matches people's: 17.9 words against a median of 17. Beam search with 4 beams adds two points over greedy decoding and costs more time. Larger models such as BART-large score higher on this data; the steps stay the same."),
    plot,
    P("Now read the example. *Bob will pick the first or the third pair* is fluent, and Bob picks nothing: he gives Lenny advice. ROUGE rewarded it for the right names and words."),
    H2("05", "truth", "Is it true?"),
    P("A model trained on **natural language inference** reads a text and a claim, and says whether the text supports it, contradicts it, or neither. Use the chat as the text and the summary as the claim."), FACT,
    P("The control rows tell you how far to trust the tool. A summary of **another** chat is supported 0% of the time, so the tool is not fooled by any summary. But only 57% of the **human** summaries pass, because this tool was trained on single sentences, not on chats. So 65% for the model does not mean it is better than people."),
    P("The other column is more useful: 18% of the model's summaries are contradicted by the chat, against 2% of the human ones. With 60 chats that is 11 against 1."),
    CALLOUT("trap", "Fluent, and wrong about who did what", "*Paul will give Cindy a red rose.* In the chat, Cindy advises Paul to buy roses. Every word is in the source and the sentence is false. ROUGE gives it credit. For anything people act on, measure support by the source separately, and read the worst cases yourself."),
    EX("Cheap checks on every summary", "advanced", 35, [
        "(a) Flag summaries with a number or name that is not in the chat. (b) Compare ROUGE-L for short, medium and long chats. (c) Compare how many of the speakers the model and the people mention."],
       ["Use simple patterns for names and numbers", "Report how many summaries are flagged", "Explain any difference from the entailment result"],
       "Capital letters at the start of a sentence are not names. A look-behind in the pattern can skip them.", SOL),
    CALLOUT("scenario", "The handover notes", "A support team lets a model summarise each chat for the next shift. One note says *customer will return the device*; the customer had asked whether they must. The team now shows the chat lines next to each note, sends notes that the entailment model calls contradicted to the writer, and counts corrections per week instead of ROUGE."),
]
L = lesson("10.3",
    lede="**Fine-tuning lifts ROUGE-L from 0.217 to 0.368, and 18% of the new summaries are contradicted by the chat.** Build a summariser, score it properly, and learn to see the errors that the usual metric rewards.",
    objectives=["Compute and interpret ROUGE", "Compare with rules that need no training", "Fine-tune T5 on pairs of texts", "Test whether the source supports a summary", "Judge a tool by its control rows"],
    prerequisites=["2.6", "9.2"], blocks=blocks,
    takeaways=["ROUGE counts shared words. It does not check facts.", "Start with a rule, such as the first or the longest turns.", "A model must see the target format; a few thousand pairs go a long way.", "Set padding in the labels to −100, so it is ignored.", "Beam search gave about two ROUGE points here.", "Most errors here swap roles between real names.", "Check an automatic judge on human text and on mismatched pairs.", "Report results by input length."],
    quiz=[Q("A summary gets a high ROUGE score and is false. How can that be?", ["The reference summary must have been false as well", "It uses the right words, joined in the wrong way", "ROUGE compares the summary with the full chat", "The stemmer has changed the meaning of the words"], 1, "ROUGE counts matching words and sequences. Swapping who did what leaves nearly all of them in place."),
          Q("Only 57% of human summaries count as supported by the chat. What does that tell you?", ["People write false summaries about half of the time", "The chats are too short for the entailment model", "The tool misses many true ones; compare, do not read it alone", "The threshold of 0.5 must be raised for every system you test"], 2, "Human summaries are mostly true, so the tool is strict. Use it to compare systems and to find suspicious cases."),
          Q("Why are padding tokens in the labels set to −100?", ["So the loss ignores them", "So the decoder stops early", "So the encoder can skip them", "So that they count less than words"], 0, "PyTorch's cross-entropy leaves out targets of −100. Otherwise the model would be rewarded for predicting padding."),
          Q("The first three sentences are a strong baseline for news and a weak one for chats. Why?", ["Chats have much longer sentences than news reports do", "ROUGE cannot be used for texts with several speakers", "News reports are written by a single author who knows all the facts", "News puts the main point first, chats begin with small talk"], 3, "The baseline works when the structure of the text puts the content at the top.")],
    interview=[IQ("Beginner", "What is the difference between extractive and abstractive summarisation?", "Copying against writing, with the risk of each.", "Extractive methods select sentences from the source. Abstractive ones write new sentences. The first cannot invent facts but reads badly, the second reads well and can be wrong.", "**Likely follow-up:** *Which for a chat?* Abstractive: no single turn holds the result. **Misconception:** that extractive summaries are always faithful. A sentence without its context can mislead."),
               IQ("Intermediate", "What does ROUGE miss?", "Meaning, facts, synonyms, with examples.", "It gives no credit for a correct sentence in other words, and full credit for the right words in a false sentence. It also depends on the length. I use it to follow training, and judge quality with a faithfulness test and human reading.", "**Likely follow-up:** *Is BERTScore better?* It accepts synonyms, and it also overlooks a swapped name or a missing *not*."),
               IQ("Advanced", "How do you reduce false statements in summaries?", "Data, decoding, checks, design.", "I remove training pairs whose summary the source does not support, because the model learns to add things from them. I generate several candidates and keep the one with the best support score. In the product I link each sentence to its source lines. Then I measure the share of contradicted summaries before and after.", "**Likely follow-up:** *What does that cost?* Often a little ROUGE, and more time for generating candidates."),
               IQ("Expert", "Would you fine-tune a small model or call a large one for this?", "Quality, volume, privacy, measured on the same test.", "I test both on the same 200 chats with the same faithfulness check and a human rating. A large model usually writes better without training. A small one wins with high volume, a fixed format, strict privacy or low latency. A good path is to let the large model write training summaries, check them, and train the small one, if the licence allows it.", "**Likely follow-up:** *What decides in the end?* Cost per accepted summary, including the corrections.")])
emit(L, "courses/nlp/lessons/10_projects/10.3.js", "Project: Dialogue Summarisation with T5")
