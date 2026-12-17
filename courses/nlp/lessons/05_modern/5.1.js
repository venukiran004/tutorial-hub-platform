/* ============================================================================
   LESSON 5.1 — BERT, GPT and T5
   The three families are probed on the same inputs: BERT's future attention
   is 0.3074 and GPT-2's is exactly 0, and asking BERT for three tokens
   returns gibberish (n51.py).
   ========================================================================= */
EC.receiveLesson({
  id: "5.1",

  lede: "**Asked to fill three blanks after \"The capital of France is\", BERT produced \"in le ##y\".** Given one blank it answers *paris* at 0.417. The difference is not knowledge — it is that BERT predicts each mask independently and cannot choose its own output length, which is precisely why an encoder-only model cannot generate. This lesson separates the three architecture families by what their attention is allowed to see, and shows what each can and cannot do as a consequence.",

  objectives: [
    "Distinguish the three families by attention pattern, objective and use case",
    "Verify bidirectional against causal attention numerically",
    "Explain concretely why an encoder-only model cannot generate",
    "Describe masked LM, next-token prediction and span corruption",
    "Justify why the field converged on decoder-only"
  ],

  prerequisites: ["4.10", "4.5"],

  blocks: [

    { t: "h2", n: "01", text: "Three families", id: "families" },

    {"kind": "trace", "title": "Three families, and the row that matters is what each cannot do", "caption": "**An encoder cannot generate autoregressively and a decoder cannot see its own future** — and those two limits are not design preferences, they follow from the attention mask. Encoder-decoder has a dash in that row, which is why it survived for translation and summarisation: **it reads bidirectionally and writes causally.** The measured sizes are worth noting too — **T5-small is 60.5M against BERT-base's 109.5M**, so the family and the size are independent choices.", "left": "property", "codeW": 140, "vars": ["encoder-only", "decoder-only", "encoder-decoder"], "steps": [{"code": "attention", "state": ["bidirectional", "causal", "both + cross"], "tone": "accent"}, {"code": "objective", "state": ["masked LM", "next token", "span corruption"], "changed": [0, 1, 2], "tone": "accent"}, {"code": "CANNOT", "state": ["generate", "see its future", "-"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "examples", "state": ["BERT, RoBERTa, BGE", "GPT-2, Llama, Mistral", "T5, BART, Whisper"], "changed": [0, 1, 2], "tone": "good"}, {"code": "measured size", "state": ["109,482,240", "124,439,808", "60,506,624"], "changed": [0, 1, 2], "tone": "violet"}], "t": "diagram", "id": "dg-5_1-01-0"},






    { t: "table",
      head: ["", "Encoder-only", "Decoder-only", "Encoder-decoder"],
      rows: [
        ["Attention", "Bidirectional", "Causal", "Encoder bidirectional, decoder causal + cross"],
        ["Objective", "Masked LM", "Next-token prediction", "Span corruption / seq2seq"],
        ["Strength", "Understanding, embeddings", "Generation, in-context learning", "Source-to-target transformation"],
        ["Cannot", "Generate autoregressively", "See its own future", "—"],
        ["Examples", "BERT, RoBERTa, DeBERTa, BGE", "GPT-2, Llama, Mistral, Qwen", "T5, BART, FLAN-T5, Whisper"],
        ["Size measured", "109,482,240 (BERT-base)", "124,439,808 (GPT-2)", "60,506,624 (T5-small)"]
      ] },

    { t: "h2", n: "02", text: "What each is allowed to see", id: "seeing" },

    {"kind": "trace", "title": "0.3074 to the future in BERT, exactly 0.0000 in GPT-2", "caption": "The same sentence through the first head of the first layer of each. **BERT's row 2 sends 0.3074 of its weight forward and distributes across all eight positions; GPT-2's row 2 is `[0.477, 0.139, 0.384, 0.000, 0.000, 0.000]` — three exact zeros.** Which makes the architectural claim concrete and checkable: **the difference between the two families is visible in one attention row, and the zeros are exact rather than small** because of 4.5's `-inf` fill.", "left": "model", "codeW": 170, "vars": ["max weight on a future token", "row 2"], "steps": [{"code": "bert-base-uncased", "state": ["0.3074", "spread over all 8 positions"], "tone": "accent"}, {"code": "gpt2", "state": ["0.0000", "[0.477, 0.139, 0.384, 0, 0, 0]"], "changed": [0, 1], "tone": "violet", "note": "exact, not small"}], "t": "diagram", "id": "dg-5_1-02-1"},






    /* program:1 */ { t: "code", lang: "python", title: "Can a token see what comes after it? (executed)", code: `from transformers import AutoModel, AutoTokenizer
for name in ("bert-base-uncased", "gpt2"):
    tok = AutoTokenizer.from_pretrained(name)
    model = AutoModel.from_pretrained(name, attn_implementation="eager").eval()
    batch = tok("the cat sat on the mat", return_tensors="pt")
    with torch.no_grad(): a = model(**batch, output_attentions=True).attentions[0][0, 0]      # first layer, first head
    print(name, tok.convert_ids_to_tokens(batch["input_ids"][0]))
    print(f"  largest weight on a later token: {a.triu(1).max():.4f}")
    print("  row 2 attends to:", [round(v, 3) for v in a[2].tolist()])`,
      out: `bert-base-uncased ['[CLS]', 'the', 'cat', 'sat', 'on', 'the', 'mat', '[SEP]']
  largest weight on a later token: 0.3074
  row 2 attends to: [0.099, 0.085, 0.113, 0.177, 0.066, 0.09, 0.201, 0.168]
gpt2 ['the', 'Ġcat', 'Ġsat', 'Ġon', 'Ġthe', 'Ġmat']
  largest weight on a later token: 0.0000
  row 2 attends to: [0.477, 0.139, 0.384, 0.0, 0.0, 0.0]` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "One number separates the families",
      body: [{ t: "p", text: "BERT's token 2 spreads attention across all eight positions, including the four that follow it — its single largest weight, **0.201**, goes to a token further right. GPT-2's token 2 puts **exactly 0.0** on every position after itself. That is the whole architectural distinction, and everything else follows from it: what objective you can train, whether you can generate, and what the model is good at. The causal mask is not an optimisation; it defines the family." }] },

    { t: "h2", n: "03", text: "BERT: masked language modelling", id: "bert" },

    {"kind": "trace", "title": "Eighty, ten and ten — a split that exists to prevent train-serve skew", "caption": "**Fine-tuning and inference never contain `[MASK]`, so if 100% of masked positions carried it, the pretraining and downstream distributions would differ at every position the model cared about** — a built-in train-serve skew of exactly 3.5's kind, designed out of the objective. And the measured fills show the objective working: **`floor` at 0.314 for the mat position, while the subject position is a flat `girl 0.069, man 0.067, dog 0.056`** — the context constrains one far more than the other.", "left": "component", "codeW": 170, "vars": ["what it does", "why"], "steps": [{"code": "mask 15% of tokens", "state": ["the objective", "-"], "tone": "accent"}, {"code": "of those, 80% -> [MASK]", "state": ["the normal case", "-"], "changed": [0], "tone": "good"}, {"code": "10% a random token", "state": ["forces real context use", "no [MASK] to lean on"], "changed": [0, 1], "tone": "violet"}, {"code": "10% left unchanged", "state": ["matches inference", "where [MASK] never appears", "-"], "changed": [0, 1], "tone": "violet"}, {"code": "NSP", "state": ["dropped by RoBERTa", "unnecessary"], "changed": [0, 1], "tone": "warn"}], "t": "diagram", "id": "dg-5_1-03-2"},






    /* program:2 */ { t: "code", lang: "python", title: "How BERT's training data is masked (executed)", code: `from collections import Counter
from transformers import DataCollatorForLanguageModeling, AutoModelForMaskedLM
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
torch.manual_seed(0)
ids = torch.randint(2000, 30000, (200, 128))                        # 25,600 ordinary tokens
batch = DataCollatorForLanguageModeling(tok, mlm=True, mlm_probability=0.15)([{"input_ids": row} for row in ids])
chosen = batch["labels"] != -100
new = batch["input_ids"][chosen]
print(f"positions to predict: {chosen.float().mean():.1%} of all tokens")
print(f"  shown as [MASK]: {(new == tok.mask_token_id).float().mean():.1%}")
print(f"  left unchanged : {(new == ids[chosen]).float().mean():.1%}")
print(f"  a random token : {((new != tok.mask_token_id) & (new != ids[chosen])).float().mean():.1%}")
with torch.device("meta"):
    from transformers import BertConfig, BertModel
    for name, c in (("BERT-base", BertConfig()), ("BERT-large", BertConfig(hidden_size=1024, num_hidden_layers=24, num_attention_heads=16, intermediate_size=4096))):
        print(f"{name}: {c.num_hidden_layers} layers, {c.hidden_size} wide, {sum(p.numel() for p in BertModel(c).parameters()):,} parameters")`,
      out: `positions to predict: 15.1% of all tokens
  shown as [MASK]: 80.2%
  left unchanged : 10.0%
  a random token : 9.9%
BERT-base: 12 layers, 768 wide, 109,482,240 parameters
BERT-large: 24 layers, 1024 wide, 335,141,888 parameters` } /* end program:2 */,

    /* program:3 */ { t: "code", lang: "python", title: "Filling one mask, and two (executed)", code: `bert = AutoModelForMaskedLM.from_pretrained("bert-base-uncased").eval()
def fill(text, k=3):
    batch = tok(text, return_tensors="pt")
    with torch.no_grad(): p = bert(**batch).logits[0].softmax(-1)
    for pos in (batch["input_ids"][0] == tok.mask_token_id).nonzero().flatten():
        top = p[pos].topk(k)
        print("   ", ", ".join(f"{tok.decode([i])} {v:.3f}" for v, i in zip(top.values, top.indices)))
for text in ("The [MASK] sat on the mat.", "The cat sat on the [MASK].", "The [MASK] sat on the [MASK]."):
    print(text); fill(text)`,
      out: `The [MASK] sat on the mat.
    girl 0.069, man 0.067, dog 0.056
The cat sat on the [MASK].
    floor 0.314, bed 0.119, couch 0.107
The [MASK] sat on the [MASK].
    man 0.045, phone 0.035, woman 0.030
    floor 0.208, bed 0.160, table 0.087` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "The second line only works because attention is bidirectional",
      body: [{ t: "p", text: "Predicting the *last* word uses only left context, which a causal model could also do. Predicting the *first* word — the one in \"The [MASK] sat on the mat\" — requires reading everything to its right. A decoder-only model structurally cannot do that, because by the time it reaches that position it has seen nothing after it. This is what makes BERT a better encoder: every token's representation is informed by the whole sentence, not just its prefix." }] },

    { t: "p", text: "The 80/10/10 split exists to stop the model becoming dependent on seeing a literal `[MASK]` token. Fine-tuning and inference never contain `[MASK]`, so if 100% of masked positions carried it, the pretraining and downstream distributions would differ at every position the model cared about — a built-in train-serve skew, of exactly the kind lesson 3.5 measured." },

    { t: "h2", n: "04", text: "Why BERT cannot generate", id: "cannot" },

    {"kind": "trace", "title": "One mask gives Paris; three masks give “in le ##y”", "caption": "**With one mask BERT is excellent — `paris` at 0.417. With three it produces `in le ##y`, because every masked position is predicted independently and in parallel, with no access to what the others decided.** Which is the precise reason an encoder cannot generate: **generation requires each token to condition on the previous one, and MLM's parallelism is exactly the absence of that.** Not a quality problem — a structural one.", "left": "prompt", "codeW": 190, "vars": ["output", "why"], "steps": [{"code": "'The capital of France is [MASK].'", "state": ["paris 0.417", "one decision"], "tone": "good"}, {"code": "'...is [MASK] [MASK] [MASK].'", "state": ["'in le ##y'", "three independent decisions"], "changed": [0, 1], "tone": "crit"}, {"code": "so", "state": ["no conditioning between positions", "which IS generation"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-5_1-04-3"},






    /* program:4 */ { t: "code", lang: "python", title: "One blank, then three (executed)", code: `for text in ("The capital of France is [MASK].", "The capital of France is [MASK] [MASK] [MASK]."):
    print(text); fill(text)`,
      out: `The capital of France is [MASK].
    paris 0.417, lille 0.071, lyon 0.063
The capital of France is [MASK] [MASK] [MASK].
    in 0.420, at 0.085, les 0.060
    le 0.246, paris 0.105, in 0.066
    ##y 0.092, ##court 0.077, ##en 0.055` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "Two problems, both fatal for generation",
      body: [{ t: "p", text: "**You must decide the output length in advance.** The number of `[MASK]` tokens is part of the input, so the model cannot produce a two-word answer when you asked for three, or stop when it is finished. A decoder emits an end-of-text token and decides for itself. **And each mask is predicted independently.** There is no factorisation making mask 2 conditional on what mask 1 turned out to be, so the three positions produce individually-plausible tokens that do not form a phrase — `in le ##y`. Autoregression gets joint coherence for free from the chain rule; masked prediction does not have it at all." }] },

    { t: "h2", n: "05", text: "GPT: next-token prediction", id: "gpt" },

    {"kind": "trace", "title": "Five positions, five distributions, one forward pass", "caption": "**`logits` is (1, 5, 50257): one next-token distribution per position, all from a single pass** — this is 4.5's parallel training made concrete. **Each position is scored against the token that actually followed it, and the causal mask is what makes computing them simultaneously legitimate.** Read the confidences: **0.454 after `on` and 0.076 after `the`**, so the model is far surer about a preposition's object than about what the object is.", "left": "after", "codeW": 190, "vars": ["top token", "p"], "steps": [{"code": "'The'", "state": ["\\n", "0.014"], "tone": "warn"}, {"code": "'The cat'", "state": ["' was'", "0.110"], "changed": [0, 1], "tone": "good"}, {"code": "'The cat sat'", "state": ["' on'", "0.224"], "changed": [0, 1], "tone": "good"}, {"code": "'The cat sat on'", "state": ["' the'", "0.454"], "changed": [0, 1], "tone": "good", "note": "most confident"}, {"code": "'The cat sat on the'", "state": ["' floor'", "0.076"], "changed": [0, 1], "tone": "warn"}], "t": "diagram", "id": "dg-5_1-05-4"},






    /* program:5 */ { t: "code", lang: "python", title: "Five next-token predictions from one pass (executed)", code: `from transformers import AutoModelForCausalLM
gtok, gpt2 = AutoTokenizer.from_pretrained("gpt2"), AutoModelForCausalLM.from_pretrained("gpt2").eval()
ids = gtok("The cat sat on the", return_tensors="pt")["input_ids"]
with torch.no_grad(): p = gpt2(ids).logits[0].softmax(-1)
print("predictions:", tuple(p.shape), "= (positions, vocabulary)")
for i in range(len(p)):
    top = p[i].topk(2)
    print(f"after {gtok.decode(ids[0, :i + 1])!r:22s}", ", ".join(f"{gtok.decode([t])!r} {v:.3f}" for v, t in zip(top.values, top.indices)))`,
      out: `predictions: (5, 50257) = (positions, vocabulary)
after 'The'                  '\\n' 0.014, ' the' 0.010
after 'The cat'              ' was' 0.110, ' is' 0.073
after 'The cat sat'          ' on' 0.224, ' in' 0.132
after 'The cat sat on'       ' the' 0.454, ' a' 0.110
after 'The cat sat on the'   ' floor' 0.076, ' bed' 0.065` } /* end program:5 */,

    { t: "p", text: "Five positions, five distributions, one forward pass — this is the parallel training from lesson 4.5, made concrete. Each position is scored against the token that actually followed it, and the causal mask is what makes computing them simultaneously legitimate." },

    { t: "dl", items: [
      ["Greedy", "Take the argmax every step. Deterministic, and prone to the repetition loops lesson 3.4 found perplexity rewards."],
      ["Top-k", "Sample from the k highest-probability tokens. Simple, but k is fixed regardless of how peaked the distribution is."],
      ["Top-p (nucleus)", "Sample from the smallest set whose cumulative probability exceeds p. Adapts its size to the distribution's shape, which is why it is the usual default."],
      ["Temperature", "Divide logits by T before the softmax. T below 1 sharpens, above 1 flattens. Orthogonal to the truncation method, and composable with it."]
    ] },

    /* trace:mlm — generated by .build/nlp/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "grid",
      title: "Fill the gap, or continue the text",
      caption: "The sentence is *The capital of France is Paris.* Each row is one prediction, with real numbers from bert-base-uncased and gpt2.",
      hint: "Three steps",
      frames: [
        {
          label: "BERT",
          rowLabels: ["the", "capital", "of", "france", "is", "paris", "."],
          colLabels: ["best guess", "its prob.", "true word"],
          cells: [
            ["the", "1.00", "1.00"],
            ["capital", "1.00", "1.00"],
            ["of", "1.00", "1.00"],
            ["france", "0.93", "0.93"],
            ["is", "0.99", "0.98"],
            ["paris", "0.42", "0.42"],
            [".", "0.95", "0.95"]
          ],
          good: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]],
          note: "**Masked prediction.** Each word is hidden in turn and BERT sees everything else. It is right every time here, because the words on the right give the answer away."
        },
        {
          label: "GPT-2",
          rowLabels: ["the", "capital", "of", "france", "is", "paris", "."],
          colLabels: ["best guess", "its prob.", "true word"],
          cells: [
            ["", "", ""],
            ["", "0.01", "0.00"],
            ["of", "0.16", "0.16"],
            ["the", "0.24", "0.01"],
            [",", "0.37", "0.12"],
            ["the", "0.08", "0.03"],
            [",", "0.45", "0.26"]
          ],
          good: [[2, 0]],
          dim: [[0, 0], [0, 1], [0, 2]],
          note: "**Next-word prediction.** GPT-2 sees only the words before. After *The* almost anything can follow, so its best guess has a probability of 0.01. It is a harder task at every position."
        },
        {
          label: "why it matters",
          rowLabels: ["predictions from one pass", "share of tokens that give a loss", "can continue a text"],
          colLabels: ["BERT", "GPT-2"],
          cells: [["masked only", "every position"], ["about 15%", "100%"], ["no", "yes"]],
          note: "**Two training signals.** BERT learns from the hidden 15% of each text with context on both sides. GPT learns from every position and can generate, because at generation time the future does not exist either."
        }
      ]
    },
    /* end trace:mlm */

    { t: "h2", n: "06", text: "T5: everything is text-to-text", id: "t5" },

    {"kind": "trace", "title": "One model, three tasks, and the task name is in the input string", "caption": "`t5-small` translates, summarises and judges grammatical acceptability — **and the only thing that changes is the prefix.** Which is what “everything is text-to-text” means operationally: **there is no task head, no label space and no output layer per task, so adding a task means writing a prefix.** The pretraining objective matches: **span corruption drops contiguous spans and trains the decoder to emit them, and crucially a span can be any length** — which is what BERT's fixed one-token-per-mask cannot do.", "left": "input prefix", "codeW": 200, "vars": ["output"], "steps": [{"code": "'translate English to German: ...'", "state": ["'Das Haus ist wunderbar.'"], "tone": "good"}, {"code": "'summarize: ...'", "state": ["a shortened version"], "changed": [0], "tone": "good"}, {"code": "'cola sentence: ...'", "state": ["'acceptable'"], "changed": [0], "tone": "good", "note": "a classification, as text"}, {"code": "pretraining", "state": ["span corruption - any length"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-5_1-06-5"},






    /* program:6 */ { t: "code", lang: "python", title: "One model, three tasks (executed)", code: `from transformers import AutoModelForSeq2SeqLM
t5tok, t5 = AutoTokenizer.from_pretrained("t5-small"), AutoModelForSeq2SeqLM.from_pretrained("t5-small").eval()
def ask(text, **kw):
    out = t5.generate(**t5tok(text, return_tensors="pt"), max_new_tokens=40, do_sample=False, **kw)
    return t5tok.decode(out[0], skip_special_tokens=not text.startswith("The <extra"))
print(f"t5-small, {sum(p.numel() for p in t5.parameters()):,} parameters")
for text in ("translate English to German: The house is wonderful.",
             "summarize: The transformer replaced recurrence with attention, which allowed parallel training and removed the sequential bottleneck.",
             "cola sentence: The course is jumping well."):
    print(text); print("   ->", ask(text))`,
      out: `t5-small, 60,506,624 parameters
translate English to German: The house is wonderful.
   -> Das Haus ist wunderbar.
summarize: The transformer replaced recurrence with attention, which allowed parallel training and removed the sequential bottleneck.
   -> transformer replaced recurrence with attention. the transformer removed the sequential bottleneck.
cola sentence: The course is jumping well.
   -> acceptable` } /* end program:6 */,

    { t: "callout", kind: "insight", title: "The task lives in the input string",
      body: [{ t: "p", text: "A 60-million-parameter model translated correctly into German, summarised, and gave a grammaticality judgement — with **no task-specific heads**, no separate classifiers, and no architectural change between the three. The task prefix is just more text. That reframing, which T5 introduced, is the direct ancestor of prompting: once every task is a string in and a string out, describing a new task is something you do at inference rather than at training time." }] },

    { t: "p", text: "T5's pretraining objective is span corruption: drop contiguous spans, replace each with a sentinel like `<extra_id_0>`, and train the decoder to emit the dropped spans. It sits between BERT's and GPT's objectives — bidirectional reading of the corrupted input, autoregressive generation of the output — and crucially a span can be **any length**, unlike BERT's rigid one-token-per-mask." },

    /* program:7 */ { t: "code", lang: "python", title: "Filling spans of any length (executed)", code: `text = "The <extra_id_0> walks in <extra_id_1> park."
print("input:", text)
print("t5-small writes:", ask(text))`,
      out: `input: The <extra_id_0> walks in <extra_id_1> park.
t5-small writes: <pad><extra_id_0> park offers<extra_id_1> the<extra_id_2> park.</s>` } /* end program:7 */,

    { t: "h2", n: "07", text: "Why decoder-only won", id: "convergence" },

    { t: "diagram", kind: "compare", title: "What each family still does best",
      columns: [
        { title: "Encoder-only", tone: "teal", items: [
          "Sentence embeddings and retrieval",
          "Cross-encoder reranking",
          "Token classification and NER",
          "Cheap: 110M is often enough",
          "Bidirectional context per token",
          "Still the right tool for these"
        ] },
        { title: "Decoder-only", tone: "violet", items: [
          "Chat, completion, code, agents",
          "In-context and few-shot learning",
          "One stack, one objective, scales",
          "No task-specific heads at all",
          "KV cache makes decoding tractable",
          "Where the field converged"
        ] }
      ] },

    { t: "callout", kind: "tradeoff", title: "Simplicity and scaling, not superiority at every task",
      body: [{ t: "p", text: "Decoder-only won because one stack trained on one objective scales cleanly, prompt and output share a single sequence, and **in-context learning emerged** — one model performs any task described in the prompt, with no head to train. That removed an entire engineering category. But it did not win on every axis. Encoder-only models remain better and far cheaper for embeddings and reranking, where you want one bidirectional representation rather than a generation. Encoder-decoder still wins where a distinct source needs a clean bidirectional read before any output is produced, which is why Whisper is encoder-decoder and why translation systems often still are." }] },

    { t: "callout", kind: "trap", title: "Using an encoder model to generate text",

      body: [

        { t: "p", text: "BERT-style models predict masked tokens independently and cannot choose their output length, so they produce fragments when asked to generate." },

        { t: "p", text: "Use decoder or encoder–decoder models for generation, and encoders for classification and embeddings." }

      ] },


    { t: "disclose", summary: "docs.py: the six passages this exercise's solution reads", tag: "data", body: [{ t: "code", lang: "python", title: "docs.py", code: `DOCS = [
    "The city council approved a new budget on Tuesday. The plan raises spending on public transport by 12 percent. "
    "Bus routes in the northern districts will run every ten minutes at peak times. Two council members voted against the plan. "
    "They said the money should go to road repairs first. The new timetable starts in September.",
    "Researchers at the university tested a battery that charges in six minutes. The cell uses a silicon anode instead of graphite. "
    "After 800 cycles it kept 91 percent of its capacity. The team warned that manufacturing costs remain high. "
    "Several carmakers have asked for samples. Commercial production is not expected before 2028.",
    "Our support team received 4,200 tickets in June, up from 3,100 in May. Most of the increase came from password reset requests after the login change. "
    "Average first response time rose to nine hours. Two new agents start next week. "
    "We will also add a self-service reset link to the help page. The goal is to bring response time under four hours by August.",
    "Heavy rain in April delayed planting across the region. Farmers said the wheat crop could be a fifth smaller than last year. "
    "Maize was planted later and has suffered less. Grain prices rose by eight percent in two weeks. "
    "The farming union has asked the government for emergency loans. A decision is expected before the end of the month.",
    "The city museum reopened on Saturday after a two-year renovation. Visitors can now see the restored ceiling of the main hall, painted in 1874. "
    "A new gallery displays textiles from West Africa. Entry is free on the first Sunday of every month. "
    "The museum expects 300,000 visitors this year. The cafe will open in the spring.",
    "The software update fixes a memory leak in the export module. Large reports no longer crash the application after an hour of use. "
    "The update also adds a dark mode. Support for the old file format ends in December. "
    "Users should back up their projects before they install it. The next release is planned for March.",
]` }] },

    { t: "exercise", kind: "Challenge", title: "Probe the families yourself", difficulty: "core", minutes: 40,
      requirements: [
        "Extract attention weights from an encoder and a decoder on the same sentence and confirm the future-attention maximum is 0 for one and not the other.",
        "Ask BERT to fill one mask, then two, then five, and record where the output stops being coherent.",
        "Take a single GPT-2 forward pass and print the next-token distribution at every position, verifying they all come from one pass.",
        "Run three unrelated tasks through T5 by changing only the prefix, and confirm nothing else changes.",
        "Compare an encoder-only embedding model against a decoder-only model of similar size on a retrieval task, and compare both cost and accuracy."
      ],
      hint: "Stack the attentions from every layer, build an upper-triangular boolean mask that excludes the diagonal, and take the maximum weight under it. For a causal model that maximum must be exactly zero.",
      solution: {
        lang: "python", title: "probe_families.py",
        code: `import os, time
import numpy as np, torch
from transformers import (AutoTokenizer, AutoModel, AutoModelForMaskedLM, GPT2LMHeadModel, GPT2TokenizerFast,
                          T5ForConditionalGeneration, T5TokenizerFast)
from sentence_transformers import SentenceTransformer
from docs import DOCS                 # the six passages above, saved as docs.py

s = "The engineer fixed the server before the outage spread."
bt = AutoTokenizer.from_pretrained("bert-base-uncased"); gt = GPT2TokenizerFast.from_pretrained("gpt2")
bert = AutoModel.from_pretrained("bert-base-uncased", attn_implementation="eager").eval()
gpt = GPT2LMHeadModel.from_pretrained("gpt2", attn_implementation="eager").eval()

# 1. Maximum attention weight on any future position, over all layers and heads.
with torch.no_grad():
    for name, m, t in (("BERT", bert, bt), ("GPT-2", gpt, gt)):
        A = torch.stack(m(**t(s, return_tensors="pt"), output_attentions=True).attentions)[:, 0]
        n = A.shape[-1]; future = torch.ones(n, n, dtype=torch.bool).triu(1)
        print(f"{name:5} max weight on a future position: {A[..., future].max():.4f}")

# 2. One mask, two, five.
mlm = AutoModelForMaskedLM.from_pretrained("bert-base-uncased").eval()
for k in (1, 2, 5):
    enc = bt("The capital of France is " + " ".join(["[MASK]"] * k) + ".", return_tensors="pt")
    with torch.no_grad(): logits = mlm(**enc).logits[0]
    pos = (enc["input_ids"][0] == bt.mask_token_id).nonzero().flatten()
    print(f"{k} mask(s): {bt.decode(logits[pos].argmax(-1))!r}")

# 3. One GPT-2 pass gives a next-token distribution at every position.
ids = gt("The council approved the new budget", return_tensors="pt")["input_ids"]
with torch.no_grad(): L = gpt(ids).logits[0]
print("\\none forward pass, logits shape", tuple(L.shape))
for i in range(ids.shape[1]):
    print(f"  after {gt.decode(ids[0, :i + 1])!r:40} -> {gt.decode(L[i].argmax())!r}")

# 4. T5: three tasks, only the prefix changes.
tt = T5TokenizerFast.from_pretrained("t5-small"); t5 = T5ForConditionalGeneration.from_pretrained("t5-small").eval()
text = "The council approved a new budget that raises spending on public transport."
for prefix in ("translate English to German: ", "summarize: ", "cola sentence: "):
    with torch.no_grad(): out = t5.generate(**tt(prefix + text, return_tensors="pt"), max_new_tokens=30)
    print(f"{prefix:30} -> {tt.decode(out[0], skip_special_tokens=True)}")

# 5. Retrieval: an encoder embedding model against mean-pooled GPT-2 states.
import re
passages = [x for d in DOCS for x in re.split(r"(?<=\\.)\\s+", d)]
qs = {"How fast does the new battery charge?": "six minutes", "Why did ticket volume rise?": "password reset",
      "When does support for the old file format end?": "December", "What did farmers say about wheat?": "wheat",
      "When is entry free at the museum?": "first Sunday", "How often will buses run at peak?": "every ten minutes"}
enc_model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
def gpt_embed(xs):
    out = []
    with torch.no_grad():
        for x in xs:
            h = gpt.transformer(**gt(x, return_tensors="pt")).last_hidden_state[0].mean(0); out.append((h / h.norm()).numpy())
    return np.stack(out)
for name, f in (("MiniLM encoder (22M)", lambda xs: enc_model.encode(xs, normalize_embeddings=True)), ("GPT-2 mean-pooled (124M)", gpt_embed)):
    t = time.perf_counter(); P = f(passages); Q = f(list(qs)); el = time.perf_counter() - t
    hits = sum(any(needle in passages[i] for i in np.argsort(-(P @ q))[:1]) for q, needle in zip(Q, qs.values()))
    print(f"{name:25} recall@1 {hits}/{len(qs)}   embedding time {el:.2f}s")
`,
        out: `BERT  max weight on a future position: 1.0000
GPT-2 max weight on a future position: 0.0000
1 mask(s): 'paris'
2 mask(s): 'paris paris'
5 mask(s): 'the the in -et'

one forward pass, logits shape (6, 50257)
  after 'The'                                    -> '\\n'
  after 'The council'                            -> ' is'
  after 'The council approved'                   -> ' the'
  after 'The council approved the'               -> ' plan'
  after 'The council approved the new'           -> ' law'
  after 'The council approved the new budget'    -> ' on'
translate English to German:   -> Der Rat hat einen neuen Haushalt angenommen, der die Ausgaben für den öffentlichen Verkehr erhöht.
summarize:                     -> the council approves a new budget that raises public transport spending.
cola sentence:                 -> acceptable
MiniLM encoder (22M)      recall@1 5/6   embedding time 0.18s
GPT-2 mean-pooled (124M)  recall@1 1/6   embedding time 2.07s`,
        notes: [
          { t: "p", text: "GPT-2 put exactly 0.0000 on every future position across all 144 heads. BERT had a head putting its entire weight on a future token. The mask is the whole architectural difference between the families, and it is visible in the weights." },
          { t: "p", text: "One mask gave 'paris'. Two gave 'paris paris', because each mask is predicted independently and both choose the same most likely word. Five gave 'the the in -et'. BERT has no way to make the second blank depend on the first, which is why masked prediction does not turn into generation." },
          { t: "p", text: "One GPT-2 forward pass returned 6 × 50,257 logits, a next-token distribution after every prefix, all from a single call. That is what makes teacher-forced training parallel. T5 handled translation, summarisation and an acceptability judgement with identical weights and code; only the prefix changed." },
          { t: "p", text: "For retrieval, the 22M-parameter MiniLM encoder found 5 of 6 answers, while mean-pooled GPT-2 states found 1, and MiniLM took about a tenth of the time. A decoder's hidden states are trained to predict the next token, not to place similar meanings near each other. Without contrastive training they are poor embeddings, whatever the model size." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: using an encoder to generate",
      body: [
        { t: "p", text: "**Symptom.** A prototype tried to generate product descriptions with a BERT model and produced fragments." },
        { t: "p", text: "**Mechanism.** BERT predicts masked tokens independently and cannot choose its output length; it is not a generator." },
        { t: "p", text: "**Fix.** Generation uses a decoder or encoder–decoder model, and BERT is kept for classification and embeddings." }
      ] }
  ],

  takeaways: [
    "BERT's largest attention weight for one token went to a position to its right (0.201); GPT-2 puts exactly 0.0000 on every future position.",
    "Bidirectional attention is what lets BERT predict a word from its right context, which a causal model structurally cannot do.",
    "MLM masks 15% of tokens with an 80/10/10 split to avoid making the model depend on seeing a literal [MASK], which never appears downstream.",
    "BERT gave 'paris' at 0.417 for one mask and 'in le ##y' for three — output length must be fixed in advance and each mask is predicted independently.",
    "Autoregression gets joint coherence from the chain rule; masked prediction has no such factorisation.",
    "One GPT-2 forward pass produces a next-token distribution at every position simultaneously — the parallel training the causal mask makes valid.",
    "Top-p adapts its candidate set to the distribution's shape, which is why it beats fixed top-k as a default.",
    "A 60M T5 translated, summarised and judged grammaticality with no task-specific heads — the task prefix is just text, which is the ancestor of prompting.",
    "Span corruption sits between the other two objectives and allows variable-length spans, unlike BERT's one token per mask.",
    "Decoder-only won on simplicity, scaling and emergent in-context learning — not by being better at embeddings or at source-to-target transformation."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why can't an encoder-only model like BERT generate text?",
      options: ["It is too small to generate fluently", "Masks are fixed and predicted independently", "It lacks any kind of decoder head", "Its vocabulary is too small for output"],
      answer: 1,
      why: "Given one mask it answers 'paris' at 0.417; given three it produced 'in le ##y'. It cannot decide to stop, and nothing makes mask 2 conditional on mask 1. An autoregressive model gets both properties free from the chain rule — it emits an end token when finished and conditions each token on all previous ones." },
    { stem: "Why does MLM use an 80/10/10 split rather than always inserting [MASK]?",
      options: ["To add noise as a form of regularisation", "[MASK] never appears outside pretraining", "To speed up the pretraining process", "To handle variable sequence lengths"],
      answer: 1,
      why: "If every masked position carried a literal [MASK], the model would learn representations conditioned on a token that downstream inputs never contain. Replacing 10% with random tokens and leaving 10% unchanged forces it to build useful representations of real tokens too. It is the train-serve skew problem, designed out of the objective." },
    { stem: "What did T5's text-to-text framing change?",
      options: ["It made the models run faster", "String in, string out for every task", "It introduced bidirectional attention", "It removed the need for fine-tuning"],
      answer: 1,
      why: "A 60M T5 translated into German, summarised, and judged grammaticality with only the prefix changing. Once the task lives in the input string, describing a new task is an inference-time act rather than a training-time one — which is the direct ancestor of prompting." },
    { stem: "Why did the field converge on decoder-only architectures?",
      options: ["They are better at every single task", "One stack scales; in-context learning emerged", "They use much less memory to serve", "Bidirectional attention was found harmful"],
      answer: 1,
      why: "Simplicity and scaling, plus the emergence of few-shot learning from the prompt. It was not a clean win everywhere: encoder-only models are still better and cheaper for embeddings and reranking, and encoder-decoder still suits tasks with a distinct source needing a full bidirectional read, like Whisper's speech-to-text." }
  ] },

  interview: { title: "Interview", sub: "Architecture families", questions: [
    { level: "Core", q: "What is the difference between BERT, GPT and T5?",
      strong: "Attention pattern, then objective, then use case — in that order.",
      answer: [{ t: "p", text: "I'd answer in the order attention pattern, training objective, use case, because the first determines the other two. BERT is encoder-only with bidirectional attention: every token sees the whole sequence, and it's trained with masked language modelling. That makes it excellent for understanding tasks — classification, NER, extractive QA, sentence embeddings — and structurally unable to generate. GPT is decoder-only with causal attention: each token sees only the past, trained on next-token prediction, so it generates, and at scale in-context learning emerges. T5 is encoder-decoder: bidirectional encoder, causal decoder with cross-attention to it, trained with span corruption, and it frames every task as text-to-text. I measured the attention difference directly — on the same sentence, BERT's largest weight for one token went to a position to its right, while GPT-2 placed exactly 0.0000 on every future position. And the consequence is concrete: asked to fill one blank BERT gives 'paris' at 0.417, asked to fill three it gives 'in le ##y', because output length must be fixed in advance and each mask is predicted independently." }] },
    { level: "Core", q: "Why did the industry converge on decoder-only models?",
      strong: "One stack, one objective, and in-context learning emerged for free.",
      answer: [{ t: "p", text: "Three reasons that reinforce each other. Architecturally it's simpler — one stack, one attention pattern, no cross-attention, and the prompt and the output are just positions in the same sequence, so there's no boundary to engineer around. The training objective is next-token prediction on raw text, which needs no labels and therefore scales with however much text you have. And in-context learning emerged: past a certain scale the model performs tasks described in the prompt with no fine-tuning and no task-specific head, which eliminated an entire category of engineering. Before that, deploying five tasks meant five fine-tuned models with five heads; after it, one model and five prompts. I'd be careful not to overstate it though. Encoder-only models are still better and much cheaper for embeddings and reranking — a 110M BERT-style encoder beats a decoder-only model of similar size at producing one good bidirectional representation, because that's what it was built to do. And encoder-decoder still wins where you have a distinct source that benefits from a full bidirectional read before any output starts, which is why Whisper is encoder-decoder. The convergence was on the general-purpose model, not on every task." }] },
    { level: "Senior", q: "You need embeddings for a retrieval system. Which family and why?",
      strong: "Encoder-only, bidirectional, trained with a contrastive objective — not a general LLM.",
      answer: [{ t: "p", text: "Encoder-only, and specifically a model trained for embeddings with a contrastive objective — something like BGE or E5 — rather than a general LLM. Three reasons. Bidirectionality: for a single fixed-size representation of a passage you want every token informed by the whole passage, not just its prefix. A decoder-only model's last-token representation has seen everything, but the earlier tokens haven't, so mean pooling over them mixes representations of very different context. Cost: retrieval means embedding the entire corpus and re-embedding on every update, plus one embedding per query at serving. A 110M encoder is an order of magnitude cheaper than a small LLM, per document, forever. Training objective: masked language modelling alone doesn't give you a good sentence embedding — lesson 3.6's measurement of BERT's final-layer anisotropy is part of why — so you want a model contrastively fine-tuned to put paraphrases close and unrelated text far apart, which is exactly what the sentence-transformers line does. There is a real counter-case worth acknowledging: LLM-based embeddings have become competitive at the top of the leaderboards, and if retrieval quality dominates cost they're worth evaluating. But I'd start with a purpose-built encoder, measure recall@k on my own data, and only move up if the numbers justify the cost." }] }
  ] }
});
