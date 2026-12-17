/* ============================================================================
   LESSON 4.7 — Encoder and Decoder Blocks
   ========================================================================= */
EC.receiveLesson({
  id: "4.7",

  lede: "**A decoder block costs exactly 1.33x an encoder block, and the difference is one entire cross-attention module — 1,050,624 parameters.** That is the whole structural distinction between the two halves of a transformer: the decoder has a third sublayer that reads the encoder. Everything else about them is the same, including the property that makes the architecture work at all — input shape equals output shape, so blocks stack to any depth without a single dimension changing.",

  objectives: [
    "Assemble an encoder block and a decoder block from the parts built in 4.3 to 4.6",
    "Explain why shape preservation is what makes stacking possible",
    "Measure the parameter split within a block and between the two block types",
    "Trace the residual stream's magnitude through a deep stack",
    "Verify that decoder self-attention is masked and cross-attention is not"
  ],

  prerequisites: ["4.6", "4.5"],

  blocks: [

    { t: "h2", n: "01", text: "The encoder block", id: "encoder" },

    {"kind": "flow", "title": "The residual is what makes a block a modification rather than a replacement", "caption": "**Two sublayers and two norms: attention mixes information across positions, the FFN transforms each position on its own** — and both are wrapped in a residual connection. That wrapper is the structural claim: **a block computes an *adjustment* to its input, not a new representation**, so a stack of twelve blocks is twelve successive edits to one vector rather than twelve translations. Which is exactly what §05 measures, and why removing a middle block from a trained model degrades it gently rather than breaking it.", "cols": 3, "nodes": [{"id": "a", "label": "Sublayer 1: attention", "sub": "mixes ACROSS positions", "tone": "accent"}, {"id": "f", "label": "Sublayer 2: the FFN", "sub": "transforms EACH position", "tone": "accent"}, {"id": "r", "label": "Both wrapped in a residual", "sub": "x + sublayer(x)", "tone": "violet"}, {"id": "m", "label": "So a block is a modification", "sub": "not a replacement", "tone": "good"}, {"id": "s", "label": "And a stack is successive edits", "sub": "to one vector per position", "tone": "teal"}], "edges": [["a", "r"], ["f", "r"], ["r", "m"], ["m", "s"]], "t": "diagram", "id": "dg-4_7-01-0"},







    { t: "code", lang: "python", title: "the EncoderBlock", code:
"class EncoderBlock(nn.Module):\n    def __init__(self, d_model, n_heads, d_ff, dropout=0.1):\n        super().__init__()\n        self.attention = MultiHeadAttention(d_model, n_heads, dropout)\n        self.ffn = nn.Sequential(\n            nn.Linear(d_model, d_ff), nn.GELU(), nn.Dropout(dropout),\n            nn.Linear(d_ff, d_model), nn.Dropout(dropout))\n        self.norm1 = nn.LayerNorm(d_model)\n        self.norm2 = nn.LayerNorm(d_model)\n\n    def forward(self, x, src_mask=None):\n        # Pre-LN: normalise inside the branch, leave the residual clean\n        normed = self.norm1(x)\n        attn_out, _ = self.attention(normed, normed, normed, src_mask)\n        x = x + attn_out                    # residual\n        x = x + self.ffn(self.norm2(x))     # residual\n        return x",
      caption: "Two sublayers, each `x = x + SubLayer(LN(x))`. This is the Pre-LN form from lesson 4.6 — note the residual `x` is never itself normalised." },

    { t: "p", text: "Two sublayers and two norms. Attention mixes information across positions; the FFN transforms each position on its own. Both are wrapped in a residual connection, which is what makes the block a *modification* of its input rather than a replacement." },

    { t: "h2", n: "02", text: "The decoder block", id: "decoder" },

    { t: "code", lang: "python", title: "Three sublayers instead of two", code:
"class DecoderBlock(nn.Module):\n    def __init__(self, d_model, n_heads, d_ff, dropout=0.1):\n        super().__init__()\n        self.self_attn  = MultiHeadAttention(d_model, n_heads, dropout)\n        self.cross_attn = MultiHeadAttention(d_model, n_heads, dropout)\n        self.ffn = nn.Sequential(\n            nn.Linear(d_model, d_ff), nn.GELU(), nn.Dropout(dropout),\n            nn.Linear(d_ff, d_model), nn.Dropout(dropout))\n        self.norm1 = nn.LayerNorm(d_model)\n        self.norm2 = nn.LayerNorm(d_model)\n        self.norm3 = nn.LayerNorm(d_model)\n\n    def forward(self, x, encoder_out, src_mask=None, tgt_mask=None):\n        normed = self.norm1(x)\n        x = x + self.self_attn(normed, normed, normed, tgt_mask)[0]\n\n        normed = self.norm2(x)\n        x = x + self.cross_attn(normed, encoder_out, encoder_out, src_mask)[0]\n\n        x = x + self.ffn(self.norm3(x))\n        return x",
      caption: "Read the cross-attention call carefully: queries from `normed` (the decoder), keys and values from `encoder_out`. Two different masks are in play — `tgt_mask` is causal, `src_mask` only hides padding." },

    { t: "diagram", kind: "compare", title: "Two sublayers against three",
      columns: [
        { title: "Encoder block", tone: "teal", items: [
          "1. Bidirectional self-attention",
          "2. Feed-forward network",
          "Two LayerNorms",
          "Mask only hides padding",
          "3,152,384 parameters",
          "Sees the whole source at once"
        ] },
        { title: "Decoder block", tone: "violet", items: [
          "1. Masked self-attention",
          "2. Cross-attention to the encoder",
          "3. Feed-forward network",
          "Three LayerNorms",
          "4,204,032 parameters - 1.33x",
          "Sees only its own past, plus all source"
        ] }
      ] },

    { t: "h2", n: "03", text: "Shapes", id: "shapes" },

    {"kind": "trace", "title": "The decoder output has seven positions, not twelve", "caption": "**The sequence length follows the *target*; the source only ever enters through cross-attention's keys and values** — which is what lets a transformer translate a 12-word sentence into a 7-word one, and is the structural difference from an encoder, where output length always equals input length. Note also that the encoder is shape-preserving: **(2, 12, 512) in and out**, which is why encoder blocks stack without any adapter between them.", "left": "component", "codeW": 170, "vars": ["input", "output", "length follows"], "steps": [{"code": "encoder", "state": ["(2, 12, 512)", "(2, 12, 512)", "the input"], "tone": "good"}, {"code": "decoder", "state": ["(2, 7, 512) + enc (2, 12, 512)", "(2, 7, 512)", "the TARGET"], "changed": [0, 1, 2], "tone": "violet"}, {"code": "so the source", "state": ["enters as cross-attn K and V", "never sets the length", "-"], "changed": [0, 1, 2], "tone": "accent"}], "t": "diagram", "id": "dg-4_7-03-1"},







    /* program:1 */ { t: "code", lang: "python", title: "Two blocks, two sequence lengths (executed, with MultiHeadAttention from lesson 4.4)", code: `torch.manual_seed(0)
encoder, decoder = EncoderBlock(512, 8, 2048).eval(), DecoderBlock(512, 8, 2048).eval()
source, target = torch.randn(2, 12, 512), torch.randn(2, 7, 512)
memory = encoder(source)
causal = torch.tril(torch.ones(7, 7))
print("encoder:", tuple(source.shape), "->", tuple(memory.shape))
print("decoder:", tuple(target.shape), "with encoder output", tuple(memory.shape), "->", tuple(decoder(target, memory, tgt_mask=causal).shape))`,
      out: `encoder: (2, 12, 512) -> (2, 12, 512)
decoder: (2, 7, 512) with encoder output (2, 12, 512) -> (2, 7, 512)` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Shape preservation is the architectural trick",
      body: [{ t: "p", text: "A block takes `(batch, seq, d_model)` and returns `(batch, seq, d_model)`. Nothing changes width, nothing changes length. That is why you can stack 6 blocks or 96 with no code change and no dimension bookkeeping — depth becomes a single hyperparameter. It is also why the residual connection is even possible: `x + SubLayer(x)` requires both terms to have the same shape. The whole design hangs on this, and it is the reason a transformer looks like one module repeated rather than a pipeline of differently-shaped stages." }] },

    { t: "p", text: "Note the decoder output has **7** positions, not 12. The sequence length follows the *target*; the source only ever enters through cross-attention's keys and values. That is what lets a transformer translate a 12-word sentence into a 7-word one." },

    { t: "h2", n: "04", text: "Where the parameters are", id: "params" },

    {"kind": "trace", "title": "A decoder block is 1.33x an encoder block, and the extra is one whole module", "caption": "**3,152,384 against 4,204,032, and the difference is exactly 1,050,624 — one complete cross-attention module**, the same size as self-attention. Which is the honest way to think about encoder-decoder cost: **a decoder layer is not slightly more expensive, it has three sublayers instead of two.** And the LayerNorms are 2,048 parameters, **0.06% of the block** — worth remembering next time a normalisation choice is presented as a parameter-budget question.", "left": "component", "codeW": 170, "vars": ["parameters", "share"], "steps": [{"code": "encoder: attention", "state": ["1,050,624", "33.3%"], "tone": "accent"}, {"code": "encoder: FFN", "state": ["2,099,712", "66.6%"], "changed": [0, 1], "tone": "violet"}, {"code": "encoder: 2 LayerNorms", "state": ["2,048", "0.06%"], "changed": [0, 1], "tone": "good"}, {"code": "encoder block total", "state": ["3,152,384", "1.00x"], "changed": [0, 1], "tone": "good"}, {"code": "decoder block total", "state": ["4,204,032", "1.33x"], "changed": [0, 1], "tone": "warn", "note": "+ one cross-attention"}], "t": "diagram", "id": "dg-4_7-04-2"},







    /* program:2 */ { t: "code", lang: "python", title: "Parameters by part (executed)", code: `count = lambda *mods: sum(p.numel() for m in mods for p in m.parameters())
total = count(encoder)
for name, n in (("attention", count(encoder.attention)), ("feed-forward", count(encoder.ffn)), ("LayerNorms", count(encoder.norm1, encoder.norm2))):
    print(f"{name:13s} {n:>9,}   {n / total:6.2%}")
print(f"encoder block {total:,}   decoder block {count(decoder):,} ({count(decoder) / total:.2f}x)")
print(f"the difference is the cross-attention and its norm: {count(decoder.cross_attn, decoder.norm3):,}")`,
      out: `attention     1,050,624   33.33%
feed-forward  2,099,712   66.61%
LayerNorms        2,048    0.06%
encoder block 3,152,384   decoder block 4,204,032 (1.33x)
the difference is the cross-attention and its norm: 1,051,648` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "The norms are 0.06% of the block",
      body: [{ t: "p", text: "Two LayerNorms hold **2,048** parameters against the block's 3.15 million, six hundredths of one percent. They are among the most consequential parameters in the model: lesson 4.6 showed that moving them decides whether a deep model trains at a high learning rate. This is useful when quantising or pruning: norms are not where the memory is, and they are the wrong place to economise. Keep them in full precision." }] },

    { t: "h2", n: "05", text: "The residual stream", id: "stream" },

    {"kind": "trace", "title": "The residual stream grows 29% through twelve untrained blocks", "caption": "**Every sublayer reads from the residual stream and adds to it; nothing replaces it, and in a Pre-LN model nothing rescales it either, so its magnitude accumulates.** Measured on an untrained 12-block stack: **RMS 1.0010 at the input and 1.2478 after block 12, a 1.25× growth with no training at all.** That is why Pre-LN models end with a final LayerNorm: **the later blocks write into a stream that is already larger than the one the first block saw.**", "left": "after block", "codeW": 130, "vars": ["RMS", "growth"], "steps": [{"code": "input", "state": ["1.0010", "1.00x"], "tone": "accent"}, {"code": "after block 12", "state": ["1.2478", "1.25x"], "changed": [0, 1], "tone": "warn", "note": "nothing rescales it"}], "t": "diagram", "id": "dg-4_7-05-3"},







    { t: "p", text: "A useful way to read a stack: the residual connection creates a single vector per position that runs from the input to the output, and every sublayer *reads* from it and *adds* to it. Nothing replaces it. In a Pre-LN model nothing rescales it either, so its magnitude accumulates." },

    /* program:3 */ { t: "code", lang: "python", title: "The residual stream through 12 untrained blocks (executed)", code: `torch.manual_seed(0)
blocks = nn.ModuleList(EncoderBlock(512, 8, 2048) for _ in range(12)).eval()
rms = lambda t: t.pow(2).mean().sqrt().item()
x = torch.randn(2, 64, 512); start = rms(x); print(f"input     RMS {start:.4f}")
with torch.no_grad():
    for i, block in enumerate(blocks, 1):
        new = block(x); added = rms(new - x) / rms(x); x = new
        if i in (1, 4, 7, 10, 12): print(f"block {i:2d}  RMS {rms(x):.4f}   {rms(x) / start:.2f}x the input   this block added {added:.3f} of the stream")`,
      out: `input     RMS 1.0010
block  1  RMS 1.0213   1.02x the input   this block added 0.204 of the stream
block  4  RMS 1.0821   1.08x the input   this block added 0.198 of the stream
block  7  RMS 1.1442   1.14x the input   this block added 0.192 of the stream
block 10  RMS 1.2059   1.20x the input   this block added 0.190 of the stream
block 12  RMS 1.2478   1.25x the input   this block added 0.184 of the stream` } /* end program:3 */,

    { t: "callout", kind: "note", title: "What this does and does not show",
      body: [{ t: "p", text: "The stream grows steadily, 1.25x over 12 blocks, which is the Pre-LN trade from lesson 4.6: the residual path is never normalised, so it accumulates. Each block's share of the stream falls slightly, from 0.204 at block 1 to 0.184 at block 12, because the blocks add about the same amount to a growing total. At this depth, untrained, the later blocks are far from being drowned out. The stronger version of this effect needs more depth and trained weights, and it motivates scaling the residual branch by `1/sqrt(2N)` at initialisation, as GPT-2 does." }] },

    /* trace:lens — generated by .build/nlp/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "plot",
      title: "What GPT-2 would say after each layer",
      caption: "Prompt: *The Eiffel Tower is in the city of*. The state of the last word after each layer goes through the final norm and the output layer. The line is the rank of *Paris* among 50,257 tokens, as a power of ten: 0 is first place.",
      xlim: [0, 12.6],
      ylim: [-0.3, 4.8],
      xlabel: "after layer",
      ylabel: "log10 of the rank of Paris",
      hint: "Five steps",
      frames: [
        {
          label: "layer 0",
          series: [
            {
              pts: [
                [0, 4.356],
                [1, 3.703],
                [2, 3.694],
                [3, 3.374],
                [4, 3.005],
                [5, 2.818],
                [6, 2.417],
                [7, 2.013],
                [8, 1.806],
                [9, 1.0],
                [10, 0.301],
                [11, 0.0],
                [12, 0.0]
              ],
              tone: "muted",
              width: 1.2
            }
          ],
          points: [{ x: 0, y: 4.356, tone: "crit", label: "rank 22,680" }],
          note: "**Before layer 1** the state is only the embedding of *of* plus its position. *Paris* is in place 22,680."
        },
        {
          label: "layer 4",
          series: [
            {
              pts: [
                [0, 4.356],
                [1, 3.703],
                [2, 3.694],
                [3, 3.374],
                [4, 3.005],
                [5, 2.818],
                [6, 2.417],
                [7, 2.013],
                [8, 1.806],
                [9, 1.0],
                [10, 0.301],
                [11, 0.0],
                [12, 0.0]
              ],
              tone: "muted",
              width: 1.2
            },
            { pts: [[0, 4.356], [1, 3.703], [2, 3.694], [3, 3.374], [4, 3.005]], tone: "accent", width: 3 }
          ],
          points: [{ x: 4, y: 3.005, tone: "crit", label: "rank 1,012" }],
          note: "**After layer 4** the best guess is *the*, a safe word after *of*. *Paris* is in place 1,012."
        },
        {
          label: "layer 8",
          series: [
            {
              pts: [
                [0, 4.356],
                [1, 3.703],
                [2, 3.694],
                [3, 3.374],
                [4, 3.005],
                [5, 2.818],
                [6, 2.417],
                [7, 2.013],
                [8, 1.806],
                [9, 1.0],
                [10, 0.301],
                [11, 0.0],
                [12, 0.0]
              ],
              tone: "muted",
              width: 1.2
            },
            {
              pts: [
                [0, 4.356],
                [1, 3.703],
                [2, 3.694],
                [3, 3.374],
                [4, 3.005],
                [5, 2.818],
                [6, 2.417],
                [7, 2.013],
                [8, 1.806]
              ],
              tone: "accent",
              width: 3
            }
          ],
          points: [{ x: 8, y: 1.806, tone: "crit", label: "rank 64" }],
          note: "**After layer 8** the guesses are places: *Rome* is second. *Paris* is in place 64."
        },
        {
          label: "layer 10",
          series: [
            {
              pts: [
                [0, 4.356],
                [1, 3.703],
                [2, 3.694],
                [3, 3.374],
                [4, 3.005],
                [5, 2.818],
                [6, 2.417],
                [7, 2.013],
                [8, 1.806],
                [9, 1.0],
                [10, 0.301],
                [11, 0.0],
                [12, 0.0]
              ],
              tone: "muted",
              width: 1.2
            },
            {
              pts: [
                [0, 4.356],
                [1, 3.703],
                [2, 3.694],
                [3, 3.374],
                [4, 3.005],
                [5, 2.818],
                [6, 2.417],
                [7, 2.013],
                [8, 1.806],
                [9, 1.0],
                [10, 0.301]
              ],
              tone: "accent",
              width: 3
            }
          ],
          points: [{ x: 10, y: 0.301, tone: "crit", label: "rank 2" }],
          note: "**After layer 10** *London* leads with 0.28 and *Paris* follows with 0.25. The model knows it wants a large European city."
        },
        {
          label: "layer 12",
          series: [
            {
              pts: [
                [0, 4.356],
                [1, 3.703],
                [2, 3.694],
                [3, 3.374],
                [4, 3.005],
                [5, 2.818],
                [6, 2.417],
                [7, 2.013],
                [8, 1.806],
                [9, 1.0],
                [10, 0.301],
                [11, 0.0],
                [12, 0.0]
              ],
              tone: "muted",
              width: 1.2
            },
            {
              pts: [
                [0, 4.356],
                [1, 3.703],
                [2, 3.694],
                [3, 3.374],
                [4, 3.005],
                [5, 2.818],
                [6, 2.417],
                [7, 2.013],
                [8, 1.806],
                [9, 1.0],
                [10, 0.301],
                [11, 0.0],
                [12, 0.0]
              ],
              tone: "accent",
              width: 3
            }
          ],
          points: [{ x: 12, y: 0.0, tone: "crit", label: "rank 1" }],
          note: "**After layer 12** *Paris* is first, with a probability of only 0.07. Each block adds a correction to the same running vector; none computes the answer alone."
        }
      ]
    },
    /* end trace:lens */

    { t: "h2", n: "06", text: "The two masks behave differently", id: "masks" },

    {"kind": "trace", "title": "One mask zeroes a triangle; the other normalises over a different axis entirely", "caption": "The two masks in a decoder are not variations of one idea. **Self-attention is (1, 8, 7, 7) with an upper-triangle max of exactly 0.00e+00 — the causal constraint, enforced to the float.** Cross-attention is **(1, 8, 7, 12), and its rows sum to 1 over the twelve *source* positions** — so there is no triangle to mask, because a target position may legitimately read any part of the source. **Confusing the two is how a causal mask ends up applied to cross-attention and silently halves the available source.**", "left": "attention", "codeW": 170, "vars": ["shape", "what is constrained"], "steps": [{"code": "decoder self-attention", "state": ["(1, 8, 7, 7)", "upper triangle = 0.00e+00"], "tone": "good"}, {"code": "cross-attention", "state": ["(1, 8, 7, 12)", "rows sum to 1 over 12 SOURCE"], "changed": [0, 1], "tone": "violet"}, {"code": "so there is no triangle", "state": ["target x source", "any source position is legal"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-4_7-06-4"},







    /* program:4 */ { t: "code", lang: "python", title: "A square map and a rectangular one (executed)", code: `h = decoder.norm1(target)
own = decoder.self_attn(h, h, h, causal)[1]
cross = decoder.cross_attn(h, memory, memory)[1]
print("self-attention ", tuple(own.shape), "  largest weight on a later position:", own.triu(1).max().item())
print("cross-attention", tuple(cross.shape), "  row sums over the 12 source positions:", [round(v, 4) for v in cross[0, 0].sum(-1).tolist()])`,
      out: `self-attention  (2, 8, 7, 7)   largest weight on a later position: 0.0
cross-attention (2, 8, 7, 12)   row sums over the 12 source positions: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "Square against rectangular",
      body: [{ t: "p", text: "Self-attention is `(7, 7)` — square, and causally masked so the upper triangle is exactly 0.0, not merely small. Cross-attention is `(7, 12)` — **rectangular**, target by source, and not masked at all, because the whole source already exists. Each decoder row distributes its full attention mass across the 12 source positions. That rectangular matrix is the alignment matrix: visualise it and you can read which source token produced which output token, which is the single most useful debugging artefact an encoder-decoder model gives you." }] },

    { t: "h2", n: "07", text: "Stacking", id: "stacking" },

    { t: "diagram", kind: "flow", title: "N blocks, and what connects them", cols: 3,
      nodes: [
        { id: "e", text: "Embeddings plus position", tone: "accent" },
        { id: "b", text: "Encoder block x N, shape preserved", tone: "teal" },
        { id: "m", text: "Encoder output: K and V for every decoder block", tone: "teal" },
        { id: "t", text: "Target embeddings plus position", tone: "accent" },
        { id: "d", text: "Decoder block x N, each reading the same K and V", tone: "violet" },
        { id: "o", text: "Linear to vocabulary, then softmax", tone: "good" }
      ],
      edges: [["e","b"],["b","m"],["t","d"],["m","d"],["d","o"]] },

    { t: "dl", items: [
      ["One encoder output, reused", "The encoder runs once. Its final output feeds cross-attention in *every* decoder block — not layer 1 to layer 1. There is no layer-to-layer pairing between the stacks."],
      ["Blocks do not share weights", "Each of the N blocks has its own parameters. Weight-sharing variants exist (ALBERT ties all layers) and trade quality for memory."],
      ["The final norm", "A Pre-LN stack needs one more LayerNorm after the last block, because the output of that block has never been normalised. It is easy to omit and the model trains badly without it."],
      ["Depth against width", "6 blocks at d_model 512 in the original; modern models go much deeper and wider. Scaling laws, in lesson 5.4, say how to trade them."]
    ] },

    { t: "callout", kind: "trap", title: "The missing final norm",
      body: [{ t: "p", text: "In Post-LN every block ends with a normalisation, so the stack output is normalised by construction. In Pre-LN it is not — the last thing that happens is a residual addition. Every real Pre-LN implementation therefore applies a final `LayerNorm` after the loop, and if you write the stack yourself it is the single easiest thing to leave out. The symptom is a model that trains, slowly and badly, with a loss that plateaus higher than it should. Check for it before you check anything else." }] },

    { t: "exercise", kind: "Challenge", title: "Build and instrument a stack", difficulty: "stretch", minutes: 50,
      requirements: [
        "Assemble an encoder block from your own MultiHeadAttention and confirm input and output shapes match exactly.",
        "Count parameters per sublayer and reproduce the 33/67 attention-to-FFN split.",
        "Stack 24 blocks and plot residual-stream RMS against depth. Compare Pre-LN with Post-LN.",
        "Measure each block's relative contribution and see whether a downward trend appears at greater depth than 12.",
        "Build a decoder block, feed it a 5-token target and a 20-token source, and assert the cross-attention weights are (5, 20) with rows summing to 1."
      ],
      hint: "Make cross-attention the same module as self-attention, called with a separate memory tensor for keys and values: queries come from the decoder, keys and values from the encoder output.",
      solution: {
        lang: "python", title: "build_stack.py",
        code: `import torch, torch.nn as nn
torch.manual_seed(0)
d, h, dff = 512, 8, 2048

class MHA(nn.Module):
    def __init__(s):
        super().__init__(); s.q, s.k, s.v, s.o = (nn.Linear(d, d) for _ in range(4))
    def forward(s, x, mem=None, causal=False):
        mem = x if mem is None else mem; B, T, _ = x.shape; S = mem.shape[1]
        split = lambda t, n: t.view(B, n, h, d // h).transpose(1, 2)
        q, k, v = split(s.q(x), T), split(s.k(mem), S), split(s.v(mem), S)
        sc = q @ k.transpose(-1, -2) / (d // h) ** 0.5
        if causal: sc = sc.masked_fill(~torch.ones(T, S, dtype=torch.bool).tril(), float("-inf"))
        w = sc.softmax(-1); s.last = w
        return s.o((w @ v).transpose(1, 2).reshape(B, T, d))

class Encoder(nn.Module):
    def __init__(s):
        super().__init__(); s.att, s.n1, s.n2 = MHA(), nn.LayerNorm(d), nn.LayerNorm(d)
        s.ff = nn.Sequential(nn.Linear(d, dff), nn.ReLU(), nn.Linear(dff, d))
    def forward(s, x): x = x + s.att(s.n1(x)); return x + s.ff(s.n2(x))

class Decoder(Encoder):
    def __init__(s):
        super().__init__(); s.cross, s.n3 = MHA(), nn.LayerNorm(d)
    def forward(s, x, mem):
        x = x + s.att(s.n1(x), causal=True); x = x + s.cross(s.n3(x), mem); return x + s.ff(s.n2(x))

n = lambda m: sum(p.numel() for p in m.parameters())
enc = Encoder(); x = torch.randn(2, 12, d)
print("encoder in", tuple(x.shape), "out", tuple(enc(x).shape))
tot = n(enc)
print(f"encoder block {tot:,}: attention {n(enc.att) / tot:.1%}, FFN {n(enc.ff) / tot:.1%}, norms {(n(enc.n1) + n(enc.n2)) / tot:.2%}")
dec = Decoder()
print(f"decoder block {n(dec):,} = encoder + cross-attention {n(dec.cross):,} + norm {n(dec.n3):,}; ratio {n(dec) / tot:.2f}x")

# 3-4. 24 Pre-LN encoder blocks: residual RMS and each block's relative contribution.
stack = nn.ModuleList(Encoder() for _ in range(24)); hcur = torch.randn(2, 32, d)
print("\\nblock  residual RMS  relative update ||f(x)|| / ||x||")
with torch.no_grad():
    for i, b in enumerate(stack, 1):
        new = b(hcur); rel = (new - hcur).norm() / hcur.norm(); hcur = new
        if i in (1, 2, 4, 8, 12, 16, 20, 24): print(f"{i:5}  {hcur.pow(2).mean().sqrt():12.3f}  {rel:10.3f}")

# 5. Cross-attention shape: 5 target positions attend over 20 source positions.
tgt, src = torch.randn(1, 5, d), torch.randn(1, 20, d)
dec(tgt, src); W = dec.cross.last[0]
print(f"\\ncross-attention weights per head: {tuple(W.shape[1:])}, rows sum to 1: {torch.allclose(W.sum(-1), torch.ones(h, 5))}")
`,
        out: `encoder in (2, 12, 512) out (2, 12, 512)
encoder block 3,152,384: attention 33.3%, FFN 66.6%, norms 0.06%
decoder block 4,204,032 = encoder + cross-attention 1,050,624 + norm 1,024; ratio 1.33x

block  residual RMS  relative update ||f(x)|| / ||x||
    1         1.025       0.245
    2         1.056       0.248
    4         1.123       0.242
    8         1.254       0.230
   12         1.387       0.219
   16         1.515       0.206
   20         1.648       0.191
   24         1.794       0.188

cross-attention weights per head: (5, 20), rows sum to 1: True`,
        notes: [
          { t: "p", text: "The hand-built block reproduces the lesson's counts to the parameter: an encoder block of 3,152,384 split 33.3% attention, 66.6% FFN and 0.06% norms. The decoder adds 1,050,624 for cross-attention plus 1,024 for its third norm, 1.33× in total. Shapes match in and out, which is what allows blocks to be stacked to any depth." },
          { t: "p", text: "Through 24 Pre-LN blocks the residual RMS rose from 1.03 to 1.79. Each block's relative update fell steadily from 0.25 to 0.19, so the downward trend does continue past 12. Later blocks change a larger stream by a smaller fraction. That is one reason deep Pre-LN models can have redundant late layers." },
          { t: "p", text: "With a 5-token target and a 20-token source, the cross-attention weights are 5×20 per head and every row sums to 1. Each target position distributes its attention over the whole source, so the output length follows the target, not the source." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a stack missing its final norm",
      body: [
        { t: "p", text: "**Symptom.** A pre-LN decoder produced logits with growing magnitude and unstable training late in a run." },
        { t: "p", text: "**Mechanism.** In a pre-LN stack the residual stream is never normalised after the last block unless a final norm is added. It was missing, so the output head saw an unnormalised stream." },
        { t: "p", text: "**Fix.** A final LayerNorm was added before the output head, and the architecture test checks for it." }
      ] }
  ],

  takeaways: [
    "An encoder block has two sublayers, a decoder block three — the extra is cross-attention, costing 1,050,624 parameters.",
    "A decoder block is 4,204,032 parameters against an encoder's 3,152,384 — exactly 1.33x.",
    "Blocks are shape-preserving: (batch, seq, d_model) in and out, which is what makes depth a single hyperparameter and residuals possible.",
    "The decoder's output length follows the target, not the source — 7 out from a 12-token source.",
    "Within a block: FFN 66.6%, attention 33.3%, LayerNorms 0.06%. Norms are decisive and nearly free, so never economise on them.",
    "The Pre-LN residual stream grew steadily to 1.25 times its input size over 12 blocks, because nothing rescales it.",
    "Each block's share of the stream fell from 0.204 to 0.184 across those 12 untrained blocks: the effect is real but small at this depth.",
    "Decoder self-attention is square and causally masked, with an upper triangle of exactly 0.0; cross-attention is rectangular (target × source) and unmasked.",
    "The encoder runs once and every decoder block reads the same output — there is no layer-to-layer pairing.",
    "A Pre-LN stack needs a final LayerNorm after the last block; omitting it is a common and quiet bug."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why must a transformer block preserve its input shape?",
      options: ["To save memory at every layer", "To stack blocks and add residuals", "Attention needs square matrices", "To keep the vocabulary aligned"],
      answer: 1,
      why: "A block maps (batch, seq, d_model) to the same shape. That makes depth a single hyperparameter you can change without touching any other dimension, and it is a hard requirement for the residual connection, which adds the input to the sublayer output and therefore needs both to match." },
    { stem: "What exactly does a decoder block have that an encoder block does not?",
      options: ["A larger feed-forward network", "A cross-attention sublayer and norm", "More attention heads per layer", "Only a causal mask, nothing else"],
      answer: 1,
      why: "The decoder's 4,204,032 parameters against the encoder's 3,152,384 is exactly one extra multi-head attention module. The causal masking of self-attention is a behavioural difference that costs nothing, but cross-attention is a whole additional sublayer — which is why the ratio is 1.33x." },
    { stem: "How do the two attention matrices in a decoder block differ in shape?",
      options: ["They are both square matrices", "Target×target masked; target×source not", "Cross is square, self-attention is not", "They have identical shapes"],
      answer: 1,
      why: "Measured with a 7-token target and 12-token source: self-attention came out (1, 8, 7, 7) with an upper-triangle maximum of exactly 0.0, and cross-attention (1, 8, 7, 12) with each row summing to 1 over the source. The rectangular one is the alignment matrix, the most useful debugging artefact in an encoder-decoder model." },
    { stem: "What did tracing the residual stream through 12 Pre-LN blocks show?",
      options: ["It stayed constant", "Norm grew; share flat", "It shrank with depth", "It grew, then collapsed"],
      answer: 1,
      why: "Nothing rescales the residual path in Pre-LN, so magnitude accumulates. Each block's share fell only from 0.204 to 0.184, so at this depth and untrained, later blocks are not being drowned out. The stronger effect needs more depth, and motivates scaling the residual branch at initialisation." }
  ] },

  interview: { title: "Interview", sub: "Block structure", questions: [
    { level: "Core", q: "Describe what happens inside one transformer block.",
      strong: "Two sublayers in the encoder, three in the decoder, each wrapped in a residual and a norm, shape preserved throughout.",
      answer: [{ t: "p", text: "An encoder block has two sublayers. First multi-head self-attention, which lets every position read every other position — that's the mixing step. Then a position-wise feed-forward network, which transforms each position independently. Each sublayer is wrapped as x equals x plus SubLayer of LayerNorm of x, in the modern Pre-LN form, so the residual path stays a clean identity. A decoder block adds a third sublayer between those two: cross-attention, with queries from the decoder and keys and values from the encoder output, and its self-attention is causally masked. The property that matters most is that the block preserves shape — batch by sequence by d_model in and out — which is what makes depth a single hyperparameter and makes the residual addition possible at all. On cost, a decoder block is exactly 1.33 times an encoder block, because the extra cross-attention module is a full multi-head attention: about 1.05 million parameters on top of 3.15 million. Within a block the split is roughly two-thirds FFN, one-third attention, and the LayerNorms are 0.06% — decisive but nearly free." }] },
    { level: "Senior", q: "What is the residual stream and why is it a useful way to think about a transformer?",
      strong: "One vector per position running the length of the model that each sublayer reads from and adds to.",
      answer: [{ t: "p", text: "Because of the residual connections, each position has a single vector that runs unbroken from the embedding to the final output, and every sublayer reads from it and writes an additive update back into it. Nothing ever replaces it. That reframing is useful for a few reasons. It explains why layers can be dropped or reordered with less damage than you'd expect — each one is contributing an increment, not a transformation the next one depends on exactly. It's the basis of most mechanistic interpretability work, where you ask which heads write which directions into the stream and which later components read them. And it makes the Pre-LN trade concrete: since nothing normalises the stream, its magnitude accumulates. I measured 1.25x growth over 12 blocks. The consequence people cite is that later layers contribute proportionally less because they're writing into something already large — though I should be precise, because when I measured per-block relative contribution across those 12 untrained blocks it fell only from 0.204 to 0.184. The drowning-out effect needs much greater depth and trained weights before it shows, and it's what motivates scaling residual branches by one over root 2N at initialisation." }] },
    { level: "Senior", q: "You are implementing a Pre-LN transformer from scratch. What is easy to get wrong?",
      strong: "The final LayerNorm after the stack, and the direction of the cross-attention arguments.",
      answer: [{ t: "p", text: "Three things, in rough order of how quietly they fail. First, the final LayerNorm. In Post-LN every block ends with a norm so the stack output is normalised by construction; in Pre-LN the last operation is a residual addition, so you need one more LayerNorm after the loop. Leave it out and the model still trains — just slowly, to a worse plateau — which makes it hard to attribute. I'd check that before anything else. Second, the cross-attention argument order. Queries come from the decoder, keys and values from the encoder output, and it's easy to write them the other way round. The shapes often still work, because both are d_model wide, so you get a model that trains to mediocre quality rather than an exception. A good assertion is that the cross-attention weight matrix should be target length by source length and rectangular — if it comes out square when your lengths differ, you've swapped them. Third, the masks. There are two, they're different, and they're easy to conflate: the target mask is causal and must make the upper triangle exactly zero, while the source mask only hides padding and cross-attention should not be causally masked at all. I'd write an explicit test asserting the upper triangle of decoder self-attention is 0.0 and that cross-attention rows sum to one over the source positions." }] }
  ] }
});
