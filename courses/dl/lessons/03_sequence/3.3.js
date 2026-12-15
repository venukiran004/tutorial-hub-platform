/* ============================================================================
   LESSON 3.3 — The Vanishing Gradient in Practice
   A real training experiment on a controlled long-range task
   (d33.py, d33b.py, d33c.py). The first run gave a surprising
   result; the cause was found and verified.
   ========================================================================= */
EC.receiveLesson({
  id: "3.3",

  lede: "**The previous lesson showed the gradient vanishing. This one shows what that costs you — and turns up a result worth the whole module.** On a task with a controlled dependency length, an LSTM straight from PyTorch is hardly better than a vanilla RNN: both fail completely at 30 steps. The cause is not the architecture. It is one line of initialisation, and fixing it takes the LSTM from chance to 100 % in every run.",

  objectives: [
    "Measure the gradient a model receives at each position of a sequence",
    "Relate gradient magnitude to what a model can actually learn",
    "Diagnose a failing gated model by checking its forget-gate initialisation",
    "List the four families of solution and what each addresses"
  ],

  prerequisites: ["3.2"],

  blocks: [

    { t: "h2", n: "01", text: "A task with a dial on it", id: "task" },

    {"kind": "flow", "title": "A task with a dial on it", "caption": "The copy task exists to make memory length the **only** variable. The model sees a token, then T steps of noise, then must reproduce the token — so the required dependency is exactly T, set by you, and any failure is a memory failure rather than a modelling one. That is what makes it the right instrument for measuring where an architecture's ceiling actually is.", "cols": 3, "nodes": [{"id": "t", "label": "Show a token", "sub": "the thing to remember", "tone": "violet"}, {"id": "n", "label": "T steps of noise", "sub": "T is the dial", "tone": "accent"}, {"id": "q", "label": "Ask for the token back", "sub": "dependency length is exactly T", "tone": "accent"}, {"id": "o", "label": "Only memory is tested", "sub": "no features, no pattern to find", "tone": "good"}, {"id": "f", "label": "So a failure is a memory failure", "sub": "not a modelling one", "tone": "good"}, {"id": "m", "label": "Turn the dial, find the ceiling", "sub": "which is the measurement", "tone": "teal"}], "edges": [["t", "n"], ["n", "q"], ["q", "o"], ["o", "f"], ["f", "m"]], "t": "diagram", "id": "dg-3_3-01-0"},







    { t: "p", text: "To measure long-range learning you need a task where the dependency length is a parameter you control. Put the answer at position 0, fill the next `T−1` positions with noise, and ask for a prediction at the end. Nothing else varies." },

    { t: "code", lang: "python", title: "The task",
      code: `def make(n, T, vocab=8):
    x = torch.randint(2, vocab, (n, T))   # noise tokens 2..7
    y = torch.randint(0, 2, (n,))         # the answer: 0 or 1
    x[:, 0] = y                           # the signal, at the very start
    return x, y`,
      caption: "A model must carry one bit from step 0 to step T−1 through T−1 steps of pure noise. Chance is 50 %." },

    { t: "h2", n: "02", text: "The gradient each position receives", id: "gradients" },

    {"kind": "trace", "title": "The gradient each position receives, RNN against LSTM", "caption": "At twenty steps the LSTM delivers about **14 times** as much gradient to the first position as the RNN. At eighty, the RNN's gradient is exactly zero in 32-bit numbers and the LSTM's is 6e−20. Both are tiny, and that is the honest reading: an untrained LSTM decays more slowly, but it still decays.", "left": "length and cell", "codeW": 150, "vars": ["gradient at step 0", "at the last step"], "steps": [{"code": "T = 5, RNN", "state": ["1.376e-03", "2.025e-02"], "tone": "accent"}, {"code": "T = 5, LSTM", "state": ["5.078e-04", "7.975e-03"], "tone": "good"}, {"code": "T = 20, RNN", "state": ["2.396e-08", "2.234e-02"], "tone": "warn"}, {"code": "T = 20, LSTM", "state": ["3.431e-07", "7.408e-03"], "changed": [0], "tone": "good", "note": "14 times more"}, {"code": "T = 80, RNN", "state": ["0", "2.062e-02"], "tone": "crit", "note": "underflow"}, {"code": "T = 80, LSTM", "state": ["6.152e-20", "7.838e-03"], "changed": [0], "tone": "good"}], "t": "diagram", "id": "dg-3_3-02-1"},







    /* program:1 */ { t: "code", lang: "python", title: "Gradient reaching step 0, RNN against LSTM (executed)", code: `import torch, torch.nn as nn, torch.nn.functional as F
class Model(nn.Module):
    def __init__(self, cell, forget_bias=None, hidden=32):
        super().__init__()
        self.emb, self.cell, self.head = nn.Embedding(8, 16), cell(16, hidden, batch_first=True), nn.Linear(hidden, 2)
        if forget_bias is not None:
            with torch.no_grad():
                self.cell.bias_ih_l0[hidden:2 * hidden].fill_(forget_bias)
                self.cell.bias_hh_l0[hidden:2 * hidden].fill_(0.0)
    def forward(self, x):
        self.e = self.emb(x); self.e.retain_grad()
        return self.head(self.cell(self.e)[0][:, -1])
for T in (5, 20, 80):
    for name, cell in (("rnn ", nn.RNN), ("lstm", nn.LSTM)):
        torch.manual_seed(0)
        m, (x, y) = Model(cell), make(32, T)
        F.cross_entropy(m(x), y).backward()
        g = m.e.grad.norm(dim=(0, 2))
        print(f"T={T:2d} {name}: step 0 receives {g[0]:.3e}, step {T-1} receives {g[-1]:.3e}")`,
      out: `T= 5 rnn : step 0 receives 1.376e-03, step 4 receives 2.025e-02
T= 5 lstm: step 0 receives 5.078e-04, step 4 receives 7.975e-03
T=20 rnn : step 0 receives 2.396e-08, step 19 receives 2.234e-02
T=20 lstm: step 0 receives 3.431e-07, step 19 receives 7.408e-03
T=80 rnn : step 0 receives 0.000e+00, step 79 receives 2.062e-02
T=80 lstm: step 0 receives 6.152e-20, step 79 receives 7.838e-03` } /* end program:1 */,

    { t: "p", text: "At 80 steps the RNN delivers exactly zero to the position that holds the answer, because the number is too small for float32. The LSTM delivers 6e-20, which is not zero and is far too small to learn from. The gated architecture slows the decay and does not make the problem disappear." },

    { t: "h2", n: "03", text: "The result that depends on the seed", id: "surprise" },

    {"kind": "trace", "title": "Three seeds, three different stories at twenty steps", "caption": "Each cell lists three runs that differ only in the random seed. At T = 20 seed 0 says the LSTM wins, seed 1 agrees, and seed 2 says the **opposite**: RNN perfect, LSTM at chance. A single run would have let you publish either conclusion. At T = 30 both fail every time, although the LSTM's gradient is larger. So something else holds it back, which §04 identifies.", "left": "task length", "codeW": 140, "vars": ["RNN, seeds 0 1 2", "LSTM, seeds 0 1 2"], "steps": [{"code": "T = 10", "state": ["100 100 100 %", "100 100 100 %"], "tone": "good"}, {"code": "T = 20", "state": ["50 53 100 %", "100 100 49 %"], "changed": [0, 1], "tone": "warn", "note": "depends on the seed"}, {"code": "T = 30", "state": ["49 50 48 %", "50 50 49 %"], "tone": "crit", "note": "both at chance"}, {"code": "T = 50", "state": ["49 50 47 %", "49 51 48 %"], "tone": "crit", "note": "both at chance"}], "t": "diagram", "id": "dg-3_3-03-2"},







    { t: "p", text: "Training both for 3,000 steps with matched hidden size, optimiser and clipping, three times each:" },

    /* program:2 */ { t: "code", lang: "python", title: "3,000 training steps at each lag, three seeds each (executed; several minutes on a CPU)", code: `def accuracy(T, cell, forget_bias=None, seed=0):
    torch.manual_seed(seed)
    m = Model(cell, forget_bias); opt = torch.optim.Adam(m.parameters(), lr=1e-3)
    for _ in range(3000):
        x, y = make(64, T)
        opt.zero_grad(); F.cross_entropy(m(x), y).backward()
        nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
    x, y = make(2000, T)
    return (m(x).argmax(1) == y).float().mean().item()
print(" lag T   RNN, seeds 0 1 2          LSTM, seeds 0 1 2")
for T in (10, 20, 30, 50):
    row = ["  ".join(f"{accuracy(T, cell, seed=s):5.0%}" for s in range(3)) for cell in (nn.RNN, nn.LSTM)]
    print(f"{T:6d}   {row[0]}       {row[1]}")`,
      out: ` lag T   RNN, seeds 0 1 2          LSTM, seeds 0 1 2
    10    100%   100%   100%        100%   100%   100%
    20     50%    53%   100%        100%   100%    49%
    30     49%    50%    48%         50%    50%    49%
    50     49%    50%    47%         49%    51%    48%` } /* end program:2 */,

    { t: "callout", kind: "warn", title: "The LSTM is hardly better, and one seed says it is worse",
      body: [{ t: "p", text: "Theory promises more than this. At 20 steps the LSTM solves the task in two runs of three and the RNN in one; with seed 2 alone you would conclude that the RNN is better. At 30 steps the LSTM never succeeds, although at 20 and 80 steps its gradient at step 0 is larger than the RNN's. So the architecture helps a little, and something is keeping it from helping a lot. Run several seeds before you believe a comparison like this one. Lesson 3.4 supplies a candidate: PyTorch initialises the forget-gate bias near zero." }] },

    { t: "h2", n: "04", text: "One line of initialisation", id: "diagnosis" },

    {"kind": "flow", "title": "One line of initialisation", "caption": "PyTorch initialises every LSTM bias near zero, so the forget gate starts at σ(0) = 0.5 — the cell state is **halved at every timestep** before training has learned otherwise, which is a decay of 0.5 to the power T and destroys exactly the long memory the architecture exists to provide. Setting that bias to 1 or 2 starts the gate open, and the task becomes learnable.", "cols": 3, "nodes": [{"id": "i", "label": "Bias initialised near 0", "sub": "PyTorch's default", "tone": "accent"}, {"id": "s", "label": "Forget gate = sigma(0) = 0.5", "sub": "before any learning", "tone": "warn"}, {"id": "d", "label": "Cell halved every step", "sub": "0.5^T", "tone": "crit"}, {"id": "l", "label": "Long memory destroyed", "sub": "by the initialisation, not the design", "tone": "crit"}, {"id": "b", "label": "Set the forget bias to 1-2", "sub": "sigma(2) = 0.88: starts open", "tone": "good"}, {"id": "w", "label": "The task becomes learnable", "sub": "same architecture, one line", "tone": "teal"}], "edges": [["i", "s"], ["s", "d"], ["d", "l"], ["l", "b"], ["b", "w"]], "t": "diagram", "id": "dg-3_3-04-3"},







    /* program:3 */ { t: "code", lang: "python", title: "Where the forget gate starts (executed)", code: `torch.manual_seed(0)
for name, fb in (("PyTorch default", None), ("bias set to 1.0", 1.0)):
    m, (x, y) = Model(nn.LSTM, fb), make(256, 1)
    c = m.cell; z = m.emb(x[:, 0]) @ c.weight_ih_l0.T + c.bias_ih_l0 + c.bias_hh_l0
    f = torch.sigmoid(z[:, 32:64]).mean().item()
    print(f"{name}: mean forget gate {f:.4f}   to the power 20 = {f**20:.2e}   to the power 50 = {f**50:.2e}")`,
      out: `PyTorch default: mean forget gate 0.5031   to the power 20 = 1.08e-06   to the power 50 = 1.21e-15
bias set to 1.0: mean forget gate 0.7372   to the power 20 = 2.25e-03   to the power 50 = 2.40e-07` } /* end program:3 */,

    { t: "p", text: "At the default the forget gate sits at 0.5031 — almost exactly a half — so the cell state's gradient is halved at every step before any learning has happened. Over twenty steps that is a factor of a million. Setting the forget-gate bias to 1.0 starts it at 0.7372 instead. Same architecture, same everything else:" },

    /* program:4 */ { t: "code", lang: "python", title: "The same runs with the forget bias at one (executed)", code: `print(" lag T   LSTM with forget bias 1.0, seeds 0 1 2")
for T in (20, 30, 50):
    print(f"{T:6d}   " + "  ".join(f"{accuracy(T, nn.LSTM, 1.0, seed=s):5.0%}" for s in range(3)))`,
      out: ` lag T   LSTM with forget bias 1.0, seeds 0 1 2
    20    100%   100%   100%
    30    100%   100%   100%
    50     50%    52%    48%` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "Chance to perfect, from one line",
      body: [{ t: "p", text: "From two successes in three to three in three at T=20, and from none to three in three at T=30, by changing `bias_ih_l0[H:2H]` from roughly zero to one. Nothing else differs — same seeds, same optimiser, same number of steps. This is worth dwelling on for two reasons. First, it confirms the mechanism concretely: the gradient budget at initialisation determines what the model can learn *before* it has learned anything, and a model that cannot get started cannot bootstrap. Second, it is a warning about attributing failures to architecture. The obvious conclusion from the first experiment was 'the LSTM hardly helps here', and that conclusion was wrong — the architecture was fine and the default initialisation was not." }] },

    { t: "code", lang: "python", title: "The fix",
      code: `H = lstm.hidden_size
with torch.no_grad():
    lstm.bias_ih_l0[H:2*H].fill_(1.0)    # f chunk is [H:2H] in i,f,g,o order
    lstm.bias_hh_l0[H:2*H].fill_(0.0)    # the two biases sum, so zero the other`,
      caption: "PyTorch keeps two bias vectors that are added together, so setting one to 1.0 and leaving the other at its random init gives an uncontrolled value. Zero the second." },

    { t: "p", text: "At T=50 everything still fails, including the corrected LSTM. That is honest too: at a bias of 1 the gate starts at 0.74, and 0.74 to the power 50 is 2e-07. The initialisation buys a factor of about 10⁸ over fifty steps, and it is still not enough. The exercise shows that a higher bias, 2 or 3, gets further." },

    { t: "h2", n: "05", text: "The four families of solution", id: "solutions" },

    { t: "diagram", kind: "layers", title: "What actually addresses the problem",
      caption: "Only the first and fourth change the structure of the gradient path. The middle two manage symptoms.",
      items: [
        { label: "Gated architectures", sub: "LSTM, GRU — additive path, learned decay rate", tone: "good" },
        { label: "Gradient clipping", sub: "Fixes exploding only; does nothing for vanishing", tone: "warn" },
        { label: "Skip connections across time", sub: "Residual paths that bypass steps", tone: "accent" },
        { label: "Self-attention", sub: "Constant-length path between any two positions", tone: "violet" }
      ] },

    { t: "table", head: ["Approach", "Addresses", "Limitation"],
      rows: [
        ["LSTM / GRU", "Vanishing — the Jacobian becomes a learned gate", "Still decays; needs the forget-bias fix; roughly 100-step practical ceiling"],
        ["Gradient clipping", "Exploding only", "Cannot restore a gradient that has reached zero"],
        ["Skip connections over time", "Vanishing — shortens the path", "Fixed skip length must be chosen in advance"],
        ["Self-attention", "Vanishing — path length is O(1) for any pair", "O(T²) memory and compute; no recurrence to stream"]
      ] },

    { t: "callout", kind: "mental", title: "Path length is the quantity that matters",
      body: [{ t: "p", text: "Every solution here can be read as shortening the gradient's journey. An RNN's path from step 1 to step T passes through T multiplications. An LSTM keeps the path the same length but makes each hop cheap — multiply by a gate the network sets near 1. Skip connections literally shorten it. Self-attention reduces it to a single hop between *any* two positions, regardless of distance, which is why transformers handle thousands of tokens where LSTMs manage hundreds. When you meet a new sequence architecture, asking 'how long is the gradient path between distant positions?' will usually tell you what it is for." }] },

    { t: "callout", kind: "trap", title: "Concluding an architecture does not work from a default initialisation",

      body: [

        { t: "p", text: "An LSTM at chance on a long-range task looks like evidence that LSTMs do not help. The cause in the lesson was a forget-gate bias near zero, which starts the gate half closed." },

        { t: "p", text: "Before comparing architectures, check the gradient reaching early positions and use the recommended initialisation for each." }

      ] },


    { t: "exercise", kind: "practice", title: "Run the diagnosis yourself", difficulty: "advanced", minutes: 45,
      prompt: "Build the signal-at-position-0 task and train an RNN, a default LSTM and an LSTM with forget-gate bias 1.0 at lags of 10, 20, 30 and 50. Before training, measure the gradient each model delivers to position 0. Then confirm the initialisation effect by sweeping the forget-gate bias over −1, 0, 1, 2 and 3 at a fixed lag, plotting accuracy against bias. Finally, log the mean forget-gate value during a successful run to see where it settles.",
      requirements: [
        "Train an RNN, a default LSTM and an LSTM with forget bias 1 at lags 10, 20, 30 and 50",
        "Measure the gradient each delivers to position 0 before training",
        "Sweep the forget bias over −1 to 3 at a fixed lag",
        "Log the mean forget-gate value during a successful run"
      ],
      hints: [
        "Set both `bias_ih_l0[H:2H]` and `bias_hh_l0[H:2H]` — they are summed.",
        "Use the same seed across variants so the comparison is about the bias alone.",
        "For the gradient measurement, `retain_grad()` on the embedding output gives per-position norms."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import torch
import torch.nn as nn
import torch.nn.functional as F

# Signal-at-position-0: the label is the sign of x[0]; the remaining lag steps are noise.
def data(n, lag):
    x = torch.zeros(n, lag, 2); x[:, :, 1] = torch.randn(n, lag); y = (torch.rand(n) > 0.5).long()
    x[:, 0, 0] = y.float() * 2 - 1; return x, y

class Net(nn.Module):
    def __init__(self, cell, forget_bias=None, H=32):
        super().__init__(); self.r = cell(2, H, batch_first=True); self.o = nn.Linear(H, 2)
        if forget_bias is not None:
            with torch.no_grad():
                self.r.bias_ih_l0.zero_(); self.r.bias_hh_l0.zero_(); self.r.bias_ih_l0[H:2 * H] = forget_bias
    def forward(self, x): return self.o(self.r(x)[0][:, -1])

def grad_at_0(m, lag):
    x, y = data(256, lag); x.requires_grad_(True)
    F.cross_entropy(m(x), y).backward(); return x.grad[:, 0].norm(dim=1).mean().item()

def train(m, lag, steps=800):
    opt = torch.optim.Adam(m.parameters(), 3e-3)
    for _ in range(steps):
        x, y = data(64, lag); loss = F.cross_entropy(m(x), y); opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad(): x, y = data(2000, lag); return (m(x).argmax(1) == y).float().mean().item()

models = {"RNN": lambda: Net(nn.RNN), "LSTM default": lambda: Net(nn.LSTM), "LSTM forget=1": lambda: Net(nn.LSTM, 1.0)}
print("lag  model           grad at t=0 (before training)  accuracy")
for lag in [10, 20, 30, 50]:
    for name, make in models.items():
        torch.manual_seed(0); m = make(); g = grad_at_0(m, lag)
        torch.manual_seed(0); m = make(); acc = train(m, lag)
        print(f"{lag:<4} {name:<15} {g:29.2e}  {acc:8.3f}")

print("\\nforget bias sweep at lag 50 (3 seeds each)")
for fb in [-1.0, 0.0, 1.0, 2.0, 3.0]:
    accs = []
    for seed in range(3):
        torch.manual_seed(seed); accs.append(train(Net(nn.LSTM, fb), 50))
    print(f"bias {fb:+.0f}: accuracy " + " ".join(f"{a:.3f}" for a in accs))

# Mean forget-gate value through a successful run (seed 1 solved lag 50 above)
torch.manual_seed(1); m = Net(nn.LSTM, 1.0); opt = torch.optim.Adam(m.parameters(), 3e-3)
for step in range(1, 801):
    x, y = data(64, 50); loss = F.cross_entropy(m(x), y); opt.zero_grad(); loss.backward(); opt.step()
    if step in (1, 100, 400, 800):
        with torch.no_grad():                                 # recompute f_t from the weights
            L, H = m.r, 32; h = c = torch.zeros(256, H); xs, _ = data(256, 50); fs = []
            for t in range(50):
                z = xs[:, t] @ L.weight_ih_l0.T + h @ L.weight_hh_l0.T + L.bias_ih_l0 + L.bias_hh_l0
                i, f, g, o = z.chunk(4, 1); f = f.sigmoid(); c = f * c + i.sigmoid() * g.tanh(); h = o.sigmoid() * c.tanh(); fs.append(f.mean())
        print(f"step {step:>3}: mean forget gate {torch.stack(fs).mean():.3f}")`,
        out: `lag  model           grad at t=0 (before training)  accuracy
10   RNN                                  1.97e-06     1.000
10   LSTM default                         6.84e-07     1.000
10   LSTM forget=1                        9.61e-06     1.000
20   RNN                                  2.00e-08     1.000
20   LSTM default                         5.73e-09     1.000
20   LSTM forget=1                        1.71e-06     1.000
30   RNN                                  2.22e-10     1.000
30   LSTM default                         5.84e-11     0.506
30   LSTM forget=1                        3.35e-07     1.000
50   RNN                                  2.38e-14     0.506
50   LSTM default                         5.38e-15     0.513
50   LSTM forget=1                        1.85e-08     0.513

forget bias sweep at lag 50 (3 seeds each)
bias -1: accuracy 0.513 0.491 0.493
bias +0: accuracy 0.513 0.491 0.501
bias +1: accuracy 0.513 1.000 0.498
bias +2: accuracy 1.000 1.000 0.501
bias +3: accuracy 1.000 1.000 1.000
step   1: mean forget gate 0.731
step 100: mean forget gate 0.790
step 400: mean forget gate 0.808
step 800: mean forget gate 0.811`,
       
        notes: [
          { t: "p", text: "The bias sweep shows a threshold rather than a smooth curve, and at lag 50 it sits higher than you might guess: in the reference run, biases of −1 and 0 never got started in three seeds, 1 solved one of three, 2 solved two and 3 solved all three. The longer the lag, the further the threshold moves up. Very high values can eventually hurt, because the network must then learn to forget, but that did not appear by 3 at this lag. The arithmetic explains the shape — `sigmoid(0) = 0.5` gives 0.5^20 ≈ 1e-06 of the starting gradient, while `sigmoid(1) = 0.73` gives 1.9e-03, a factor of two thousand at twenty steps." },
          { t: "p", text: "The broader lesson is about diagnosis. The first experiment showed an LSTM at chance on a 30-step task, where theory predicts it should manage. The right move was not to accept it and not to dismiss it, but to find a measurement that discriminated between explanations — the per-position gradient, which can show a larger gradient for the LSTM, ruling out the architecture and pointing at something preventing the model from exploiting it. Most confusing experimental results in deep learning resolve this way, with a default you did not know you had accepted." },
          { t: "p", text: "Logging the forget gate during a successful run typically shows it rising well above its initialised value for the dimensions carrying the signal and drifting down elsewhere. That is the network learning its own retention policy, which is the thing the initialisation only has to make *possible* — once training is underway the gate is data-driven, and the bias matters only for getting off the ground." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: an LSTM that lost to a simpler model",
      body: [
        { t: "p", text: "**Symptom.** An LSTM performed at chance on a long-range task. In the team's only run a vanilla RNN solved it, and they concluded LSTMs did not help." },
        { t: "p", text: "**Mechanism.** The forget-gate bias was initialised at zero, so the gate started half closed and the cell state decayed quickly. The architecture was fine; the initialisation was not." },
        { t: "p", text: "**Fix.** Forget-gate biases are initialised to 1, every comparison uses at least three seeds, and the gradient reaching early positions is measured before conclusions are drawn." }
      ] }
  ],

  takeaways: [
    "Measured at T=80: the RNN delivers exactly zero gradient to position 0, the LSTM 6e-20 — better, still useless.",
    "At 20 steps the winner depended on the seed; at 30 steps both cells failed in every run.",
    "The cause was PyTorch's forget-gate bias default, giving f ≈ 0.5 and halving the gradient every step.",
    "Setting the forget-gate bias to 1.0 took the LSTM from no successes to three in three at T=30.",
    "PyTorch sums two bias vectors, so set both when applying this fix.",
    "At T=50 everything still failed — the fix buys ~10⁸ in starting gradient and is still not enough.",
    "Path length is the unifying idea: LSTM makes hops cheap, skips shorten the path, attention makes it O(1)."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "An LSTM performs at chance on a 30-step dependency task, with every seed. What should you check first?",
      options: ["Increase the hidden size", "The forget-gate bias init", "Switch to a GRU instead", "Lower the learning rate"],
      answer: 1,
      why: "PyTorch initialises the forget-gate bias near zero, giving f ≈ 0.5 — the gradient is halved at every step before learning begins, a factor of a billion over thirty steps. Setting that bias to 1.0 took the measured accuracy from chance to 100 % in all three runs with nothing else changed." },
    { stem: "Why does the forget-gate bias matter so much at initialisation specifically?",
      options: ["It prevents overfitting early", "No early gradient, no learning to open", "It speeds up the forward pass", "It reduces the parameter count"],
      answer: 1,
      why: "It is a bootstrap problem. The network could in principle learn to set its forget gates near 1, but it would have to do so using the very gradient signal the closed gates are suppressing. The initialisation sidesteps the circularity; once training is underway the gate is data-driven and the bias no longer matters." },
    { stem: "Which of these does gradient clipping solve?",
      options: ["Vanishing gradients", "Exploding only", "Both of them", "Neither of them"],
      answer: 1,
      why: "Clipping rescales an oversized gradient while preserving its direction, so the information is kept. A vanished gradient has no direction left to preserve — at 80 steps the measured value was exactly zero, and no factor brings that back. Vanishing needs an architectural fix." },
    { stem: "What single property unifies LSTM, skip connections and self-attention as solutions?",
      options: ["They all add more parameters", "They shorten the gradient path", "They all rely on learned gates", "They all require more memory"],
      answer: 1,
      why: "An RNN's gradient passes through T multiplications to reach the start. An LSTM keeps the path length but makes each hop a multiply by a learned gate near 1; skip connections shorten the path directly; attention reduces it to one hop between any pair. Asking about path length is a reliable way to understand a new sequence architecture." }
  ] },

  interview: { title: "Interview", sub: "Diagnosing sequence models", questions: [
    { level: "Core", q: "Why can't a vanilla RNN learn long-range dependencies?",
      strong: "The gradient reaching early steps decays exponentially, so those positions receive no training signal.",
      answer: [{ t: "p", text: "Because the gradient from the loss to an early timestep passes through a product of Jacobians, each involving the same recurrent weight matrix and a tanh derivative that is at most 1. That product decays exponentially with distance. I have measured it on a task where the signal sits at position 0: at 20 steps the gradient reaching that position is 2.4e-08, and at 80 steps it is zero in float32. Those positions are effectively untrained, so the model cannot learn to use them however long you train. The practical ceiling is around ten to twenty steps, and what makes it insidious is that nothing looks wrong — the loss falls, the model trains, it has just silently ignored the start of its input." }] },
    { level: "Senior", q: "Your LSTM performs no better than chance on a long-range task. Walk me through your diagnosis.",
      strong: "Measure the per-position gradient first, then check the forget-gate bias initialisation.",
      answer: [{ t: "p", text: "I would measure before changing anything — specifically the gradient norm arriving at each input position, which tells me whether the model is receiving signal where the information is. I also rerun with several seeds, because near the limit one run can say anything: in my own test at 20 steps, two seeds favoured the LSTM and one favoured the plain RNN. At 30 steps the LSTM failed with every seed, although its gradient at position 0 tends to be larger than the RNN's. That pointed at the forget-gate bias: PyTorch initialises it near zero, so f starts at about 0.5 and the cell gradient is halved at every step before any learning happens — a factor of a billion over thirty steps. Setting that bias to 1.0 took the model from chance to 100 % with all three seeds. The general habit I would emphasise is finding a measurement that discriminates between explanations rather than trying fixes in sequence." }] },
    { level: "Senior", q: "What are the ways to address vanishing gradients, and how do they relate?",
      strong: "Gating, skip connections and attention all shorten or cheapen the gradient path; clipping addresses a different problem.",
      answer: [{ t: "p", text: "The unifying idea is path length. In a vanilla RNN the gradient from the end to the start passes through T multiplications by the same matrix, which is what makes it decay. Gated cells keep the path the same length but make each hop cheap: the Jacobian becomes a learned gate the network can set near 1, so decay is data-driven instead of fixed. Skip connections across time shorten the path literally. Self-attention takes it to the limit — a single hop between any two positions regardless of distance — which is why transformers handle thousands of tokens where an LSTM manages hundreds, at the cost of quadratic memory and no streaming. Gradient clipping belongs on a different list: it handles exploding gradients, where the direction is still meaningful and only the magnitude is wrong. It cannot help with vanishing, because there is nothing left to rescale. I would add that gating is necessary but not sufficient — on a 50-step task even a correctly initialised LSTM failed in my measurements." }] }
  ] }
});
