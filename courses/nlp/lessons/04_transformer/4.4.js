/* ============================================================================
   LESSON 4.4 — Multi-Head Attention
   ========================================================================= */
EC.receiveLesson({
  id: "4.4",

  lede: "**Going from 1 head to 64 changes the parameter count by exactly zero.** Multi-head attention is a reshape, not extra capacity — `h × d_k = d_model` always, so the projections are `4 × d_model²` whatever `h` is. What the split buys is *independent* attention patterns, and they are real: probing BERT, layer 3 head 5 turned out to be a clean previous-token head, sending 0.7165 of its weight one position back. But the tidy story of one head per linguistic relationship does not survive contact with the data, as the rest of this lesson shows.",

  objectives: [
    "Write multi-head attention and trace every reshape",
    "Show that head count does not change the parameter count",
    "Explain what splitting into heads actually buys",
    "Probe a trained model's heads and identify an interpretable one",
    "Recognise attention sinks and why they complicate head interpretation"
  ],

  prerequisites: ["4.3"],

  blocks: [

    { t: "h2", n: "01", text: "The definition", id: "definition" },

    {"kind": "flow", "title": "Nobody implements h separate projections", "caption": "The equation says run attention `h` times on different learned projections, concatenate, and pass through `Wᴼ`. **In practice there is one `d_model × d_model` matrix per role, projected once and then *reshaped* into heads — mathematically identical and far faster**, because it is one large matrix multiply instead of `h` small ones. Which is worth knowing when reading an implementation: **the heads are a `view()` on a tensor, not a list of modules**, so there is nothing per-head to inspect except a slice.", "cols": 3, "nodes": [{"id": "e", "label": "The equation: h separate projections", "sub": "head_i = Attention(QW_i, ...)", "tone": "accent"}, {"id": "o", "label": "The code: ONE d_model x d_model per role", "sub": "then reshape into heads", "tone": "good"}, {"id": "i", "label": "Mathematically identical", "sub": "and one big matmul, not h small", "tone": "good"}, {"id": "v", "label": "So a head is a view(), not a module", "sub": "nothing per-head to inspect", "tone": "violet"}, {"id": "w", "label": "W_O then mixes the concatenated heads", "sub": "one more d_model x d_model", "tone": "accent"}], "edges": [["e", "o"], ["o", "i"], ["i", "v"], ["o", "w"]], "t": "diagram", "id": "dg-4_4-01-0"},








    { t: "math", tex: "\\text{MultiHead}(Q,K,V) = \\text{Concat}(\\text{head}_1, \\ldots, \\text{head}_h)\\,W^{O}, \\qquad \\text{head}_i = \\text{Attention}(QW_i^{Q}, KW_i^{K}, VW_i^{V})" },

    { t: "p", text: "Run attention `h` times on different learned projections of the same input, concatenate the results, and pass them through one more linear layer. In practice nobody implements `h` separate projections — one `d_model × d_model` matrix per role is projected and then *reshaped* into heads, which is mathematically identical and far faster." },

    { t: "h2", n: "02", text: "The implementation", id: "implementation" },

    { t: "code", lang: "python", title: "the MultiHeadAttention", code:
"class MultiHeadAttention(nn.Module):\n    def __init__(self, d_model, n_heads, dropout=0.1):\n        super().__init__()\n        assert d_model % n_heads == 0\n        self.d_k = d_model // n_heads\n        self.n_heads = n_heads\n        self.W_Q = nn.Linear(d_model, d_model)\n        self.W_K = nn.Linear(d_model, d_model)\n        self.W_V = nn.Linear(d_model, d_model)\n        self.W_O = nn.Linear(d_model, d_model)\n        self.dropout = nn.Dropout(dropout)\n\n    def forward(self, Q, K, V, mask=None):\n        B = Q.size(0)\n        # (B, seq, d_model) -> (B, n_heads, seq, d_k)\n        Q = self.W_Q(Q).view(B, -1, self.n_heads, self.d_k).transpose(1, 2)\n        K = self.W_K(K).view(B, -1, self.n_heads, self.d_k).transpose(1, 2)\n        V = self.W_V(V).view(B, -1, self.n_heads, self.d_k).transpose(1, 2)\n\n        scores = torch.matmul(Q, K.transpose(-2, -1)) / math.sqrt(self.d_k)\n        if mask is not None:\n            scores = scores.masked_fill(mask == 0, float('-inf'))\n        weights = self.dropout(torch.softmax(scores, dim=-1))\n\n        context = torch.matmul(weights, V)          # (B, n_heads, seq, d_k)\n        context = context.transpose(1, 2).contiguous() \\\n                         .view(B, -1, self.n_heads * self.d_k)\n        return self.W_O(context), weights",
      caption: "The `.contiguous()` before `.view()` is required, not decorative — `transpose` returns a non-contiguous view and `view` refuses to operate on one." },

    /* program:after:the MultiHeadAttention */ { t: "code", lang: "python", title: "Shapes and parameters (executed)", code: `torch.manual_seed(0)
mha = MultiHeadAttention(512, 8).eval()
x = torch.randn(2, 10, 512)
out, weights = mha(x, x, x)
print("input ", tuple(x.shape), "  output ", tuple(out.shape), "  weights", tuple(weights.shape))
print("every row of weights sums to 1:", torch.allclose(weights.sum(-1), torch.ones(2, 8, 10)))
print(f"parameters {sum(p.numel() for p in mha.parameters()):,} = 4 x 512 x 512 weights + 4 x 512 biases")`,
      out: `input  (2, 10, 512)   output  (2, 10, 512)   weights (2, 8, 10, 10)
every row of weights sums to 1: True
parameters 1,050,624 = 4 x 512 x 512 weights + 4 x 512 biases` } /* end program:after:the MultiHeadAttention */,

    { t: "p", text: "The weights tensor is `(batch, heads, seq, seq)`: one complete attention map per head, which is what makes head-level interpretation possible. The four projections hold 1,048,576 weights, and `nn.Linear` adds 2,048 biases, for 1,050,624 in total." },

    { t: "diagram", kind: "flow", title: "The reshape, step by step", cols: 3,
      nodes: [
        { id: "x", text: "X: (B, seq, 512)", tone: "accent" },
        { id: "p", text: "W_Q, W_K, W_V: still (B, seq, 512)", tone: "accent" },
        { id: "v", text: "view: (B, seq, 8, 64)", tone: "violet" },
        { id: "t", text: "transpose: (B, 8, seq, 64)", tone: "violet" },
        { id: "a", text: "attention per head, in parallel", tone: "teal" },
        { id: "c", text: "transpose and view back: (B, seq, 512)", tone: "teal" },
        { id: "o", text: "W_O: (B, seq, 512)", tone: "good" }
      ],
      edges: [["x","p"],["p","v"],["v","t"],["t","a"],["a","c"],["c","o"]] },

    { t: "h2", n: "03", text: "Heads are free", id: "free" },

    {"kind": "trace", "title": "One head or sixty-four, the parameter count is identical", "caption": "**`d_k = d_model / h`, so the Q/K/V projections are always `d_model × d_model` in total — 262,144 each — and the count is 1,048,576 whatever `h` is.** Which is the reason multi-head attention was free to adopt: **more heads is not more capacity, it is the same capacity partitioned differently.** And it does cost something the table cannot show — **each head works in a `d_k`-dimensional subspace, so 64 heads means 8 dimensions per head**, which is too few to represent much.", "left": "h", "codeW": 120, "vars": ["d_k", "Q/K/V each", "total"], "steps": [{"code": "1", "state": ["512", "262,144", "1,048,576"], "tone": "good"}, {"code": "8", "state": ["64", "262,144", "1,048,576"], "changed": [0], "tone": "good", "note": "the usual choice"}, {"code": "16", "state": ["32", "262,144", "1,048,576"], "changed": [0], "tone": "good"}, {"code": "64", "state": ["8", "262,144", "1,048,576"], "changed": [0], "tone": "crit", "note": "8 dims per head"}], "t": "diagram", "id": "dg-4_4-03-1"},








    /* program:1 */ { t: "code", lang: "python", title: "The same layer cut into 1 to 64 heads (executed)", code: `for h in (1, 2, 4, 8, 16, 64):
    layer = MultiHeadAttention(512, h)
    print(f"{h:2d} heads of {layer.d_k:3d} dimensions: {sum(p.numel() for p in layer.parameters()):,} parameters")`,
      out: ` 1 heads of 512 dimensions: 1,050,624 parameters
 2 heads of 256 dimensions: 1,050,624 parameters
 4 heads of 128 dimensions: 1,050,624 parameters
 8 heads of  64 dimensions: 1,050,624 parameters
16 heads of  32 dimensions: 1,050,624 parameters
64 heads of   8 dimensions: 1,050,624 parameters` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "The head count is a partition, not an addition",
      body: [{ t: "p", text: "Because `h × d_k = d_model` by construction, the projection matrices are `d_model × d_model` no matter how you slice them. Eight heads of 64 dimensions and one head of 512 use **identical** parameter counts and nearly identical arithmetic. So multi-head attention is not more expressive in the capacity sense — the extra structure comes entirely from computing `h` *separate* softmaxes instead of one. A single head must produce one attention distribution, which is one answer to \"what is relevant here\". Eight heads produce eight, and `W_O` learns how to combine them. The constraint is what creates the diversity." }] },

    { t: "callout", kind: "tradeoff", title: "But d_k shrinks as h grows",
      body: [{ t: "p", text: "At `h = 64` each head has `d_k = 8`. A query-key comparison in 8 dimensions is a much blunter instrument than one in 64 — there is simply less room to encode what a token is looking for, and the scores become noisier. That is the real cost of more heads, and it is why 8 to 16 is the usual range for `d_model = 512` to `1024` rather than 64. Empirically, many trained heads turn out to be prunable with little loss, which suggests the useful number is lower than the configured one." }] },

    { t: "h2", n: "04", text: "Do heads really specialise?", id: "specialise" },

    {"kind": "trace", "title": "Eight of twelve heads send most of their weight to [SEP]", "caption": "The claim under test is that head 1 learns syntax, head 2 semantics, head 3 proximity, head 4 coreference. **What layer 4 of `bert-base-uncased` actually does on a centre-embedded sentence: head 3 puts 0.7180 of its weight on `[SEP]` with an entropy of 0.7883, and most heads are in the same regime.** These are **attention sinks** — a head with nothing to contribute parks its mass on a token that carries no content. **The tidy division of labour is not what the weights show.**", "left": "layer 4, head", "codeW": 140, "vars": ["mean offset", "entropy", "-> [SEP]"], "steps": [{"code": "0", "state": ["3.44", "1.4482", "0.5157"], "tone": "warn"}, {"code": "3", "state": ["4.09", "0.7883", "0.7180"], "changed": [0, 1, 2], "tone": "crit", "note": "a sink"}, {"code": "10", "state": ["0.87", "1.6155", "0.3588"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "11", "state": ["3.11", "1.0731", "0.5324"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "1 (the most diffuse)", "state": ["0.48", "2.1780", "0.2083"], "changed": [0, 1, 2], "tone": "accent"}], "t": "diagram", "id": "dg-4_4-04-2"},








    { t: "p", text: "It is commonly claimed head 1 learns syntax, head 2 semantics, head 3 proximity, head 4 coreference. That is a testable claim, so I ran a sentence with a centre-embedded clause through `bert-base-uncased` with `output_attentions=True` and summarised every head." },

    /* program:2 */ { t: "code", lang: "python", title: "What BERT's fourth layer looks at (executed)", code: `from transformers import AutoModel, AutoTokenizer
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
bert = AutoModel.from_pretrained("bert-base-uncased", attn_implementation="eager").eval()
batch = tok("The cat that the dog chased sat on the mat quietly.", return_tensors="pt")
toks = tok.convert_ids_to_tokens(batch["input_ids"][0]); n = len(toks)
with torch.no_grad():
    A = torch.stack(bert(**batch, output_attentions=True).attentions)[:, 0]          # (layer, head, query, key)
pos = torch.arange(n).float()
def summary(a):
    """Mean offset of what is attended to, mean entropy, and the share sent to [CLS], [SEP] and the token itself."""
    offset = (a @ pos - pos).mean(); entropy = -(a * a.clamp_min(1e-12).log()).sum(-1).mean()
    return f"{offset:6.2f}   {entropy:7.4f}   {a[:, 0].mean():.4f}   {a[:, -1].mean():.4f}   {a.diagonal().mean():.4f}"
print(toks); print("layers, heads, queries, keys:", tuple(A.shape))
print("head   offset   entropy   [CLS]    [SEP]    itself")
for h in range(12): print(f"{h:4d}   {summary(A[4, h])}")`,
      out: `['[CLS]', 'the', 'cat', 'that', 'the', 'dog', 'chased', 'sat', 'on', 'the', 'mat', 'quietly', '.', '[SEP]']
layers, heads, queries, keys: (12, 12, 14, 14)
head   offset   entropy   [CLS]    [SEP]    itself
   0     3.44    1.4482   0.0196   0.5157   0.0846
   1     0.48    2.1780   0.0175   0.2083   0.1119
   2     2.65    1.6884   0.0829   0.5097   0.0832
   3     4.09    0.7883   0.0160   0.7180   0.2173
   4     2.51    1.7608   0.0277   0.4624   0.1155
   5     3.10    0.9155   0.0251   0.4348   0.0889
   6     2.47    1.6805   0.0277   0.4503   0.0919
   7     3.57    1.0854   0.0682   0.6415   0.0857
   8     3.50    1.5738   0.0531   0.5152   0.1002
   9     1.89    1.8671   0.1040   0.4210   0.1168
  10     0.87    1.6155   0.0591   0.3588   0.0893
  11     3.11    1.0731   0.0425   0.5324   0.0906` } /* end program:2 */,

    { t: "callout", kind: "crit", title: "Most of layer 4 is pointing at [SEP]",
      body: [{ t: "p", text: "Head 3 sends **71.8%** of its attention mass to the `[SEP]` token. Most other heads in the layer send 35–53%. `[SEP]` carries no content — it is a structural marker — so these heads are not attending to anything meaningful. This is the **attention sink**: when a head has nothing it wants to attend to for a given token, softmax still forces its weights to sum to 1, so the mass has to go somewhere, and models learn to dump it on a semantically empty position. Tracing further, head 0 at layer 11 sends **86.4%** to `[SEP]`. Any interpretation of \"what this head does\" has to account for the sink first, and the neat one-relationship-per-head story does not." }] },

    /* trace:heads — generated by .build/nlp/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "grid",
      title: "Four heads of BERT on one sentence",
      caption: "Row = the word that is reading, column = the word it reads from. Green cells hold at least 0.30, faded cells less than 0.05. Real weights from bert-base-uncased.",
      hint: "Four steps",
      frames: [
        {
          label: "next word",
          rowLabels: ["[CLS]", "the", "doctor", "told", "the", "nurse", "that", "she", "was", "late", "[SEP]"],
          colLabels: ["[CLS]", "the", "doctor", "told", "the", "nurse", "that", "she", "was", "late", "[SEP]"],
          cells: [
            ["0.72", "0.02", "0.01", "0.03", "0.02", "0.01", "0.01", "0.01", "0.01", "0.01", "0.15"],
            ["0.00", "0.00", "1.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
            ["0.00", "0.00", "0.00", "1.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
            ["0.00", "0.00", "0.00", "0.00", "1.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "1.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "1.00", "0.00", "0.00", "0.00", "0.00"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "1.00", "0.00", "0.00", "0.00"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "1.00", "0.00", "0.00"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "1.00", "0.00"],
            ["0.01", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.99"],
            ["0.99", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.01"]
          ],
          good: [[0, 0], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 0]],
          dim: [
            [0, 1],
            [0, 2],
            [0, 3],
            [0, 4],
            [0, 5],
            [0, 6],
            [0, 7],
            [0, 8],
            [0, 9],
            [1, 0],
            [1, 1],
            [1, 3],
            [1, 4],
            [1, 5],
            [1, 6],
            [1, 7],
            [1, 8],
            [1, 9],
            [1, 10],
            [2, 0],
            [2, 1],
            [2, 2],
            [2, 4],
            [2, 5],
            [2, 6],
            [2, 7],
            [2, 8],
            [2, 9],
            [2, 10],
            [3, 0],
            [3, 1],
            [3, 2],
            [3, 3],
            [3, 5],
            [3, 6],
            [3, 7],
            [3, 8],
            [3, 9],
            [3, 10],
            [4, 0],
            [4, 1],
            [4, 2],
            [4, 3],
            [4, 4],
            [4, 6],
            [4, 7],
            [4, 8],
            [4, 9],
            [4, 10],
            [5, 0],
            [5, 1],
            [5, 2],
            [5, 3],
            [5, 4],
            [5, 5],
            [5, 7],
            [5, 8],
            [5, 9],
            [5, 10],
            [6, 0],
            [6, 1],
            [6, 2],
            [6, 3],
            [6, 4],
            [6, 5],
            [6, 6],
            [6, 8],
            [6, 9],
            [6, 10],
            [7, 0],
            [7, 1],
            [7, 2],
            [7, 3],
            [7, 4],
            [7, 5],
            [7, 6],
            [7, 7],
            [7, 9],
            [7, 10],
            [8, 0],
            [8, 1],
            [8, 2],
            [8, 3],
            [8, 4],
            [8, 5],
            [8, 6],
            [8, 7],
            [8, 8],
            [8, 10],
            [9, 0],
            [9, 1],
            [9, 2],
            [9, 3],
            [9, 4],
            [9, 5],
            [9, 6],
            [9, 7],
            [9, 8],
            [9, 9],
            [10, 1],
            [10, 2],
            [10, 3],
            [10, 4],
            [10, 5],
            [10, 6],
            [10, 7],
            [10, 8],
            [10, 9],
            [10, 10]
          ],
          vars: "BERT-base, layer 2, head 9 (counted from 0)",
          note: "**A position head.** Each word puts nearly all its weight on the word after it. It ignores meaning completely."
        },
        {
          label: "previous word",
          rowLabels: ["[CLS]", "the", "doctor", "told", "the", "nurse", "that", "she", "was", "late", "[SEP]"],
          colLabels: ["[CLS]", "the", "doctor", "told", "the", "nurse", "that", "she", "was", "late", "[SEP]"],
          cells: [
            ["0.59", "0.08", "0.01", "0.02", "0.09", "0.01", "0.03", "0.03", "0.05", "0.02", "0.08"],
            ["1.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
            ["0.66", "0.21", "0.07", "0.01", "0.00", "0.01", "0.02", "0.01", "0.00", "0.00", "0.01"],
            ["0.51", "0.15", "0.23", "0.04", "0.04", "0.00", "0.01", "0.00", "0.01", "0.00", "0.00"],
            ["0.11", "0.00", "0.02", "0.84", "0.02", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
            ["0.29", "0.01", "0.01", "0.05", "0.52", "0.08", "0.01", "0.02", "0.01", "0.01", "0.00"],
            ["0.05", "0.00", "0.00", "0.02", "0.09", "0.73", "0.08", "0.01", "0.01", "0.00", "0.01"],
            ["0.08", "0.01", "0.00", "0.00", "0.01", "0.02", "0.87", "0.01", "0.01", "0.00", "0.00"],
            ["0.09", "0.00", "0.00", "0.00", "0.00", "0.00", "0.10", "0.75", "0.02", "0.01", "0.02"],
            ["0.29", "0.00", "0.00", "0.00", "0.00", "0.00", "0.01", "0.06", "0.59", "0.02", "0.02"],
            ["0.93", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.03", "0.04"]
          ],
          good: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 3], [5, 4], [6, 5], [7, 6], [8, 7], [9, 8], [10, 0]],
          dim: [
            [0, 2],
            [0, 3],
            [0, 5],
            [0, 6],
            [0, 7],
            [0, 9],
            [1, 1],
            [1, 2],
            [1, 3],
            [1, 4],
            [1, 5],
            [1, 6],
            [1, 7],
            [1, 8],
            [1, 9],
            [1, 10],
            [2, 3],
            [2, 4],
            [2, 5],
            [2, 6],
            [2, 7],
            [2, 8],
            [2, 9],
            [2, 10],
            [3, 3],
            [3, 4],
            [3, 5],
            [3, 6],
            [3, 7],
            [3, 8],
            [3, 9],
            [3, 10],
            [4, 1],
            [4, 2],
            [4, 4],
            [4, 5],
            [4, 6],
            [4, 7],
            [4, 8],
            [4, 9],
            [4, 10],
            [5, 1],
            [5, 2],
            [5, 6],
            [5, 7],
            [5, 8],
            [5, 9],
            [5, 10],
            [6, 1],
            [6, 2],
            [6, 3],
            [6, 7],
            [6, 8],
            [6, 9],
            [6, 10],
            [7, 1],
            [7, 2],
            [7, 3],
            [7, 4],
            [7, 5],
            [7, 7],
            [7, 8],
            [7, 9],
            [7, 10],
            [8, 1],
            [8, 2],
            [8, 3],
            [8, 4],
            [8, 5],
            [8, 8],
            [8, 9],
            [8, 10],
            [9, 1],
            [9, 2],
            [9, 3],
            [9, 4],
            [9, 5],
            [9, 6],
            [9, 9],
            [9, 10],
            [10, 1],
            [10, 2],
            [10, 3],
            [10, 4],
            [10, 5],
            [10, 6],
            [10, 7],
            [10, 8],
            [10, 9],
            [10, 10]
          ],
          vars: "BERT-base, layer 1, head 4 (counted from 0)",
          note: "**The mirror image**, less strict: from the second *the* onwards, each word looks mostly at the one before it. The first words look at `[CLS]`."
        },
        {
          label: "separator",
          rowLabels: ["[CLS]", "the", "doctor", "told", "the", "nurse", "that", "she", "was", "late", "[SEP]"],
          colLabels: ["[CLS]", "the", "doctor", "told", "the", "nurse", "that", "she", "was", "late", "[SEP]"],
          cells: [
            ["0.02", "0.03", "0.03", "0.10", "0.02", "0.01", "0.09", "0.04", "0.05", "0.12", "0.50"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.01", "0.00", "0.00", "0.00", "0.01", "0.97"],
            ["0.00", "0.00", "0.02", "0.00", "0.00", "0.01", "0.00", "0.00", "0.00", "0.00", "0.96"],
            ["0.00", "0.00", "0.00", "0.01", "0.00", "0.00", "0.00", "0.00", "0.00", "0.01", "0.97"],
            ["0.00", "0.00", "0.01", "0.00", "0.00", "0.02", "0.00", "0.00", "0.00", "0.02", "0.95"],
            ["0.00", "0.00", "0.02", "0.00", "0.00", "0.07", "0.00", "0.00", "0.00", "0.00", "0.91"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.01", "0.98"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.02", "0.97"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.01", "0.00", "0.00", "0.03", "0.09", "0.87"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.01", "0.00", "0.00", "0.01", "0.20", "0.78"],
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.99"]
          ],
          good: [
            [0, 10],
            [1, 10],
            [2, 10],
            [3, 10],
            [4, 10],
            [5, 10],
            [6, 10],
            [7, 10],
            [8, 10],
            [9, 10],
            [10, 10]
          ],
          dim: [
            [0, 0],
            [0, 1],
            [0, 2],
            [0, 4],
            [0, 5],
            [0, 7],
            [1, 0],
            [1, 1],
            [1, 2],
            [1, 3],
            [1, 4],
            [1, 5],
            [1, 6],
            [1, 7],
            [1, 8],
            [1, 9],
            [2, 0],
            [2, 1],
            [2, 2],
            [2, 3],
            [2, 4],
            [2, 5],
            [2, 6],
            [2, 7],
            [2, 8],
            [2, 9],
            [3, 0],
            [3, 1],
            [3, 2],
            [3, 3],
            [3, 4],
            [3, 5],
            [3, 6],
            [3, 7],
            [3, 8],
            [3, 9],
            [4, 0],
            [4, 1],
            [4, 2],
            [4, 3],
            [4, 4],
            [4, 5],
            [4, 6],
            [4, 7],
            [4, 8],
            [4, 9],
            [5, 0],
            [5, 1],
            [5, 2],
            [5, 3],
            [5, 4],
            [5, 6],
            [5, 7],
            [5, 8],
            [5, 9],
            [6, 0],
            [6, 1],
            [6, 2],
            [6, 3],
            [6, 4],
            [6, 5],
            [6, 6],
            [6, 7],
            [6, 8],
            [6, 9],
            [7, 0],
            [7, 1],
            [7, 2],
            [7, 3],
            [7, 4],
            [7, 5],
            [7, 6],
            [7, 7],
            [7, 8],
            [7, 9],
            [8, 0],
            [8, 1],
            [8, 2],
            [8, 3],
            [8, 4],
            [8, 5],
            [8, 6],
            [8, 7],
            [8, 8],
            [9, 0],
            [9, 1],
            [9, 2],
            [9, 3],
            [9, 4],
            [9, 5],
            [9, 6],
            [9, 7],
            [9, 8],
            [10, 0],
            [10, 1],
            [10, 2],
            [10, 3],
            [10, 4],
            [10, 5],
            [10, 6],
            [10, 7],
            [10, 8],
            [10, 9]
          ],
          vars: "BERT-base, layer 10, head 1 (counted from 0)",
          note: "**A head that mostly reads `[SEP]`.** This pattern is common in later layers. `[SEP]` carries little content, so it acts as a place to put attention when the head has nothing to add."
        },
        {
          label: "pronoun",
          rowLabels: ["[CLS]", "the", "doctor", "told", "the", "nurse", "that", "she", "was", "late", "[SEP]"],
          colLabels: ["[CLS]", "the", "doctor", "told", "the", "nurse", "that", "she", "was", "late", "[SEP]"],
          cells: [
            ["0.78", "0.02", "0.00", "0.02", "0.02", "0.01", "0.02", "0.01", "0.01", "0.00", "0.11"],
            ["0.20", "0.13", "0.03", "0.03", "0.17", "0.03", "0.21", "0.02", "0.02", "0.05", "0.10"],
            ["0.37", "0.03", "0.01", "0.04", "0.03", "0.01", "0.36", "0.02", "0.05", "0.01", "0.08"],
            ["0.04", "0.01", "0.01", "0.02", "0.01", "0.01", "0.82", "0.00", "0.03", "0.03", "0.03"],
            ["0.34", "0.12", "0.01", "0.02", "0.16", "0.02", "0.18", "0.02", "0.03", "0.02", "0.09"],
            ["0.44", "0.02", "0.00", "0.01", "0.02", "0.03", "0.12", "0.21", "0.02", "0.01", "0.11"],
            ["0.47", "0.04", "0.00", "0.03", "0.03", "0.01", "0.08", "0.03", "0.03", "0.08", "0.20"],
            ["0.09", "0.03", "0.05", "0.03", "0.02", "0.51", "0.03", "0.05", "0.03", "0.06", "0.10"],
            ["0.10", "0.04", "0.06", "0.42", "0.03", "0.05", "0.06", "0.03", "0.07", "0.08", "0.07"],
            ["0.57", "0.03", "0.00", "0.11", "0.03", "0.01", "0.07", "0.02", "0.05", "0.02", "0.08"],
            ["0.81", "0.02", "0.00", "0.00", "0.02", "0.00", "0.00", "0.00", "0.00", "0.00", "0.13"]
          ],
          good: [[0, 0], [2, 0], [2, 6], [3, 6], [4, 0], [5, 0], [6, 0], [7, 5], [8, 3], [9, 0], [10, 0]],
          dim: [
            [0, 1],
            [0, 2],
            [0, 3],
            [0, 4],
            [0, 5],
            [0, 6],
            [0, 7],
            [0, 8],
            [0, 9],
            [1, 2],
            [1, 3],
            [1, 5],
            [1, 7],
            [1, 8],
            [2, 1],
            [2, 2],
            [2, 3],
            [2, 4],
            [2, 5],
            [2, 7],
            [2, 9],
            [3, 0],
            [3, 1],
            [3, 2],
            [3, 3],
            [3, 4],
            [3, 5],
            [3, 7],
            [3, 8],
            [3, 9],
            [3, 10],
            [4, 2],
            [4, 3],
            [4, 5],
            [4, 7],
            [4, 8],
            [4, 9],
            [5, 1],
            [5, 2],
            [5, 3],
            [5, 4],
            [5, 5],
            [5, 8],
            [5, 9],
            [6, 1],
            [6, 2],
            [6, 3],
            [6, 4],
            [6, 5],
            [6, 7],
            [6, 8],
            [7, 1],
            [7, 3],
            [7, 4],
            [7, 6],
            [7, 8],
            [8, 1],
            [8, 4],
            [8, 7],
            [9, 1],
            [9, 2],
            [9, 4],
            [9, 5],
            [9, 7],
            [9, 9],
            [10, 1],
            [10, 2],
            [10, 3],
            [10, 4],
            [10, 5],
            [10, 6],
            [10, 7],
            [10, 8],
            [10, 9]
          ],
          vars: "BERT-base, layer 2, head 8 (counted from 0)",
          note: "**Who is *she*?** This head gives *nurse* 0.51 and *doctor* 0.05 from *she*. The sentence is ambiguous, and it is tempting to read this as the model choosing the nurse. Do not: one head is not the model's decision. To study that choice, mask or change inputs and measure the output."
        }
      ]
    },
    /* end trace:heads */

    { t: "h2", n: "05", text: "A head that does something legible", id: "legible" },

    {"kind": "trace", "title": "One head, found by search, that reads the previous token", "caption": "**Searching all 144 heads for the highest average weight on the immediately preceding token found layer 3, head 5 at mean weight 0.7165** — and its per-token behaviour is clean: `on → sat` at 0.984, `sat → chased` at 0.941, `that → cat` at 0.967. **So genuinely interpretable heads do exist; they are found by searching rather than by reading a diagram.** The first two rows show the boundary condition — **the first content tokens have no previous token to read, so they fall back to `[CLS]`.**", "left": "token", "codeW": 140, "vars": ["attends to", "weight"], "steps": [{"code": "the / cat", "state": ["[CLS]", "0.856 / 0.663"], "tone": "warn", "note": "no previous token"}, {"code": "that", "state": ["cat", "0.967"], "changed": [0, 1], "tone": "good"}, {"code": "chased", "state": ["dog", "0.732"], "changed": [0, 1], "tone": "good"}, {"code": "sat", "state": ["chased", "0.941"], "changed": [0, 1], "tone": "good"}, {"code": "on", "state": ["sat", "0.984"], "changed": [0, 1], "tone": "good", "note": "mean 0.7165 overall"}], "t": "diagram", "id": "dg-4_4-05-3"},








    { t: "p", text: "Sinks are the common case, but genuinely interpretable heads do exist. Searching all 144 heads for the one with the highest average weight on the immediately preceding token found a clean example." },

    /* program:3 */ { t: "code", lang: "python", title: "Search all 144 heads for one that looks at the previous token (executed)", code: `previous = A.diagonal(offset=-1, dim1=2, dim2=3).mean(-1)          # average weight on the token just before
layer, head = divmod(previous.argmax().item(), 12)
print(f"strongest: layer {layer}, head {head}, mean weight {previous.max():.4f}")
for i in range(1, 9):
    j = A[layer, head, i].argmax().item()
    print(f"  {toks[i]:8s} -> {toks[j]:8s} {A[layer, head, i, j]:.3f}")`,
      out: `strongest: layer 3, head 5, mean weight 0.7165
  the      -> [CLS]    0.856
  cat      -> [CLS]    0.663
  that     -> cat      0.967
  the      -> that     0.959
  dog      -> the      0.621
  chased   -> dog      0.732
  sat      -> chased   0.941
  on       -> sat      0.984` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "An induction-style head, found empirically",
      body: [{ t: "p", text: "From *that* onward, every token attends to the one immediately before it, at weights between 0.62 and 0.98. This head is implementing \"look at the previous token\" as a reusable primitive — one of the building blocks the mechanistic-interpretability literature identifies, and a component of the induction circuits that let models copy repeated patterns. Note it is a *positional* relationship, not a semantic one, and note also that the first two tokens fall back to `[CLS]`, because there is no meaningful previous token for them. Even the clean head has a sink." }] },

    /* program:4 */ { t: "code", lang: "python", title: "How alike are the heads of one layer? (executed)", code: `flat = F.normalize(A[4].flatten(1), dim=1)
pairs = (flat @ flat.T)[torch.triu_indices(12, 12, 1).unbind()]
print(f"{len(pairs)} pairs of heads, cosine between attention maps: mean {pairs.mean():.4f}, lowest {pairs.min():.4f}, highest {pairs.max():.4f}")`,
      out: `66 pairs of heads, cosine between attention maps: mean 0.7132, lowest 0.4511, highest 0.9004` } /* end program:4 */,

    { t: "p", text: "So heads are genuinely different from one another — a mean pairwise cosine of 0.71 with some pairs as low as 0.45 — but they are also substantially correlated, and no pair is independent. The honest summary is that the split produces real diversity without producing the clean division of labour the diagram in every tutorial implies." },

    { t: "h2", n: "06", text: "Depth changes the behaviour more than head index", id: "depth" },

    {"kind": "trace", "title": "The same head index behaves completely differently by depth", "caption": "Head 0 traced through all twelve layers: **mean offset goes from +0.31 to −0.40 to +5.20, entropy from 2.5284 down to 0.0220 at layer 2 and back up, and `[SEP]` weight from 0.0760 to 0.8644.** Compare that with the within-layer spread in §04 and the conclusion is clear: **depth changes a head's behaviour far more than head index does.** And the pairwise measurement makes the middle position precise — **mean cosine 0.7132 between heads in one layer, min 0.4511, max 0.9004: real diversity, no independence.**", "left": "layer (head 0)", "codeW": 150, "vars": ["mean offset", "entropy", "-> [SEP]"], "steps": [{"code": "0", "state": ["+0.31", "2.5284", "0.0760"], "tone": "good"}, {"code": "1", "state": ["-0.40", "1.9673", "0.1293"], "changed": [0, 1, 2], "tone": "good", "note": "looks slightly backwards"}, {"code": "2", "state": ["-0.04", "0.0220", "0.0730"], "changed": [0, 1, 2], "tone": "violet", "note": "near-deterministic"}, {"code": "6", "state": ["+4.09", "0.7493", "0.7441"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "11", "state": ["+5.20", "0.5773", "0.8644"], "changed": [0, 1, 2], "tone": "crit", "note": "a sink"}], "t": "diagram", "id": "dg-4_4-06-4"},








    /* program:5 */ { t: "code", lang: "python", title: "Head 0 in every layer (executed)", code: `print("layer  offset   entropy   [CLS]    [SEP]    itself")
for l in range(12): print(f"{l:5d}  {summary(A[l, 0])}")`,
      out: `layer  offset   entropy   [CLS]    [SEP]    itself
    0    0.31    2.5284   0.0595   0.0760   0.0815
    1   -0.40    1.9673   0.3225   0.1293   0.0423
    2   -0.04    0.0220   0.1401   0.0730   0.0713
    3    0.33    1.2052   0.3051   0.4018   0.1824
    4    3.44    1.4482   0.0196   0.5157   0.0846
    5    2.74    1.3789   0.0279   0.4588   0.1108
    6    4.09    0.7493   0.0046   0.7441   0.0946
    7    1.24    1.5401   0.0226   0.4045   0.0986
    8    2.34    1.4366   0.1359   0.4939   0.1184
    9    3.97    1.1729   0.0108   0.5936   0.1893
   10    0.90    1.7163   0.3076   0.2847   0.1095
   11    5.20    0.5773   0.0428   0.8644   0.0970` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "Layer 2 head 0 has entropy 0.0220",
      body: [{ t: "p", text: "Out of a possible 2.64 at 14 tokens, that is essentially a deterministic pointer — it attends to one position and nothing else, with a mean offset of −0.04, meaning roughly to itself. Early layers do this kind of sharp, local, positional work; later layers drift toward the `[SEP]` sink, from 7.6% at layer 0 to 86.4% at layer 11. Compare lesson 3.6, where word meaning was separated best in layers 7 to 9 and slightly less well at the top. High attention to `[SEP]` is usually read as a head having nothing to do for that token, not as `[SEP]` carrying content." }] },

    { t: "callout", kind: "trap", title: "Adding heads to add capacity",

      body: [

        { t: "p", text: "With the model dimension fixed, more heads means smaller heads and the same number of parameters. It changes how attention is divided, not how much the model can store." },

        { t: "p", text: "Change capacity through the model dimension or depth, and compute the parameter count before training." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Probe your own model's heads", difficulty: "stretch", minutes: 50,
      requirements: [
        "Run a sentence through a model with `output_attentions=True` and compute the [SEP] mass for all heads. Rank them.",
        "Search all heads for the strongest previous-token, next-token and self-attention behaviours.",
        "Compute the pairwise cosine between heads in one layer and find the most and least similar pair.",
        "Zero out a single head's output and measure the change in the model's predictions. Find a head that can be removed for free.",
        "Repeat the previous-token search on a decoder-only model and compare what you find against BERT."
      ],
      hint: "Load the model with `attn_implementation=\"eager\"` so it returns attention weights, and ablate a head with a forward pre-hook on the attention output projection that zeroes that head's 64-wide slice.",
      solution: {
        lang: "python", title: "probe_heads.py",
        code: `import os
import torch
from transformers import AutoTokenizer, AutoModel, AutoModelForMaskedLM, GPT2LMHeadModel, GPT2TokenizerFast

tok = AutoTokenizer.from_pretrained("bert-base-uncased")
bert = AutoModel.from_pretrained("bert-base-uncased", attn_implementation="eager").eval()
text = "The engineer who fixed the server said the outage was caused by a full disk."
enc = tok(text, return_tensors="pt")
with torch.no_grad(): A = torch.stack(bert(**enc, output_attentions=True).attentions)[:, 0]  # (layer, head, q, k)
n = A.shape[-1]; sep = n - 1

# 1. [SEP] mass per head, ranked.
mass = A[..., sep].mean(-1)
top = torch.topk(mass.flatten(), 5)
print("highest [SEP] mass:", [(f"L{i // 12}H{i % 12}", round(v.item(), 3)) for v, i in zip(top.values, top.indices)])

# 2. Strongest previous-token, next-token and self heads (ignoring [CLS] and [SEP] rows).
inner = slice(1, n - 1)
def diag(k): return torch.stack([A[..., i, i + k] for i in range(1, n - 1) if 0 <= i + k < n], -1).mean(-1)
for name, k in (("previous-token", -1), ("next-token", 1), ("self", 0)):
    s = diag(k); i = int(s.argmax())
    print(f"{name:15} L{i // 12}H{i % 12}: {s.flatten()[i]:.4f}")

# 3. Most and least similar heads in layer 3.
L3 = A[3].reshape(12, -1); C = torch.nn.functional.cosine_similarity(L3[:, None], L3[None], dim=-1)
iu = torch.triu_indices(12, 12, 1); pairs = C[iu[0], iu[1]]
hi, lo = int(pairs.argmax()), int(pairs.argmin())
print(f"layer 3: most similar H{iu[0, hi]}/H{iu[1, hi]} {pairs[hi]:.3f}, least similar H{iu[0, lo]}/H{iu[1, lo]} {pairs[lo]:.3f}")

# 4. Ablate one head at a time by zeroing its slice before the output projection.
#    (\`head_mask\` is accepted and ignored by the current BERT implementation, so a hook does it.)
mlm = AutoModelForMaskedLM.from_pretrained("bert-base-uncased", attn_implementation="eager").eval()
m_enc = tok("The outage was caused by a full [MASK].", return_tensors="pt"); mi = int((m_enc["input_ids"][0] == tok.mask_token_id).nonzero())
with torch.no_grad(): base = mlm(**m_enc).logits[0, mi].softmax(-1)
deltas = []
for L in range(12):
    dense = mlm.bert.encoder.layer[L].attention.output.dense
    for H in range(12):
        def zero(mod, args, H=H):
            x = args[0].clone(); x[..., H * 64:(H + 1) * 64] = 0; return (x,)
        h = dense.register_forward_pre_hook(zero)
        with torch.no_grad(): p = mlm(**m_enc).logits[0, mi].softmax(-1)
        h.remove()
        deltas.append((0.5 * (p - base).abs().sum().item(), L, H))
deltas.sort()
print(f"top prediction: {tok.decode(base.argmax())!r}; free heads (total variation < 0.005): {sum(d < 0.005 for d, _, _ in deltas)} of 144")
print(f"cheapest L{deltas[0][1]}H{deltas[0][2]} {deltas[0][0]:.5f}, costliest L{deltas[-1][1]}H{deltas[-1][2]} {deltas[-1][0]:.4f}")

# 5. Previous-token heads in GPT-2.
gt = GPT2TokenizerFast.from_pretrained("gpt2"); g = GPT2LMHeadModel.from_pretrained("gpt2", attn_implementation="eager").eval()
with torch.no_grad(): GA = torch.stack(g(**gt(text, return_tensors="pt"), output_attentions=True).attentions)[:, 0]
m = GA.shape[-1]; prev = torch.stack([GA[..., i, i - 1] for i in range(1, m)], -1).mean(-1)
i = int(prev.argmax()); print(f"GPT-2 strongest previous-token head L{i // 12}H{i % 12}: {prev.flatten()[i]:.4f}; heads above 0.5: {int((prev > 0.5).sum())}")
`,
        out: `highest [SEP] mass: [('L7H6', 0.891), ('L7H7', 0.886), ('L8H2', 0.885), ('L7H3', 0.858), ('L8H6', 0.856)]
previous-token  L3H5: 0.8022
next-token      L2H9: 0.9997
self            L2H6: 0.4935
layer 3: most similar H2/H6 0.847, least similar H2/H5 0.174
top prediction: 'moon'; free heads (total variation < 0.005): 0 of 144
cheapest L11H2 0.00518, costliest L9H5 0.3299
GPT-2 strongest previous-token head L4H11: 0.9998; heads above 0.5: 2`,
        notes: [
          { t: "p", text: "The heads with the most [SEP] mass are in layers 7–8, sending 86–89% of their weight there. The clean previous-token head (L3H5, 0.80) is the one the lesson found. L2H9 sends 0.9997 of its weight to the next token, which makes it close to a fixed copy operation." },
          { t: "p", text: "`head_mask` was accepted and silently ignored by this version of the BERT implementation: every head 'ablated' for free, with a total-variation change of exactly zero. Zeroing the head's slice before the output projection is the reliable method, and with it no head is free. The cheapest (L11H2) moved the prediction by 0.005 and the costliest (L9H5) by 0.33. If an ablation shows that everything is free, check that the ablation took effect before concluding anything." },
          { t: "p", text: "GPT-2 also has strong previous-token heads, with L4H11 at 0.9998, but only two heads above 0.5. In a decoder the causal mask already makes the previous token one of few options early in the sequence, so compare position-matched rows rather than the raw average." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: doubling heads to add capacity",
      body: [
        { t: "p", text: "**Symptom.** A team increased attention heads from 8 to 16 expecting more capacity, and the model's quality and size did not change." },
        { t: "p", text: "**Mechanism.** The head dimension is the model dimension divided by the number of heads, so more heads split the same parameters into smaller pieces." },
        { t: "p", text: "**Fix.** Capacity changes are made through the model dimension or depth, and parameter counts are computed before training." }
      ] }
  ],

  takeaways: [
    "Multi-head attention costs 4 × d_model² parameters regardless of the head count — 1 head and 64 heads are identical in size.",
    "Splitting into heads is a reshape; the gain comes from computing h separate softmaxes, not from extra capacity.",
    "More heads means smaller d_k — at h = 64 each head compares queries and keys in 8 dimensions, which is a blunt instrument.",
    "The weights tensor is (batch, heads, seq, seq), one full map per head, which is what makes head-level interpretation possible.",
    "Most of BERT's layer-4 heads send 35-72% of their attention to [SEP] — the attention sink, where softmax's sum-to-one forces idle mass somewhere.",
    "Layer 11 head 0 sends 86.4% to [SEP]; sink behaviour grows with depth from 7.6% at layer 0.",
    "Layer 3 head 5 is a clean previous-token head at mean weight 0.7165, with individual weights up to 0.984.",
    "Pairwise head cosines at layer 4 average 0.7132 — genuinely different maps, but correlated, not the clean one-relationship-per-head story.",
    "Layer 2 head 0 has entropy 0.0220, a nearly deterministic pointer; early layers are sharp and positional, late layers drift to the sink."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "How does going from 8 heads to 16 change the parameter count?",
      options: ["It doubles", "Not at all", "It halves", "By d_model"],
      answer: 1,
      why: "At d_model = 512, every head count from 1 to 64 gives exactly 1,048,576 projection weights. The head split partitions the same matrices rather than adding new ones. What changes is d_k per head, which shrinks as h grows — at h = 64 each head compares in only 8 dimensions." },
    { stem: "What does splitting attention into heads actually buy?",
      options: ["More parameters overall", "Several softmaxes at once", "Faster computation per layer", "Lower memory use per layer"],
      answer: 1,
      why: "A single head must commit to one attention distribution — one answer to what is relevant for this token. Eight heads produce eight, and W_O learns to combine them. The capacity is identical; the structural constraint of separate normalisations is what creates the diversity." },
    { stem: "Why do so many BERT heads send most of their attention to [SEP]?",
      options: ["[SEP] carries sentence-level meaning", "Weights must sum to 1: an attention sink", "A tokenisation bug in BERT's input", "[SEP] has the largest embedding norm"],
      answer: 1,
      why: "Layer 4 heads sent 35-72% there and layer 11 head 0 sent 86.4%. [SEP] is a structural marker with no content, which makes it a convenient place to put idle mass. Any claim about what a head does has to account for the sink first — it is the reason the tidy one-relationship-per-head picture does not survive measurement." },
    { stem: "What is layer 3 head 5 doing?",
      options: ["Resolving coreference chains", "Attending to the previous token", "Attending only to [CLS]", "Nothing that is interpretable"],
      answer: 1,
      why: "From the third token onward every position attends to the one before it, with individual weights from 0.621 to 0.984. It implements 'look at the previous token' as a reusable positional primitive — a building block of the induction circuits that let models copy repeated patterns. The first two tokens fall back to [CLS], having no meaningful predecessor." }
  ] },

  interview: { title: "Interview", sub: "Multi-head attention", questions: [
    { level: "Core", q: "Why use multiple attention heads rather than one?",
      strong: "To get several independent notions of relevance for the same parameter budget.",
      answer: [{ t: "p", text: "Because one head can only produce one attention distribution — one answer to the question 'what is relevant to this token'. Splitting into h heads gives you h separate softmaxes, so the layer can simultaneously attend to a syntactic dependency, a nearby token and something semantically related, and the output projection learns how to combine them. The point people often miss is that this is free in parameters. Since h times d_k equals d_model by construction, the projection matrices are d_model by d_model whatever h is — I checked it from 1 head to 64 and got exactly 1,048,576 projection weights every time. So it isn't extra capacity; it's the same capacity partitioned, and the separate normalisation is what creates the diversity. The cost is that d_k shrinks as h grows: at 64 heads each one compares queries and keys in 8 dimensions, which is a much blunter instrument. That's why 8 to 16 heads is typical rather than 64, and why a lot of trained heads turn out to be prunable with almost no loss." }] },
    { level: "Senior", q: "Do attention heads specialise the way the diagrams suggest?",
      strong: "Partly — some heads are cleanly interpretable, but most are dominated by attention sinks.",
      answer: [{ t: "p", text: "Partly, and less tidily than the standard diagram implies. Interpretable heads genuinely exist: I searched all 144 heads of bert-base for previous-token behaviour and found layer 3 head 5 sending 0.7165 of its weight one position back, with individual weights up to 0.984 — a clean positional primitive, and one of the components that make up induction circuits. But when I summarised every head in a middle layer, the dominant pattern wasn't linguistic specialisation, it was the attention sink: most heads sent 35 to 72 percent of their mass to [SEP], and one head at layer 11 sent 86.4 percent. [SEP] has no content. What's happening is that softmax forces the weights to sum to one, so a head with nothing it wants to attend to for a given token still has to put the mass somewhere, and models learn to dump it on a semantically empty position. So before claiming a head does coreference or syntax, you have to account for how much of its behaviour is just sink. The pairwise cosine between heads in one layer averaged 0.71, with the most distinct pair at 0.45 — genuinely different maps, but correlated, not the clean division of labour. I'd treat head interpretation as a real research technique with real findings, and treat the four-heads-four-relationships diagram as a teaching simplification." }] },
    { level: "Senior", q: "How would you decide how many heads to use?",
      strong: "Keep d_k around 64, then validate empirically — and check for prunable heads.",
      answer: [{ t: "p", text: "I'd start from d_k rather than from h, because d_k is what actually determines whether a head can discriminate. The convention of d_k around 64 is well established and worth following: it's large enough that a query-key dot product is meaningful, and it's the value the original paper used with 8 heads at d_model 512. So pick h as d_model over 64 and validate from there. Since the parameter count doesn't change with h, the sweep is cheap — you're comparing configurations of identical size, which makes it a clean experiment. What I'd actually watch for is the failure mode at each end. Too few heads and the layer can only express one notion of relevance per layer, which shows up as worse performance on tasks needing several simultaneous relationships. Too many and d_k gets small enough that scores become noisy — at 64 heads on d_model 512 you're comparing in 8 dimensions. I'd also run a head-pruning analysis on the trained model: zero each head's contribution in turn and measure the change in validation loss. The literature consistently finds many heads can be removed with little or no degradation, and if a large fraction of yours are prunable that's evidence the head count is higher than useful — which matters for inference cost, since pruned heads are real savings." }] }
  ] }
});
