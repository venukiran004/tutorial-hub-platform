/* ============================================================================
   LESSON 6.5 — The Encoder, Traced
   The encoder half of a translation model, computed on real numbers; its
   output becomes the memory every decoder step reads
   (n65.py).
   ========================================================================= */
EC.receiveLesson({
  id: "6.5",

  lede: "**The encoder runs once for the whole translation, and its three output vectors are then read by every decoder step, at every layer, for every generated token.** That asymmetry is the defining property of an encoder-decoder model and the reason it suits translation: the source is read completely and in both directions before a single output word is chosen. This lesson traces the encoder half of a toy English-to-German model, *\"I love AI\"*, with random weights and every number printed.",

  objectives: [
    "Set up an encoder-decoder toy model and read its two vocabularies",
    "Trace the encoder's self-attention on real numbers",
    "Explain why encoder attention is bidirectional and unmasked",
    "Produce the encoder memory and say exactly what consumes it",
    "Explain why the encoder runs once rather than per output token"
  ],

  prerequisites: ["6.4", "4.7"],

  blocks: [

    { t: "h2", n: "01", text: "The task and the toy model", id: "setup" },

    {"kind": "trace", "title": "Two vocabularies, one architecture, and a target vocabulary that includes its own control tokens", "caption": "The source has three words and the target has five — **`<bos>` and `<eos>` are entries in the target vocabulary, not metadata**, which is what lets the decoder *predict* that it should stop. Everything else is minimal by design: **`d_model = 4`, one head, one encoder block, one decoder block.** The task is small enough to follow and structurally complete: **source reading, target writing, and the cross-attention between them.**", "left": "vocabulary", "codeW": 150, "vars": ["entries", "note"], "steps": [{"code": "source", "state": ["I, love, AI", "3 words"], "tone": "good"}, {"code": "target", "state": ["<bos>, <eos>, ich, liebe, KI", "5 - control tokens included"], "changed": [0, 1], "tone": "violet"}, {"code": "model", "state": ["d_model 4, 1 head, 1+1 blocks", "structurally complete"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-6_5-01-0"},



    /* program:1 */ { t: "code", lang: "python", title: "Two vocabularies, two embedding tables (executed)", code: `import numpy as np
np.set_printoptions(precision=3, suppress=True)
SRC = {"I": [1, 0, 1, 0], "love": [0, 1, 0, 1], "AI": [1, 1, -1, 0]}
TGT = {"<bos>": [0, 0, .5, .5], "<eos>": [-.5, -.5, 0, 0], "ich": [1, 0, .5, -.5], "liebe": [0, 1, -.5, .5], "KI": [1, 1, 0, -1]}
source, target = ["I", "love", "AI"], ["ich", "liebe", "KI"]
print(len(SRC), "source words,", len(TGT), "target words, 4 numbers each")`,
      out: `3 source words, 5 target words, 4 numbers each` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Two vocabularies, two embedding tables",
      body: [{ t: "p", text: "The source and target have **separate** embedding tables here, which is the general case — English and German are different vocabularies and a word id means different things in each. Many real translation models share a joint vocabulary across both languages, which lets them share the embedding matrix and helps when the languages have overlapping tokens, but nothing requires it. Note also that the target vocabulary contains `<bos>` and `<eos>`: the decoder needs a token to start from and a token that means *stop*, which lesson 5.1 identified as exactly what an encoder-only model lacks." }] },

    { t: "h2", n: "02", text: "Embedding and position", id: "embed" },

    {"kind": "trace", "title": "The same PE matrix is reused for source, target and every sentence", "caption": "The construction is identical to 6.1's — **and that is the point worth noticing: the positional encoding depends only on position and dimension, never on the token.** So **the same `PE` matrix serves the source and the target, and every sentence the model will ever see.** Which is why it costs zero parameters and why 4.9's extrapolation question is about a formula rather than about data: **nothing in `PE` was fitted to this sentence.**", "left": "token", "codeW": 130, "vars": ["X = embedding + PE"], "steps": [{"code": "I", "state": ["[1.000, 1.000, 1.000, 1.000]"], "tone": "good"}, {"code": "love", "state": ["[0.841, 1.540, 0.010, 2.000]"], "changed": [0], "tone": "good"}, {"code": "AI", "state": ["[1.909, 0.584, -0.980, 1.000]"], "changed": [0], "tone": "good"}, {"code": "and the same PE", "state": ["serves the target too"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-6_5-02-1"},



    /* program:2 */ { t: "code", lang: "python", title: "Embedding plus position (executed)", code: `def pe(n): return np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(n)])
x = np.array([SRC[w] for w in source], float) + pe(3)
for w, row in zip(source, x): print(f"{w:5s}", row)`,
      out: `I     [1. 1. 1. 1.]
love  [0.841 1.54  0.01  2.   ]
AI    [ 1.909  0.584 -0.98   1.   ]` } /* end program:2 */,

    { t: "p", text: "The same construction as lesson 6.1 — the positional encoding is identical because it depends only on position and dimension, never on the token. That is worth noticing: the *same* `PE` matrix is reused for source and target, and for every sentence the model ever sees." },

    { t: "h2", n: "03", text: "Encoder self-attention", id: "selfattn" },

    {"kind": "trace", "title": "Unmasked, so every row is a full distribution over all three source tokens", "caption": "**No triangle here: every source token attends to the whole sentence, including positions after it**, which is the encoder's defining difference from 6.4's decoder and the reason 5.1 lists “cannot generate” against it. The weights are close to uniform (**0.248 to 0.404**, where 0.333 would be exactly even), **because the matrices are random and nothing has been learned yet.**", "left": "query", "codeW": 130, "vars": ["-> I", "-> love", "-> AI"], "steps": [{"code": "I", "state": ["0.304", "0.346", "0.350"], "tone": "accent"}, {"code": "love", "state": ["0.337", "0.369", "0.294"], "changed": [0, 1, 2], "tone": "accent", "note": "sees AI, after it"}, {"code": "AI", "state": ["0.404", "0.348", "0.248"], "changed": [0, 1, 2], "tone": "accent"}, {"code": "upper triangle", "state": ["non-zero - no mask", "-", "-"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-6_5-03-2"},



    /* program:3 */ { t: "code", lang: "python", title: "Encoder self-attention, with no mask (executed)", code: `rng = np.random.default_rng(7)                               # untrained: every weight is a random number
W = lambda rows, cols: rng.normal(0, 0.5, (rows, cols))
softmax = lambda s: np.exp(s - s.max(-1, keepdims=True)) / np.exp(s - s.max(-1, keepdims=True)).sum(-1, keepdims=True)
layernorm = lambda x: (x - x.mean(-1, keepdims=True)) / x.std(-1, keepdims=True)
def attention(q_from, kv_from, w, causal=False):
    Q, K, V = q_from @ w[0], kv_from @ w[1], kv_from @ w[2]
    S = Q @ K.T / 2
    if causal: S = np.where(np.tril(np.ones(S.shape)) == 1, S, -np.inf)
    A = softmax(S)
    return A @ V @ w[3], A
def feed_forward(x, w): return np.maximum(x @ w[0], 0) @ w[1]
enc_attn, enc_ffn = [W(4, 4) for _ in range(4)], [W(4, 8), W(8, 4)]
out, A = attention(x, x, enc_attn)
print("         " + "  ".join(f"{w:>5s}" for w in source))
for w, row in zip(source, A): print(f"{w:6s}", "  ".join(f"{v:5.3f}" for v in row))`,
      out: `             I   love     AI
I      0.304  0.346  0.350
love   0.337  0.369  0.294
AI     0.404  0.348  0.248` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "No zeros anywhere: encoder attention is unmasked",
      body: [{ t: "p", text: "Compare this with every attention matrix so far in the module, which had an upper triangle of exactly zero. Here **row `I` puts 0.350 on `AI`**, a token two positions to its right. The encoder is allowed to look forward because the entire source sentence exists before any processing begins; there is no future to leak. That is the encoder's whole advantage, and it is why *lesson 5.1's* BERT could predict a word from its right context while a causal model could not. In a translation model it matters concretely: German word order differs from English, so deciding how to render the first English word can require having read the last one." }] },

    { t: "h2", n: "04", text: "The encoder memory", id: "memory" },

    {"kind": "trace", "title": "One matrix, computed once, read at every decoding step", "caption": "Six operations, **self-attention, residual, LayerNorm, FFN, residual, LayerNorm**, produce a (3, 4) matrix. And its role is the thing to hold onto: **`memory` is computed once and reused at every decoder step** (6.7 counts one encoder pass against four decoder passes). Each row sums to zero, because the last operation is a LayerNorm.", "left": "source token", "codeW": 130, "vars": ["memory row"], "steps": [{"code": "I", "state": ["[-0.896, 0.664, 1.284, -1.052]"], "tone": "good"}, {"code": "love", "state": ["[-0.971, 1.027, -1.028, 0.972]"], "changed": [0], "tone": "good"}, {"code": "AI", "state": ["[1.539, 0.091, -1.199, -0.431]"], "changed": [0], "tone": "good"}, {"code": "computed", "state": ["once, then reused every step"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-6_5-04-3"},



    /* program:4 */ { t: "code", lang: "python", title: "The encoder memory (executed)", code: `n = layernorm(x + out)
memory = layernorm(n + feed_forward(n, enc_ffn))
for w, row in zip(source, memory): print(f"{w:5s}", row)
print("shape", memory.shape, "= (source words, d_model)")`,
      out: `I     [-0.896  0.664  1.284 -1.052]
love  [-0.971  1.027 -1.028  0.972]
AI    [ 1.539  0.091 -1.199 -0.431]
shape (3, 4) = (source words, d_model)` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "One tensor, read by everything downstream",
      body: [{ t: "p", text: "This 3×4 tensor is the **entire** representation of the English sentence that the decoder will ever see. It is computed once. Every decoder layer, at every generation step, for every output token, projects *this same tensor* into keys and values for cross-attention. The decoder never sees the source tokens, the source embeddings or any intermediate encoder state — only this. Two consequences follow. Cross-attention is cheap after the first step, because `memory @ W_K` and `memory @ W_V` can be computed once and cached, which is the encoder-decoder version of the KV cache from lesson 5.2. And anything the encoder failed to represent is unrecoverable, no matter how good the decoder is." }] },

    { t: "h2", n: "05", text: "Why the encoder runs once", id: "once" },

    { t: "diagram", kind: "flow", title: "Encoder once, decoder per token", cols: 3,
      nodes: [
        { id: "s", text: "Source: I love AI", tone: "accent" },
        { id: "e", text: "Encoder block — runs ONCE", tone: "teal" },
        { id: "m", text: "memory (3 x 4) — fixed for the whole translation", tone: "teal" },
        { id: "d1", text: "Decoder step 1: <bos> -> ich", tone: "violet" },
        { id: "d2", text: "Decoder step 2: <bos> ich -> liebe", tone: "violet" },
        { id: "d3", text: "Decoder step 3: <bos> ich liebe -> KI", tone: "violet" }
      ],
      edges: [["s","e"],["e","m"],["m","d1"],["m","d2"],["m","d3"]] },

    { t: "p", text: "The source does not change while the target is being generated, so nothing about `memory` changes either. A decoder-only model has no equivalent saving — its prompt and its output live in one sequence, so every new token extends the same context that attention must run over. This is part of why encoder-decoder models remain competitive for translation and speech, where there is a clearly distinct source." },

    { t: "h2", n: "06", text: "The block, component by component", id: "block" },

    {"kind": "trace", "title": "Six steps, all shape-preserving, and only one of them mixes tokens", "caption": "Every row is **(3, 4) in and (3, 4) out** — the block never changes the shape, which is what lets blocks stack without adapters. And the “what it achieves” column separates the two kinds of work: **step 3 is the only one that mixes information between tokens**, while the embedding, positional add, FFN and both norms all operate on each row independently. **So an encoder block is one mixing operation surrounded by five per-token ones.**", "left": "step", "codeW": 170, "vars": ["shape", "mixes tokens?"], "steps": [{"code": "1-2: embed + positional", "state": ["(3, 4)", "no"], "tone": "good"}, {"code": "3: self-attention, unmasked", "state": ["(3, 4)", "YES - the only one"], "changed": [1], "tone": "violet"}, {"code": "4: residual + LayerNorm", "state": ["(3, 4)", "no"], "changed": [1], "tone": "good"}, {"code": "5-6: FFN, residual + norm", "state": ["(3, 4)", "no"], "tone": "good"}], "t": "diagram", "id": "dg-6_5-06-4"},



    { t: "table",
      head: ["Step", "Operation", "Shape", "What it achieves"],
      rows: [
        ["1", "Embed source tokens", "(3, 4)", "Ids to vectors"],
        ["2", "Add positional encoding", "(3, 4)", "Inject order into an order-blind mechanism"],
        ["3", "Self-attention, unmasked", "(3, 4)", "Each source token mixes in the whole sentence"],
        ["4", "Residual + LayerNorm", "(3, 4)", "Keep the token present; stabilise the scale"],
        ["5", "FFN", "(3, 4)", "Transform each token independently"],
        ["6", "Residual + LayerNorm", "(3, 4)", "The encoder memory"]
      ] },

    { t: "callout", kind: "note", title: "Two sublayers, exactly as in lesson 4.7",
      body: [{ t: "p", text: "Nothing here is specific to translation. This is the same encoder block from lesson 4.7 — two sublayers, two norms, two residuals, shape preserved throughout at (3, 4). A real model stacks six or more of these and the memory is the last one's output. The only thing that makes it an *encoder* rather than a decoder is the absence of a causal mask and the absence of a cross-attention sublayer." }] },

    { t: "callout", kind: "trap", title: "Re-running the encoder at every decoding step",

      body: [

        { t: "p", text: "The source sequence does not change during decoding, so running the encoder again for each generated token wastes most of the compute." },

        { t: "p", text: "Run the encoder once per input and cache its output for every decoder step and layer." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Trace the encoder", difficulty: "core", minutes: 30,
      requirements: [
        "Run the NumPy and confirm the memory matrix to three decimal places.",
        "Add a causal mask to the encoder's self-attention and see how the memory changes.",
        "Extend the source to four words and confirm the memory shape follows the source, not the target.",
        "Compute memory @ W_K and memory @ W_V once, and verify they are what cross-attention needs.",
        "Replace the FFN with an identity and measure how much the memory changes."
      ],
      hint: "Run the encoder once over the whole source with no mask. Cross-attention then reads that memory at every decoder step, so its keys and values can be computed once and reused.",
      solution: {
        lang: "python", title: "trace_encoder.py",
        code: `"""The module-6 translation toy: "I love AI" -> "ich liebe KI", d_model 4, one head, one block each side.
Embeddings are the lesson's. Its projection and FFN weights are not published, so this version
states its own: identity Q/K/V projections, FFN = ReLU(x + 0.5), output layer tied to the target embeddings."""
import numpy as np
np.set_printoptions(precision=3, suppress=True)
SRC = {"I": [1, 0, 1, 0], "love": [0, 1, 0, 1], "AI": [1, 1, -1, 0], "today": [0, 0, 1, 1]}
TGT_VOCAB = ["<bos>", "<eos>", "ich", "liebe", "KI"]
TGT = np.array([[0, 0, .5, .5], [-.5, -.5, 0, 0], [1, 0, .5, -.5], [0, 1, -.5, .5], [1, 1, 0, -1]], float)

def pe(n): return np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(n)])
def softmax(s): e = np.exp(s - s.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)
def ln(x): return (x - x.mean(-1, keepdims=True)) / np.sqrt(x.var(-1, keepdims=True) + 1e-9)
def attn(q, k, v, causal=False):
    s = q @ k.T / 2.0
    if causal: s = s + np.triu(np.ones((len(q), len(k))), 1) * -1e9
    w = softmax(s); return w @ v, w
def ffn(x, on=True): return np.maximum(x + 0.5, 0) if on else x

def encode(words, causal=False, ffn_on=True):
    x = np.array([SRC[w] for w in words], float) + pe(len(words))
    a, w = attn(x, x, x, causal); n = ln(x + a)
    return ln(n + ffn(n, ffn_on)), w

def decode(tgt_ids, memory, W_out=TGT):
    y = TGT[tgt_ids] + pe(len(tgt_ids))
    a, _ = attn(y, y, y, causal=True); n1 = ln(y + a)
    c, cw = attn(n1, memory, memory); n2 = ln(n1 + c)
    h = ln(n2 + ffn(n2))
    return softmax(h @ W_out.T), cw, h

# ---- the exercise ----
# 1. The memory for "I love AI".
mem, w = encode(["I", "love", "AI"])
print("encoder self-attention (unmasked):\\n", w); print("memory:\\n", mem)

# 2. A causal mask in the encoder: the first token can no longer read the rest of the source.
mem_c, w_c = encode(["I", "love", "AI"], causal=True)
print("\\nwith a causal mask, row 'I' attends to:", w_c[0], "-> memory row 'I' moved by", np.round(np.abs(mem_c[0] - mem[0]).max(), 3))

# 3. A four-word source: memory has one row per source token, whatever the target length.
print("\\nmemory shape for 'I love AI today':", encode(["I", "love", "AI", "today"])[0].shape)

# 4. Cross-attention needs memory @ W_K and memory @ W_V: compute them once per sentence.
WK = np.array([[1, 0, 0, 1], [0, 1, 1, 0], [0, 1, 0, 1], [1, 0, 1, 0]], float); WV = np.eye(4)[:, ::-1]
K_cache, V_cache = mem @ WK, mem @ WV
steps, layers = 10, 6
print(f"\\ncached K, V shapes {K_cache.shape}, {V_cache.shape}; for {steps} decoding steps x {layers} layers "
      f"that saves {steps * layers - layers} of {steps * layers} memory projections")

# 5. Remove the FFN.
mem_noffn, _ = encode(["I", "love", "AI"], ffn_on=False)
print(f"\\nmemory change without the FFN: max {np.abs(mem_noffn - mem).max():.3f}, mean {np.abs(mem_noffn - mem).mean():.3f}")
`,
        out: `encoder self-attention (unmasked):
 [[0.371 0.452 0.177]
 [0.17  0.651 0.179]
 [0.108 0.291 0.601]]
memory:
 [[ 0.119  0.348 -1.604  1.136]
 [-0.339  0.501 -1.426  1.265]
 [ 1.222 -0.135 -1.517  0.431]]

with a causal mask, row 'I' attends to: [1. 0. 0.] -> memory row 'I' moved by 1.604

memory shape for 'I love AI today': (4, 4)

cached K, V shapes (3, 4), (3, 4); for 10 decoding steps x 6 layers that saves 54 of 60 memory projections

memory change without the FFN: max 0.196, mean 0.103`,
        notes: [
          { t: "p", text: "The solution uses its own simple weights (identity Q/K/V, FFN = ReLU(x + 0.5), output tied to the target embeddings), so its numbers differ from the lesson's. Every behaviour the exercise asks about is a property of the architecture and appears with any weights." },
          { t: "p", text: "Unmasked, 'I' reads all three source tokens. With a causal mask it can only read itself (weight 1.0), and its memory row moved by up to 1.6, the largest change of any row. A causal encoder throws away exactly the right-hand context that translation needs, and the first source word suffers most." },
          { t: "p", text: "A four-word source gives a 4×4 memory: one row per source token, independent of how long the translation will be. Its key and value projections are fixed for the whole translation. For 10 decoding steps across 6 layers, caching them saves 54 of 60 projections, the encoder-decoder version of the KV cache. Removing the FFN changed the memory by 0.10 on average and up to 0.20." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: re-running the encoder at every decoding step",
      body: [
        { t: "p", text: "**Symptom.** A translation service's latency grew with output length far faster than expected." },
        { t: "p", text: "**Mechanism.** The implementation re-ran the encoder for every generated token, though the source does not change during decoding." },
        { t: "p", text: "**Fix.** The encoder runs once per request and its output is cached for every decoder step and layer." }
      ] }
  ],

  takeaways: [
    "Source and target have separate embedding tables here; the target vocabulary must include <bos> to start from and <eos> to stop at.",
    "The positional encoding depends only on position and dimension, so the same PE matrix serves source, target and every sentence.",
    "Encoder self-attention is unmasked: row 'I' puts 0.350 on 'AI', two positions to its right, because the whole source exists before processing.",
    "That bidirectionality matters for translation specifically, since target word order can require having read the end of the source.",
    "The encoder memory is a single (3, 4) tensor and is the entire representation of the source the decoder will ever see.",
    "It is computed once and read by every decoder layer at every generation step, so its K and V projections can be cached.",
    "Anything the encoder fails to represent is unrecoverable regardless of decoder quality.",
    "The encoder block is structurally identical to lesson 4.7's: two sublayers, two norms, two residuals, shape preserved at (3, 4) throughout."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why is encoder self-attention unmasked when decoder self-attention is not?",
      options: ["Encoders are shallower than decoders", "The whole source exists up front", "Masking would break the residual", "Encoders use a different softmax"],
      answer: 1,
      why: "Row 'I' put 0.350 on 'AI', two positions to its right. The decoder must be masked because at inference its own future does not exist yet. The source does exist, and for translation reading in both directions is essential: target word order can require having read the end of the source before rendering its beginning." },
    { stem: "What exactly does the decoder receive from the encoder?",
      options: ["The raw source tokens", "One fixed memory tensor", "The encoder's attention weights", "A single summary vector"],
      answer: 1,
      why: "The 3x4 memory is the entire representation of the source the decoder ever sees. It never sees source tokens, source embeddings or intermediate encoder states. That means anything the encoder failed to encode is unrecoverable, and it means the memory's K and V projections can be computed once and reused for every generation step." },
    { stem: "Why does the encoder run only once per translation?",
      options: ["To save memory during decoding", "The source never changes during decoding", "Because the encoder is bidirectional", "It runs once per output token instead"],
      answer: 1,
      why: "Nothing about the source changes during generation, so nothing about its representation changes. That is a saving a decoder-only model cannot have, since its prompt and output occupy one sequence that grows with every token — which is part of why encoder-decoder models remain competitive for translation and speech." },
    { stem: "What makes this an encoder block rather than a decoder block?",
      options: ["It has fewer parameters", "No mask, no cross-attention", "It uses a different FFN", "It lacks residual links"],
      answer: 1,
      why: "Two sublayers, two norms, two residuals, shape preserved throughout — exactly the block from lesson 4.7. A decoder block adds a third sublayer for cross-attention and masks its self-attention, which is why lesson 4.7 measured it at 1.33x the encoder's parameters." }
  ] },

  interview: { title: "Interview", sub: "Encoder-decoder structure", questions: [
    { level: "Core", q: "What does an encoder produce, and who consumes it?",
      strong: "One fixed tensor of contextualised source vectors, read by every decoder layer at every step.",
      answer: [{ t: "p", text: "The encoder produces one tensor — one contextualised vector per source token — and that's the complete representation of the source that the decoder will ever see. In the toy model I traced it was a 3 by 4 matrix for a three-word English sentence. The decoder never sees the source tokens, the source embeddings, or any intermediate encoder state; it only projects that memory tensor into keys and values for cross-attention. Two consequences matter practically. First, the encoder runs once per translation, not once per output token, because the source doesn't change while the target is being generated — so the memory's K and V projections can be computed once and reused for every decoder step, which is the encoder-decoder analogue of a KV cache. Second, and more importantly, anything the encoder fails to represent is unrecoverable. A perfect decoder can't retrieve information the encoder discarded. That's why encoder quality matters disproportionately, and it's an argument for the encoder being bidirectional — it gets to read the whole source before committing to a representation, which a causal model can't do." }] },
    { level: "Senior", q: "Why has encoder-decoder survived for translation when decoder-only won everywhere else?",
      strong: "A distinct source benefits from a full bidirectional read, and the encoder runs once.",
      answer: [{ t: "p", text: "Because translation has a structure that suits the architecture: a clearly distinct source that is complete before any output begins. Two advantages follow. The encoder reads it bidirectionally, so the representation of the first word can depend on the last — which matters in translation specifically, because word order differs between languages and rendering the beginning of a German sentence can require having read the end of the English one. A decoder-only model processing the prompt causally doesn't get that; its representation of an early prompt token never sees later ones. And the encoder runs once, so its cost is amortised across the whole generation rather than paid per token. A decoder-only model's prompt and output share one sequence that grows with every token generated. Where decoder-only wins is generality — one stack, one objective, in-context learning, and everything composes. But for a fixed input-to-output transformation with a distinct source, the encoder-decoder shape is genuinely better matched, which is why Whisper is encoder-decoder for speech and why dedicated translation models often still are. The honest summary is that decoder-only won the general-purpose model, not every task." }] },
    { level: "Senior", q: "You are debugging a translation model that drops content from long source sentences. Where do you look?",
      strong: "The encoder and the cross-attention alignment — the decoder can only use what the encoder kept.",
      answer: [{ t: "p", text: "I'd look at the encoder side first, because the decoder can only use what the memory contains. The specific artefact to inspect is the cross-attention matrix, which is target length by source length — an alignment map showing which source positions each output token drew from. If content is being dropped, the usual signature is source positions that receive essentially no attention from any output token across the whole generation. Those are the parts the decoder never consulted. That tells you where to look but not why, so then I'd separate two causes. Either the decoder isn't attending to those positions even though the encoder represented them — a decoder or alignment problem, and things like coverage penalties exist precisely for this. Or the encoder didn't represent them usefully in the first place, which I'd probe by checking whether the memory vectors for those positions are distinguishable from each other at all, or whether they've collapsed toward a common value. I'd also check length: if the model was trained mostly on short sentences, long ones are out of distribution for both the positional encoding and the attention patterns, and the failure may be a length-generalisation problem rather than a content one. Cross-attention being a rectangular, inspectable matrix is the biggest debugging advantage an encoder-decoder model has over a decoder-only one." }] }
  ] }
});
