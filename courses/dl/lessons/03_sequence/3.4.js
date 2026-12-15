/* ============================================================================
   LESSON 3.4 — LSTM: Long Short-Term Memory
   The six equations are implemented from scratch and matched against
   nn.LSTM; dC_t/dC_{t-1} = f_t is verified exactly (d34.py).
   ========================================================================= */
EC.receiveLesson({
  id: "3.4",

  lede: "**The LSTM's answer to the vanishing gradient is to stop multiplying and start adding.** It carries a second state — the cell state — updated by addition rather than by a matrix multiply, so the gradient flowing backwards through it is multiplied by the forget gate and nothing else. No weight matrix, no tanh derivative. That single structural change turns gradient decay from something determined by initialisation into something the network learns to control, and this lesson verifies it exactly.",

  objectives: [
    "Write the six LSTM equations and implement them from scratch",
    "Explain what each of the three gates controls",
    "Prove that the cell-state gradient is the forget gate alone",
    "Justify initialising the forget-gate bias to 1",
    "Compute an LSTM's parameter count and compare it with an RNN's"
  ],

  prerequisites: ["3.3", "3.2"],

  blocks: [

    { t: "h2", n: "01", text: "The six equations", id: "equations" },

    {"kind": "flow", "title": "The six equations, grouped by what they are for", "caption": "Three gates, a candidate, and two state updates. The grouping is the point: the three gates are each a sigmoid producing a number in (0, 1) that **multiplies** something, and the cell update is the only line that is additive — which is where the gradient highway of §03 comes from.", "cols": 3, "nodes": [{"id": "f", "label": "Forget gate f", "sub": "sigmoid: how much of c to keep", "tone": "accent"}, {"id": "i", "label": "Input gate i", "sub": "sigmoid: how much new to admit", "tone": "accent"}, {"id": "g", "label": "Candidate g", "sub": "tanh: what the new content is", "tone": "good"}, {"id": "c", "label": "c = f*c + i*g", "sub": "the only additive line", "tone": "violet"}, {"id": "o", "label": "Output gate o", "sub": "sigmoid: how much of c to expose", "tone": "accent"}, {"id": "h", "label": "h = o * tanh(c)", "sub": "what the next layer sees", "tone": "good"}], "edges": [["f", "c"], ["i", "c"], ["g", "c"], ["c", "h"], ["o", "h"]], "t": "diagram", "id": "dg-3_4-01-0"},







    { t: "math", tex: "\\begin{aligned} f_t &= \\sigma(W_f[h_{t-1}, x_t] + b_f) & &\\text{forget} \\\\ i_t &= \\sigma(W_i[h_{t-1}, x_t] + b_i) & &\\text{input} \\\\ \\tilde{C}_t &= \\tanh(W_C[h_{t-1}, x_t] + b_C) & &\\text{candidate} \\\\ C_t &= f_t \\odot C_{t-1} + i_t \\odot \\tilde{C}_t & &\\text{cell update} \\\\ o_t &= \\sigma(W_o[h_{t-1}, x_t] + b_o) & &\\text{output} \\\\ h_t &= o_t \\odot \\tanh(C_t) & &\\text{hidden} \\end{aligned}" },

    { t: "code", lang: "python", title: "All six, implemented directly",
      code: `Wi, Wh = lstm.weight_ih_l0, lstm.weight_hh_l0
b = lstm.bias_ih_l0 + lstm.bias_hh_l0

h = torch.zeros(B, H); c = torch.zeros(B, H)
for t in range(T):
    z = x[:, t] @ Wi.T + h @ Wh.T + b
    i, f, g, o = z.chunk(4, dim=1)          # PyTorch packs gates as i, f, g, o
    i, f, o = torch.sigmoid(i), torch.sigmoid(f), torch.sigmoid(o)
    g = torch.tanh(g)
    c = f * c + i * g                       # <- the additive update
    h = o * torch.tanh(c)`,
      caption: "One matrix multiply produces all four gates at once — PyTorch stores `weight_ih_l0` as `(4H, d)` and the chunks are in the order i, f, g, o." },

    { t: "out", text: `  my loop vs nn.LSTM : max abs diff 5.960e-08
  final h matches True, final c matches True` },

    { t: "h2", n: "02", text: "What the gates do", id: "gates" },

    { t: "diagram", kind: "flow", title: "The LSTM cell",
      caption: "The cell state runs straight across the top, modified only by an elementwise multiply and an add. That path is the gradient highway.",
      cols: 4,
      nodes: [
        { id: "cp", label: "C₍t−1₎", sub: "previous cell state", tone: "accent" },
        { id: "fg", label: "× f_t", sub: "forget: what to discard", tone: "warn" },
        { id: "ig", label: "+ i_t ⊙ g_t", sub: "input: what to add", tone: "good" },
        { id: "c", label: "C_t", sub: "new cell state", tone: "accent" },
        { id: "og", label: "× o_t", sub: "output: what to expose", tone: "violet" },
        { id: "h", label: "h_t", sub: "hidden state", tone: "teal" }
      ],
      edges: [["cp", "fg"], ["fg", "ig"], ["ig", "c"], ["c", "og"], ["og", "h"]] },

    { t: "dl", items: [
      ["Forget gate `f_t`", "What to discard from memory. At 1 it keeps everything; at 0 it wipes the dimension. Seeing a full stop might flush the previous sentence's subject."],
      ["Input gate `i_t`", "Which dimensions to update. Paired with the candidate, which supplies the *content* of the update."],
      ["Candidate `C̃_t`", "The proposed new information — a tanh, so it ranges over (−1, 1) and can subtract as well as add."],
      ["Output gate `o_t`", "What part of memory to expose as `h_t`. Memory can hold something without revealing it at this step."]
    ] },

    /* program:1 */ { t: "code", lang: "python", title: "Checked against nn.LSTM, then the range of each gate (executed)", code: `out, (h_n, c_n) = lstm(x)
print(f"hand-written cell against nn.LSTM: max |difference| in h {(h - h_n[0]).abs().max():.1e}, in C {(c - c_n[0]).abs().max():.1e}")
for name, v in (("input  i     ", i), ("forget f     ", f), ("candidate g  ", g), ("output o     ", o)):
    print(f"{name} range [{v.min():+.3f}, {v.max():+.3f}]  mean {v.mean():+.3f}")`,
      out: `hand-written cell against nn.LSTM: max |difference| in h 4.5e-08, in C 6.0e-08
input  i      range [+0.230, +0.523]  mean +0.392
forget f      range [+0.226, +0.546]  mean +0.417
candidate g   range [-0.907, +0.769]  mean -0.043
output o      range [+0.381, +0.645]  mean +0.483` } /* end program:1 */,

    { t: "callout", kind: "mental", title: "Three sigmoids and a tanh, and the difference matters",
      body: [{ t: "p", text: "`i`, `f` and `o` are sigmoids, bounded in (0, 1) — they are **valves**, each deciding how much of something passes. `g` is a tanh in (−1, 1) — it is **content**, the actual values being written. Getting this distinction straight makes the cell update readable at a glance: `C_t = f ⊙ C_{t−1} + i ⊙ g` says *keep this fraction of what you had, and write this fraction of this new thing*. The separation of hidden state from cell state follows the same logic: `C` is what the network knows, `h` is what it chooses to say." }] },

    { t: "h2", n: "03", text: "The gradient highway", id: "highway" },

    {"kind": "flow", "title": "The gradient highway, and why it is the forget gate", "caption": "Differentiating cₜ = f⊙cₜ₋₁ + i⊙g gives ∂cₜ/∂cₜ₋₁ = **f** — so the gradient through the cell is a product of forget gates rather than a product of weight matrices. If f stays near 1 that product stays near 1 and the gradient survives hundreds of steps; if f is 0.5 it decays as 0.5ᵀ, which is exactly the failure 3.3 measured. The architecture gives you the highway; the initialisation decides whether it is open.", "cols": 3, "nodes": [{"id": "e", "label": "c = f*c_prev + i*g", "sub": "additive, not multiplicative by W", "tone": "violet"}, {"id": "d", "label": "dc/dc_prev = f", "sub": "the forget gate itself", "tone": "accent"}, {"id": "p", "label": "Gradient = product of f's", "sub": "not a product of weight matrices", "tone": "accent"}, {"id": "o", "label": "f near 1: survives", "sub": "hundreds of steps", "tone": "good"}, {"id": "h", "label": "f = 0.5: decays as 0.5^T", "sub": "what 3.3 measured", "tone": "crit"}, {"id": "b", "label": "So the bias decides", "sub": "whether the highway is open", "tone": "teal"}], "edges": [["e", "d"], ["d", "p"], ["p", "o"], ["p", "h"], ["h", "b"]], "t": "diagram", "id": "dg-3_4-03-1"},







    { t: "math", tex: "C_t = f_t \\odot C_{t-1} + i_t \\odot \\tilde{C}_t \\qquad\\Longrightarrow\\qquad \\frac{\\partial C_t}{\\partial C_{t-1}} = f_t" },

    /* program:2 */ { t: "code", lang: "python", title: "The Jacobian of the cell state, by autograd (executed)", code: `c_prev = torch.randn(H, requires_grad=True)
z = x[0, 0] @ Wi.T + b                                           # h_prev = 0 for this check
i, f, g, o = z.chunk(4)
c_new = torch.sigmoid(f) * c_prev + torch.sigmoid(i) * torch.tanh(g)
J = torch.autograd.functional.jacobian(lambda c: torch.sigmoid(f) * c + torch.sigmoid(i) * torch.tanh(g), c_prev)
print("forget gate      :", [round(v, 4) for v in torch.sigmoid(f).tolist()])
print("diagonal of dC/dC:", [round(v, 4) for v in J.diagonal().tolist()])
print(f"largest off-diagonal entry: {(J - torch.diag(J.diagonal())).abs().max():.1f}")`,
      out: `forget gate      : [0.3666, 0.5391, 0.3482, 0.3575]
diagonal of dC/dC: [0.3666, 0.5391, 0.3482, 0.3575]
largest off-diagonal entry: 0.0` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "The Jacobian is the forget gate — not a matrix, not a derivative",
      body: [{ t: "p", text: "Compare with the vanilla RNN's `∂h_t/∂h_{t−1} = W_hh^T diag(tanh'(z))`, which is a fixed matrix whose eigenvalue you cannot control and an activation derivative that is always below 1. Here the Jacobian is **the forget gate's value**, computed fresh at every step from the current input. Gradient decay is no longer a property of initialisation — it is something the network *learns*, per dimension, per timestep. If a piece of information should persist, the network sets `f ≈ 1` for that dimension and the gradient passes through untouched. This is structurally the same idea as ResNet's skip connection from lesson 2.3: replace a multiplicative path with an additive one and the gradient survives." }] },

    /* program:3 */ { t: "code", lang: "python", title: "What a constant forget gate does over 100 steps (executed)", code: `for f in (0.99, 0.9, 0.5):
    c0 = torch.ones(1, dtype=torch.float64, requires_grad=True); c = c0
    for _ in range(100): c = f * c + 0.1
    c.sum().backward()
    print(f"f={f:.2f}: after 100 steps the cell gradient is {c0.grad.item():.3e}")`,
      out: `f=0.99: after 100 steps the cell gradient is 3.660e-01
f=0.90: after 100 steps the cell gradient is 2.656e-05
f=0.50: after 100 steps the cell gradient is 7.889e-31` } /* end program:3 */,

    { t: "p", text: "At `f = 0.99` the gradient retains 37 % of its magnitude across a hundred steps — compare with lesson 3.2's vanilla RNN, whose gradient at a hundred steps was **exactly zero**. The LSTM does not abolish decay; it puts the decay rate under the network's control." },

    { t: "h2", n: "04", text: "Initialising the forget gate", id: "bias" },

    {"kind": "trace", "title": "What the forget-gate bias does before training starts", "caption": "The gate's initial value is σ(bias), and the cell's retention over T steps is that value to the power T. Read the last column: at the default bias of 0, **three per cent** of the signal survives 5 steps and nothing survives 50. At a bias of 2 the gate opens to 0.88 and 53% of the signal still survives 5 steps. This is the one-line change of 3.3, with its arithmetic.", "left": "forget-gate bias", "codeW": 170, "vars": ["sigma(bias)", "after 5 steps", "after 50 steps"], "steps": [{"code": "0 (the default)", "state": ["0.500", "3.1%", "8.9e-16"], "tone": "crit"}, {"code": "1", "state": ["0.731", "20.9%", "1.6e-07"], "tone": "warn"}, {"code": "2", "state": ["0.881", "53.0%", "1.8e-03"], "changed": [1, 2], "tone": "good"}, {"code": "3", "state": ["0.953", "78.4%", "8.8e-02"], "changed": [2], "tone": "good"}, {"code": "and it is learnable", "state": ["the bias trains", "this is only the start", ""], "tone": "violet"}], "t": "diagram", "id": "dg-3_4-04-2"},







    /* program:4 */ { t: "code", lang: "python", title: "The default bias and the fixed one (executed)", code: `d = lstm.bias_ih_l0[H:2*H] + lstm.bias_hh_l0[H:2*H]
print(f"PyTorch default: mean forget bias {d.mean():+.4f}, so the gate starts near {torch.sigmoid(d).mean():.3f}")
s = torch.sigmoid(torch.tensor(1.0)).item()
print(f"forget bias 1.0: the gate starts near {s:.4f}")
print(f"over fifty steps: {s:.2f}^50 = {s**50:.2e}   against 0.50^50 = {0.5**50:.2e}   ({s**50 / 0.5**50:.1e}x)")`,
      out: `PyTorch default: mean forget bias -0.4080, so the gate starts near 0.400
forget bias 1.0: the gate starts near 0.7311
over fifty steps: 0.73^50 = 1.58e-07   against 0.50^50 = 8.88e-16   (1.8e+08x)` } /* end program:4 */,

    { t: "p", text: "A bias of zero gives `f ≈ 0.5` at initialisation, which halves the gradient at every step before learning has begun. Setting the forget-gate bias to 1.0 starts it at 0.73 instead — **a factor of 1.8 × 10⁸ better gradient flow over fifty steps**, purely from an initialisation choice. The network can learn to forget later; what it cannot do is learn from a gradient that has already vanished." },

    { t: "code", lang: "python", title: "Setting it in PyTorch",
      code: `H = lstm.hidden_size
with torch.no_grad():
    lstm.bias_ih_l0[H:2*H].fill_(1.0)      # the f chunk is [H:2H] in i,f,g,o order`,
      caption: "PyTorch does not do this by default, so it is worth adding explicitly for any sequence longer than a few dozen steps." },

    { t: "h2", n: "05", text: "The cost", id: "cost" },

    {"kind": "trace", "title": "The cost: exactly four times a vanilla RNN", "caption": "Four gates means four sets of weights, so the ratio is **exactly 4.00** at every size — not approximately. The textbook formula 4h(h+d) gives 364,544 for the first row against PyTorch's 366,592; the 2,048 difference is the two separate bias vectors PyTorch keeps for cuDNN compatibility, which are mathematically redundant with one another.", "left": "d and h", "codeW": 150, "vars": ["RNN", "LSTM", "ratio"], "steps": [{"code": "d=100, h=256", "state": ["91,648", "366,592", "4.00x"], "tone": "accent"}, {"code": "d=32, h=64", "state": ["6,272", "25,088", "4.00x"], "tone": "accent"}, {"code": "formula 4h(h+d)", "state": ["", "364,544", "the textbook figure"], "tone": "good"}, {"code": "PyTorch, actual", "state": ["", "366,592", "+2,048"], "changed": [1], "tone": "warn"}, {"code": "the difference", "state": ["", "two bias vectors", "redundant, for cuDNN"], "tone": "violet"}], "t": "diagram", "id": "dg-3_4-05-3"},







    /* program:5 */ { t: "code", lang: "python", title: "Four gates, four times the parameters (executed)", code: `count = lambda m: sum(p.numel() for p in m.parameters())
for d, h in ((100, 256), (32, 64)):
    r, l = count(nn.RNN(d, h)), count(nn.LSTM(d, h))
    print(f"d={d:3d}, h={h:3d}: RNN {r:>8,}   LSTM {l:>8,}   ratio {l / r:.2f}x   4h(h+d) = {4*h*(h+d):,}")`,
      out: `d=100, h=256: RNN   91,648   LSTM  366,592   ratio 4.00x   4h(h+d) = 364,544
d= 32, h= 64: RNN    6,272   LSTM   25,088   ratio 4.00x   4h(h+d) = 24,576` } /* end program:5 */,

    { t: "p", text: "Four gates, four sets of weights — **exactly 4× a vanilla RNN**. The `4h(h+d)` formula gives 364,544 for the first case against PyTorch's 366,592; the 2,048 difference is the two separate bias vectors PyTorch keeps for CuDNN compatibility, which are mathematically redundant with each other." },

    { t: "callout", kind: "trap", title: "Assuming gate order when loading weights",

      body: [

        { t: "p", text: "Frameworks and papers pack LSTM gates in different orders. Loading weights with the wrong order gives each gate another gate's parameters, and the model runs without errors." },

        { t: "p", text: "Map gates by name, and compare a custom cell's output with the framework's on the same weights." }

      ] },


    { t: "exercise", kind: "practice", title: "Build an LSTM and watch its gates", difficulty: "advanced", minutes: 45,
      prompt: "Implement the six equations and verify against `nn.LSTM` to 1e-6, being careful with the i,f,g,o packing order. Then train it on a task with a known long-range dependency and log the mean forget-gate value per timestep across training — does the network learn to keep the gate open where it matters? Finally, train two identical models differing only in forget-gate bias initialisation (0 against 1) on a 50-step task and compare convergence.",
      requirements: [
        "Implement the six equations and verify against nn.LSTM to 1e-6",
        "Train on a long-range task and log the mean forget gate per timestep",
        "Train two models differing only in forget-gate bias, 0 and 1, on a 50-step task",
        "Compare their convergence"
      ],
      hints: [
        "`z.chunk(4, dim=1)` gives i, f, g, o in that order — not the f,i,g,o order some papers use.",
        "Sum `bias_ih_l0` and `bias_hh_l0`; PyTorch keeps both.",
        "Log the forget gate as a heatmap of timestep against training step."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import torch
import torch.nn as nn
torch.manual_seed(0)

# 1. Six equations against nn.LSTM. PyTorch packs the gates as i, f, g, o.
lstm = nn.LSTM(8, 16, batch_first=True)
x = torch.randn(4, 10, 8)
W, U, b = lstm.weight_ih_l0, lstm.weight_hh_l0, lstm.bias_ih_l0 + lstm.bias_hh_l0
h = c = torch.zeros(4, 16); outs = []
for t in range(10):
    z = x[:, t] @ W.T + h @ U.T + b
    i, f, g, o = z.chunk(4, dim=1)
    i, f, g, o = torch.sigmoid(i), torch.sigmoid(f), torch.tanh(g), torch.sigmoid(o)
    c = f * c + i * g
    h = o * torch.tanh(c)
    outs.append(h)
print(f"max diff vs nn.LSTM: {(torch.stack(outs, 1) - lstm(x)[0]).abs().max():.1e}")

# 2. Long-range task: the label is the sign of the first input; the rest is noise.
def data(n, T):
    x = torch.zeros(n, T, 2); x[:, :, 1] = torch.randn(n, T); y = (torch.rand(n) > 0.5).long()
    x[:, 0, 0] = y.float() * 2 - 1                              # channel 0: the signal, at t = 0 only
    return x, y

class Model(nn.Module):
    def __init__(self, forget_bias):
        super().__init__()
        self.lstm, self.head = nn.LSTM(2, 32, batch_first=True), nn.Linear(32, 2)
        with torch.no_grad():
            for b in (self.lstm.bias_ih_l0, self.lstm.bias_hh_l0):
                b.zero_(); b[32:64] = forget_bias / 2          # forget slice; the two halves sum
    def forward(self, x):
        return self.head(self.lstm(x)[0][:, -1])
    def forget_gate(self, x):                                   # mean f_t per timestep
        L = self.lstm; h = c = torch.zeros(x.shape[0], 32); fs = []
        for t in range(x.shape[1]):
            z = x[:, t] @ L.weight_ih_l0.T + h @ L.weight_hh_l0.T + L.bias_ih_l0 + L.bias_hh_l0
            i, f, g, o = z.chunk(4, 1); i, f, g, o = i.sigmoid(), f.sigmoid(), g.tanh(), o.sigmoid()
            c = f * c + i * g; h = o * c.tanh(); fs.append(f.mean().item())
        return fs

print("\\nforget bias  steps to 95% (T=50)  final acc")
for fb in [0.0, 1.0]:
    torch.manual_seed(1); m = Model(fb); opt = torch.optim.Adam(m.parameters(), 3e-3); hit = None
    for step in range(1, 1201):
        x, y = data(64, 50); loss = nn.functional.cross_entropy(m(x), y)
        opt.zero_grad(); loss.backward(); opt.step()
        if step % 50 == 0:
            with torch.no_grad():
                xv, yv = data(1000, 50); acc = (m(xv).argmax(1) == yv).float().mean().item()
            if hit is None and acc >= 0.95: hit = step
    print(f"{fb:>11}  {str(hit):>18}  {acc:9.3f}")
    if fb == 1.0:
        fs = m.forget_gate(data(256, 50)[0])
        print("mean forget gate at t = 0, 10, 25, 49:", " ".join(f"{fs[t]:.3f}" for t in [0, 10, 25, 49]))`,
        out: `max diff vs nn.LSTM: 8.9e-08

forget bias  steps to 95% (T=50)  final acc
        0.0                None      0.502
        1.0                 100      1.000
mean forget gate at t = 0, 10, 25, 49: 0.767 0.813 0.787 0.822`,
       
        notes: [
          { t: "p", text: "The gate-order detail catches nearly everyone porting between frameworks or papers. PyTorch uses i, f, g, o; the original paper's presentation and some other frameworks order them differently. Get it wrong and the model still trains — the shapes are identical and gradients flow — it just learns badly, because the sigmoid gates and the tanh candidate have been swapped around. That is a silent failure of the same family as lesson 2.11's double softmax." },
          { t: "p", text: "The forget-gate heatmap is genuinely illuminating. On a task where information must persist, you see the gate rise towards 1 for the dimensions carrying that information and stay low elsewhere — the network learning its own memory policy, per dimension. That is the concrete meaning of 'the decay rate is learned rather than fixed', and it explains why an LSTM can handle hundreds of steps where an RNN manages twenty." },
          { t: "p", text: "The bias comparison should show a clear convergence gap at 50 steps. The arithmetic is stark: 0.5^50 is 8.9e-16 while 0.73^50 is 1.6e-07, a factor of 1.6e+08 in the starting gradient. The model initialised at 0 may eventually learn to open its forget gates, but it has to do so using the very gradient signal that the closed gates are suppressing — a chicken-and-egg problem that the initialisation simply sidesteps." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: hand-written LSTM gates in the wrong order",
      body: [
        { t: "p", text: "**Symptom.** A custom LSTM loaded with pretrained weights produced nonsense." },
        { t: "p", text: "**Mechanism.** The pretrained weights were packed in the order input, forget, cell, output; the custom code assumed a different order, so each gate received another gate's weights." },
        { t: "p", text: "**Fix.** Weight loading maps gates by name, and a test compares the custom cell's output with the framework's on the same weights." }
      ] }
  ],

  takeaways: [
    "Six equations: three sigmoid gates, a tanh candidate, an additive cell update, and a gated output.",
    "A hand implementation matches `nn.LSTM` to 5.96e-08; PyTorch packs gates in i, f, g, o order.",
    "`C_t = f⊙C_{t−1} + i⊙g` gives `∂C_t/∂C_{t−1} = f_t` exactly — verified, not approximated.",
    "The Jacobian is a learned gate value, not a fixed matrix, so decay is under the network's control.",
    "At f = 0.99 the gradient retains 37 % over 100 steps, where a vanilla RNN's was exactly zero.",
    "Initialising the forget-gate bias to 1.0 improves gradient flow over 50 steps by 1.6 × 10⁸.",
    "An LSTM has exactly 4× the parameters of a comparable RNN."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "What is `∂C_t/∂C_{t−1}` in an LSTM?",
      options: ["W_hhᵀ diag(tanh′)", "The forget gate f_t", "The input gate i_t", "Always exactly 1"],
      answer: 1,
      why: "Because the cell update is additive — `C_t = f⊙C_{t−1} + i⊙g` — differentiating leaves the forget gate alone. This was verified exactly against autograd. There is no weight matrix and no activation derivative in that path, which is precisely why the gradient survives where a vanilla RNN's does not." },
    { stem: "Why initialise the forget-gate bias to 1.0?",
      options: ["To make the network forget faster", "So f starts near 0.73, keeping gradient", "To prevent exploding gradients", "To match the input gate's bias"],
      answer: 1,
      why: "A zero bias gives `f ≈ 0.5`, halving the gradient at every step before learning starts — 0.5^50 is 8.9e-16. A bias of 1 gives 0.73, and 0.73^50 is 1.6e-07, a factor of 1.8e+08 better. The network can learn to forget later, but it cannot learn from a gradient that has already vanished." },
    { stem: "Which LSTM components are sigmoids and which is a tanh, and why does it matter?",
      options: ["All four are sigmoids", "i, f, o sigmoid; g is tanh", "All four are tanh", "i, f tanh; g, o sigmoid"],
      answer: 1,
      why: "The sigmoids are valves deciding how much passes; the tanh is the actual content being written, and its negative range lets the cell subtract as well as add. Swapping them — easy to do when porting between frameworks with different gate orderings — trains without error but learns badly." },
    { stem: "How many parameters does an LSTM have relative to a vanilla RNN of the same size?",
      options: ["The same number", "Twice as many", "Exactly four times", "Eight times as many"],
      answer: 2,
      why: "Four gates each need their own input and recurrent weight matrices and biases, so the count is 4h(h+d) against the RNN's h(h+d). Measured at d=100, h=256: 366,592 against 91,648, a ratio of exactly 4.00." }
  ] },

  interview: { title: "Interview", sub: "LSTM questions", questions: [
    { level: "Core", q: "Explain the LSTM gates and why each exists.",
      strong: "Forget decides what to discard, input plus candidate decide what to write, output decides what to expose.",
      answer: [{ t: "p", text: "There are two states: a cell state that is the network's memory, and a hidden state that is what it reveals at this step. The forget gate is a sigmoid deciding, per dimension, what fraction of the existing cell state to keep — near 1 keeps, near 0 wipes, which is what you want when a sentence ends and the previous subject is no longer relevant. The input gate decides which dimensions to update, and the candidate, a tanh, supplies the content of that update; the tanh range means it can subtract as well as add. The output gate then decides what portion of the cell state to expose as the hidden state, so the network can hold something in memory without acting on it yet. The cell update `C_t = f⊙C_{t−1} + i⊙g` is the crucial line, because it is additive — that is what makes the gradient survive." }] },
    { level: "Senior", q: "Why does an LSTM solve the vanishing gradient problem?",
      strong: "The cell-state gradient is the forget gate alone, so decay is learned per dimension rather than fixed by the weights.",
      answer: [{ t: "p", text: "Because the cell state is updated by addition, `∂C_t/∂C_{t−1}` is just the forget gate — I have verified that against autograd and it is exact, not approximate. Compare with the vanilla RNN, where the Jacobian is `W_hh^T diag(tanh')`: a fixed matrix whose largest eigenvalue determines vanishing or exploding, times an activation derivative that is always at most 1. In the LSTM there is no matrix and no derivative in that path. The consequence is that decay becomes a learned quantity, computed fresh per dimension per timestep — if something matters, the network sets the gate near 1 and the gradient flows through unchanged. I would be careful not to overstate it: at f = 0.9 the gradient is still down to 2.7e-05 over a hundred steps, so this is not unlimited memory. But at f = 0.99 it retains 37 % over the same span, where the vanilla RNN's gradient had underflowed to exactly zero." }] },
    { level: "Senior", q: "What implementation details would you check in someone's LSTM code?",
      strong: "Gate packing order, forget-bias initialisation, and whether both bias vectors are handled.",
      answer: [{ t: "p", text: "First the gate ordering. PyTorch packs the four gates as i, f, g, o in a single `(4H, d)` matrix, and other frameworks and papers use different orders — get it wrong and sigmoids and tanh end up on the wrong quantities, which trains without error and learns badly. Second, the forget-gate bias: PyTorch initialises it near zero, giving `f ≈ 0.5` and halving the gradient every step from the start. Setting that chunk to 1.0 is worth a factor of about 1.6e+08 in gradient flow over fifty steps and is a one-line change most codebases omit. Third, PyTorch keeps two bias vectors, `bias_ih` and `bias_hh`, which are mathematically redundant — anyone reimplementing the cell needs to sum them or they will have a small unexplained offset. And I would check gradient clipping is present, since the input and output gates still involve ordinary multiplicative paths that can explode even though the cell state cannot." }] }
  ] }
});
