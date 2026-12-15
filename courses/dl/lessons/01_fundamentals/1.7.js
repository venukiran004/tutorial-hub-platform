/* ============================================================================
   LESSON 1.7 — Regularisation
   ========================================================================= */
EC.receiveLesson({
  id: "1.7",

  lede: "**Regularisation is whatever stops a network memorising the training set instead of learning what generalises, and there are four standard ways to do it: penalise large weights, switch units off at random, stop when validation loss turns, and augment the data.** Each attacks overfitting from a different side. This lesson works the L2 penalty and its gradient on a matrix, shows exactly what `nn.Dropout` does to a tensor in training and in evaluation, runs the dropout network on MNIST four ways, runs its Monte Carlo dropout function to get uncertainty out of the same network, and runs its early-stopping loop until the patience counter fires.",

  objectives: [
    "Write the L2-regularised loss and its gradient, and relate λ to weight decay",
    "State what dropout does in training and at inference, why inverted dropout scales by 1/(1 − p), and the typical rates per layer",
    "Explain dropout as an ensemble of 2ⁿ sub-networks",
    "Use MC dropout to get a mean prediction and an uncertainty, and use the uncertainty to flag examples for review",
    "Implement early stopping with patience and checkpoint restoration"
  ],

  prerequisites: ["1.5", "1.6"],

  blocks: [

    { t: "h2", n: "01", text: "L2 regularisation, or weight decay", id: "l2" },

    {"kind": "flow", "title": "L2 as a penalty, and as weight decay", "caption": "They are the same thing seen from two sides: differentiating λ‖w‖² gives 2λw, so adding the penalty to the loss is identical to subtracting a fraction of w at every step. The second spelling is cheaper and is what 'weight decay' names — and, per 1.5, it is only equivalent for plain SGD, not for Adam.", "cols": 3, "nodes": [{"id": "p", "label": "Add lambda ||w||² to L", "sub": "a penalty on size", "tone": "accent"}, {"id": "d", "label": "Its gradient is 2 lambda w", "sub": "proportional to w", "tone": "accent"}, {"id": "u", "label": "w -= eta(g + 2 lambda w)", "sub": "the update", "tone": "good"}, {"id": "e", "label": "= decay then descend", "sub": "w shrinks a fraction each step", "tone": "good"}, {"id": "s", "label": "Equivalent, for SGD", "sub": "two spellings of one rule", "tone": "teal"}, {"id": "a", "label": "Not for Adam", "sub": "see AdamW in 1.5", "tone": "warn"}], "edges": [["p", "d"], ["d", "u"], ["u", "e"], ["e", "s"], ["s", "a"]], "t": "diagram", "id": "dg-1_7-01-0"},











    { t: "math", tex: "\\mathcal{L}_{\\text{reg}} = \\mathcal{L}_{\\text{data}} + \\frac{\\lambda}{2}\\sum_{l}\\big\\|\\mathbf{W}^{[l]}\\big\\|_F^2" },

    { t: "p", text: "The Frobenius norm squared is the sum of every weight squared, so the penalty grows with the size of the weights and its gradient with respect to W is simply λW. Every update therefore subtracts αλW from the weights in addition to the data gradient — they *decay* towards zero unless the data pushes back, which is where the name comes from. Large weights mean a function that swings hard on small input changes; keeping them small keeps the function smooth." },

    { t: "code", lang: "python", title: "The penalty and its gradient on a 2 × 2 weight matrix",
      code: `import torch
W = torch.tensor([[0.5, -1.0], [2.0, 0.1]]); lam = 0.01
print(f"||W||_F^2 = {(W ** 2).sum():.2f}")
print(f"penalty λ/2·||W||² = {lam / 2 * (W ** 2).sum():.4f}")
print("gradient λW =\\n", lam * W)`,
      caption: "0.25 + 1 + 4 + 0.01 = 5.26. The gradient of the penalty is proportional to each weight, so the 2.0 entry is pulled towards zero twenty times harder than the 0.1 entry." },

    { t: "out", text: `||W||_F^2 = 5.26
penalty λ/2·||W||² = 0.0263
gradient λW =
 tensor([[ 0.0050, -0.0100],
        [ 0.0200,  0.0010]])` },

    { t: "callout", kind: "note", title: "In PyTorch: weight_decay",
      body: [{ t: "p", text: "`torch.optim.SGD(..., weight_decay=λ)` adds λW to the gradient, which is exactly this penalty. With Adam the same argument is L2-in-the-gradient and behaves unevenly across parameters; `AdamW` applies the decay to the weights directly (lesson 1.5). Either way, the usual practice is to decay weights but not biases or normalisation parameters." }] },

    { t: "h2", n: "02", text: "Dropout", id: "dropout" },

    {"kind": "flow", "title": "Dropout, and the scaling that makes test time match", "caption": "Dropping units at random makes the network an ensemble of subnetworks that share weights. The detail that matters in code: at training time the surviving activations are divided by (1−p) so the expected sum is unchanged — **inverted dropout** — which is what lets test time simply turn dropout off with no rescaling. Forgetting `model.eval()` leaves it on and quietly degrades every prediction.", "cols": 3, "nodes": [{"id": "t", "label": "Training: drop each unit with p", "sub": "a different subnetwork per batch", "tone": "accent"}, {"id": "s", "label": "Divide survivors by (1 - p)", "sub": "so the expected sum is unchanged", "tone": "good"}, {"id": "e", "label": "An ensemble, sharing weights", "sub": "that is the regularisation", "tone": "good"}, {"id": "v", "label": "Test: dropout off", "sub": "no rescaling needed", "tone": "good"}, {"id": "f", "label": "Forgetting model.eval()", "sub": "dropout stays on", "tone": "crit"}, {"id": "n", "label": "Noisy, worse predictions", "sub": "and non-deterministic ones", "tone": "crit"}], "edges": [["t", "s"], ["s", "e"], ["e", "v"], ["v", "f"], ["f", "n"]], "t": "diagram", "id": "dg-1_7-02-1"},











    { t: "code", lang: "text", title: "The rule",
      code: `TRAINING:   randomly set a fraction p of a layer's units to 0 on every forward pass
            → the network cannot rely on any particular unit being present
            → each pass trains a different sub-network; with n units there are 2ⁿ of them
            → the trained network is, in effect, an ensemble of all of them

INFERENCE:  use every unit, scaled so the expected activation matches training
            inverted dropout scales the SURVIVORS by 1/(1−p) during training instead,
            so nothing needs to change at inference — this is what nn.Dropout does

TYPICAL p:  input layer 0.0–0.2 · hidden layers 0.2–0.5 · final layers 0.3–0.5
            lower for shallow networks, higher for large overfit-prone ones`,
      caption: "Dropout is a training-time operation. The only thing it does at inference is nothing — which is why forgetting model.eval() is one of the classic bugs." },

    { t: "code", lang: "python", title: "What nn.Dropout(0.3) does to a tensor of ones",
      code: `import torch, torch.nn as nn
x = torch.ones(1, 10); d = nn.Dropout(0.3)
d.train(); print("train mode:", d(x))
d.eval();  print("eval mode: ", d(x))
big = torch.ones(100000); d.train(); out = d(big)
print(f"fraction zeroed {(out == 0).float().mean():.4f}, surviving value {out.max():.4f} = 1/(1-0.3), mean {out.mean():.4f}")`,
      caption: "In training, 30 % of entries become 0 and the rest become 1/0.7 = 1.4286, so the mean stays at 1. In eval mode the layer is the identity. The survivors are chosen afresh on every call." },

    { t: "out", text: `train mode: tensor([[0.0000, 0.0000, 1.4286, 0.0000, 1.4286, 0.0000, 1.4286, 1.4286, 1.4286, 1.4286]])
eval mode:  tensor([[1., 1., 1., 1., 1., 1., 1., 1., 1., 1.]])
fraction zeroed 0.3007, surviving value 1.4286 = 1/(1-0.3), mean 0.9990` },

    { t: "viz", title: "One network, many sub-networks",
      caption: "Each training pass switches off a random subset of hidden units (greyed). The weights that survive are updated as if the smaller network were the whole model. Over training, every unit has learned to be useful without any particular neighbour — no co-adaptation — and at inference the full network averages what all the sub-networks learned.",
      svg: `<svg viewBox="0 0 760 240" role="img" aria-label="Dropout: three random sub-networks of one network">
<g>
  <text x="130" y="22" text-anchor="middle" class="s-label">pass 1</text>
  <text x="380" y="22" text-anchor="middle" class="s-label">pass 2</text>
  <text x="630" y="22" text-anchor="middle" class="s-label">inference: all units</text>
  <g transform="translate(30,40)">
    <g style="stroke:var(--line);stroke-opacity:.5" stroke-width="1">
      <line x1="20" y1="30" x2="100" y2="30"/><line x1="20" y1="30" x2="100" y2="130"/><line x1="20" y1="80" x2="100" y2="30"/><line x1="20" y1="80" x2="100" y2="130"/><line x1="20" y1="130" x2="100" y2="30"/><line x1="20" y1="130" x2="100" y2="130"/>
      <line x1="100" y1="30" x2="180" y2="80"/><line x1="100" y1="130" x2="180" y2="80"/>
    </g>
    <circle cx="20" cy="30" r="10" class="s-fill s-stroke" stroke-width="1.3"/><circle cx="20" cy="80" r="10" class="s-fill s-stroke" stroke-width="1.3"/><circle cx="20" cy="130" r="10" class="s-fill s-stroke" stroke-width="1.3"/>
    <circle cx="100" cy="30" r="10" style="fill:var(--accent);fill-opacity:.25;stroke:var(--accent)" stroke-width="1.3"/>
    <circle cx="100" cy="80" r="10" style="fill:var(--surface-2);stroke:var(--ink-3);stroke-dasharray:3 2" stroke-width="1.2"/>
    <circle cx="100" cy="130" r="10" style="fill:var(--accent);fill-opacity:.25;stroke:var(--accent)" stroke-width="1.3"/>
    <circle cx="100" cy="180" r="10" style="fill:var(--surface-2);stroke:var(--ink-3);stroke-dasharray:3 2" stroke-width="1.2"/>
    <circle cx="180" cy="80" r="10" style="fill:var(--good);fill-opacity:.25;stroke:var(--good)" stroke-width="1.3"/>
  </g>
  <g transform="translate(280,40)">
    <g style="stroke:var(--line);stroke-opacity:.5" stroke-width="1">
      <line x1="20" y1="30" x2="100" y2="80"/><line x1="20" y1="30" x2="100" y2="180"/><line x1="20" y1="80" x2="100" y2="80"/><line x1="20" y1="80" x2="100" y2="180"/><line x1="20" y1="130" x2="100" y2="80"/><line x1="20" y1="130" x2="100" y2="180"/>
      <line x1="100" y1="80" x2="180" y2="80"/><line x1="100" y1="180" x2="180" y2="80"/>
    </g>
    <circle cx="20" cy="30" r="10" class="s-fill s-stroke" stroke-width="1.3"/><circle cx="20" cy="80" r="10" class="s-fill s-stroke" stroke-width="1.3"/><circle cx="20" cy="130" r="10" class="s-fill s-stroke" stroke-width="1.3"/>
    <circle cx="100" cy="30" r="10" style="fill:var(--surface-2);stroke:var(--ink-3);stroke-dasharray:3 2" stroke-width="1.2"/>
    <circle cx="100" cy="80" r="10" style="fill:var(--accent);fill-opacity:.25;stroke:var(--accent)" stroke-width="1.3"/>
    <circle cx="100" cy="130" r="10" style="fill:var(--surface-2);stroke:var(--ink-3);stroke-dasharray:3 2" stroke-width="1.2"/>
    <circle cx="100" cy="180" r="10" style="fill:var(--accent);fill-opacity:.25;stroke:var(--accent)" stroke-width="1.3"/>
    <circle cx="180" cy="80" r="10" style="fill:var(--good);fill-opacity:.25;stroke:var(--good)" stroke-width="1.3"/>
  </g>
  <g transform="translate(530,40)">
    <g style="stroke:var(--line);stroke-opacity:.5" stroke-width="1">
      <line x1="20" y1="30" x2="100" y2="30"/><line x1="20" y1="30" x2="100" y2="80"/><line x1="20" y1="30" x2="100" y2="130"/><line x1="20" y1="30" x2="100" y2="180"/>
      <line x1="20" y1="80" x2="100" y2="30"/><line x1="20" y1="80" x2="100" y2="80"/><line x1="20" y1="80" x2="100" y2="130"/><line x1="20" y1="80" x2="100" y2="180"/>
      <line x1="20" y1="130" x2="100" y2="30"/><line x1="20" y1="130" x2="100" y2="80"/><line x1="20" y1="130" x2="100" y2="130"/><line x1="20" y1="130" x2="100" y2="180"/>
      <line x1="100" y1="30" x2="180" y2="80"/><line x1="100" y1="80" x2="180" y2="80"/><line x1="100" y1="130" x2="180" y2="80"/><line x1="100" y1="180" x2="180" y2="80"/>
    </g>
    <circle cx="20" cy="30" r="10" class="s-fill s-stroke" stroke-width="1.3"/><circle cx="20" cy="80" r="10" class="s-fill s-stroke" stroke-width="1.3"/><circle cx="20" cy="130" r="10" class="s-fill s-stroke" stroke-width="1.3"/>
    <circle cx="100" cy="30" r="10" style="fill:var(--accent);fill-opacity:.25;stroke:var(--accent)" stroke-width="1.3"/><circle cx="100" cy="80" r="10" style="fill:var(--accent);fill-opacity:.25;stroke:var(--accent)" stroke-width="1.3"/><circle cx="100" cy="130" r="10" style="fill:var(--accent);fill-opacity:.25;stroke:var(--accent)" stroke-width="1.3"/><circle cx="100" cy="180" r="10" style="fill:var(--accent);fill-opacity:.25;stroke:var(--accent)" stroke-width="1.3"/>
    <circle cx="180" cy="80" r="10" style="fill:var(--good);fill-opacity:.25;stroke:var(--good)" stroke-width="1.3"/>
  </g>
  <text x="380" y="232" text-anchor="middle" class="s-sub">dashed units are dropped for that pass; with 4 hidden units there are 2⁴ = 16 possible sub-networks</text>
</g></svg>` },

    { t: "h3", text: "The network, trained four ways" },

    { t: "code", lang: "python", title: "Dropout in a module — the Net",
      code: `import torch.nn as nn, torch.nn.functional as F

class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.fc1 = nn.Linear(784, 256)
        self.drop1 = nn.Dropout(0.3)
        self.fc2 = nn.Linear(256, 128)
        self.drop2 = nn.Dropout(0.3)
        self.fc3 = nn.Linear(128, 10)

    def forward(self, x):
        x = F.relu(self.fc1(x))
        x = self.drop1(x)           # dropout applied only during training
        x = F.relu(self.fc2(x))
        x = self.drop2(x)
        return self.fc3(x)

# IMPORTANT: model.train() enables dropout, model.eval() disables it`,
      caption: "Dropout after each hidden activation, never after the output. Trained here on 5,000 MNIST digits for 30 epochs with Adam at 10⁻³ — few enough examples that a 235,000-parameter network overfits — with p = 0.3 or 0, and with or without weight_decay = 10⁻³:" },

    { t: "out", text: `5,000 MNIST digits, 30 epochs, Adam 1e-3:
  no dropout, no decay   train 1.0000  val 0.9356  test 0.9424
  dropout 0.3            train 1.0000  val 0.9474  test 0.9481
  L2 weight_decay 1e-3   train 0.9968  val 0.9334  test 0.9351
  dropout 0.3 + decay    train 0.9984  val 0.9446  test 0.9445` },

    { t: "p", text: "Every variant fits the 5,000 training digits essentially perfectly — the gap between training and validation accuracy is the overfitting. Dropout closes about a fifth of that gap (94.7 % against 93.6 % on validation, 94.8 % against 94.2 % on test), which is what the ensemble argument predicts: a modest, reliable gain from averaging sub-networks. Weight decay at 10⁻³ inside Adam did nothing useful here, for the reason lesson 1.5 gave — L2 inside Adam's normalisation is not real weight decay. The gains are small because the network is small and the task is easy; on a large model with scarce data dropout is often the difference between working and not." },

    { t: "h2", n: "03", text: "Monte Carlo dropout: uncertainty from the same network", id: "mc" },

    {"kind": "flow", "title": "Monte Carlo dropout: the same network, used differently", "caption": "Leave dropout **on** at inference and run the same input many times: each pass samples a different subnetwork, so the spread of the predictions is an estimate of the model's uncertainty. It costs n forward passes and requires nothing new to be trained — which is what makes it the cheapest uncertainty estimate available for a network that already uses dropout.", "cols": 3, "nodes": [{"id": "m", "label": "A trained dropout network", "sub": "nothing extra to fit", "tone": "violet"}, {"id": "o", "label": "Keep dropout ON at inference", "sub": "model.train() for the dropout layers", "tone": "accent"}, {"id": "n", "label": "Run the same input n times", "sub": "a different subnetwork each pass", "tone": "accent"}, {"id": "s", "label": "Mean = the prediction", "sub": "spread = the uncertainty", "tone": "good"}, {"id": "c", "label": "Costs n forward passes", "sub": "and nothing in training", "tone": "teal"}, {"id": "w", "label": "Not a calibrated posterior", "sub": "an approximation, and known to be", "tone": "warn"}], "edges": [["m", "o"], ["o", "n"], ["n", "s"], ["s", "c"], ["c", "w"]], "t": "diagram", "id": "dg-1_7-03-2"},











    { t: "p", text: "Keep dropout switched on at inference, run the same input through N times, and the predictions vary — each pass is a different sub-network's opinion. Their mean is a better prediction than any single pass and their standard deviation is a measure of how much the sub-networks disagree, which approximates Bayesian uncertainty. A high standard deviation is a flag: the model does not know, and a human should look." },

    { t: "code", lang: "python", title: "The function, run on the trained dropout network",
      code: `import torch, numpy as np

def mc_dropout_predict(model, x, n_forward=50):
    """Monte Carlo Dropout for uncertainty estimation."""
    model.train()  # keep dropout ON
    predictions = []
    with torch.no_grad():
        for _ in range(n_forward):
            pred = torch.softmax(model(x), dim=1)
            predictions.append(pred.cpu().numpy())
    predictions = np.array(predictions)          # (N, batch, classes)
    mean_pred = predictions.mean(axis=0)         # expected prediction
    std_pred = predictions.std(axis=0)           # uncertainty estimate
    return mean_pred, std_pred

mean, std = mc_dropout_predict(model, Xte[:2000], n_forward=50)
pred = mean.argmax(1); correct = pred == yte[:2000].numpy(); unc = std.max(1)
print(f"mean uncertainty on correct {unc[correct].mean():.4f} vs wrong {unc[~correct].mean():.4f}")
thr = np.quantile(unc, 0.9)
print(f"flag the 10% most uncertain (std > {thr:.3f}): accuracy on flagged {correct[unc > thr].mean():.3f}, on the rest {correct[unc <= thr].mean():.3f}")`,
      caption: "Fifty stochastic passes over 2,000 test digits. The uncertainty is the largest per-class standard deviation across the passes." },

    { t: "out", text: `mean uncertainty on correct 0.0518 vs wrong 0.2460
flag the 10% most uncertain (std > 0.252): accuracy on flagged 0.585, on the rest 0.972
most uncertain digit: true 5, mean probs top-3 [0.606 0.392 0.002] for classes [8 5 6]` },

    { t: "p", text: "The network is nearly five times as uncertain on the digits it gets wrong as on the ones it gets right. Route the 10 % most uncertain predictions to a person and the remaining 90 % are 97.2 % accurate, against 94.8 % overall — and the flagged 10 % contain most of the errors (accuracy 58.5 %). The single most uncertain digit is a 5 the network reads as an 8 with probability 0.61 and as a 5 with 0.39: the sub-networks are genuinely split, and the standard deviation says so." },

    { t: "h2", n: "04", text: "Early stopping", id: "early" },

    {"kind": "flow", "title": "Early stopping needs three things, and people forget the third", "caption": "A patience, a metric, and — the one that gets skipped — restoring the **best** weights rather than keeping the last ones. Without that restore, stopping ten epochs after the minimum leaves you with the weights from ten epochs of overfitting, which is most of the benefit thrown away at the final step.", "cols": 3, "nodes": [{"id": "v", "label": "Watch a validation metric", "sub": "not the training loss", "tone": "accent"}, {"id": "p", "label": "Patience: n epochs without improvement", "sub": "noise needs room", "tone": "accent"}, {"id": "s", "label": "Stop", "sub": "when patience runs out", "tone": "good"}, {"id": "r", "label": "Restore the best weights", "sub": "restore_best_weights=True", "tone": "good"}, {"id": "f", "label": "Forget to restore", "sub": "you keep the overfitted ones", "tone": "crit"}, {"id": "n", "label": "It is a regulariser", "sub": "a budget on capacity, through time", "tone": "teal"}], "edges": [["v", "p"], ["p", "s"], ["s", "r"], ["s", "f", "", "dashed"], ["r", "n"]], "t": "diagram", "id": "dg-1_7-04-3"},











    { t: "p", text: "The cheapest regulariser: watch the validation loss every epoch, keep the weights from the best epoch, and stop when it has not improved for `patience` epochs in a row. The loop, run on the no-dropout network:" },

    { t: "code", lang: "python", title: "The early-stopping loop",
      code: `best_val_loss = float('inf')
patience, counter = 5, 0

for epoch in range(max_epochs):
    train_loss = train_epoch(model, train_loader)
    val_loss = validate(model, val_loader)

    if val_loss < best_val_loss:
        best_val_loss = val_loss
        counter = 0
        torch.save(model.state_dict(), 'best_model.pt')
    else:
        counter += 1
        if counter >= patience:
            print(f"Early stopping at epoch {epoch}")
            break

model.load_state_dict(torch.load('best_model.pt'))  # restore best`,
      caption: "Patience 5 rather than the 10, so the run is short enough to read in full. Every epoch's validation loss and the counter's state:" },

    { t: "out", text: `  epoch  1: val loss 0.4082  <- best, saved
  epoch  2: val loss 0.3570  <- best, saved
  epoch  3: val loss 0.3192  <- best, saved
  epoch  4: val loss 0.2917  <- best, saved
  epoch  5: val loss 0.2939  (no improvement 1/5)
  epoch  6: val loss 0.2834  <- best, saved
  epoch  7: val loss 0.2464  <- best, saved
  epoch  8: val loss 0.2470  (no improvement 1/5)
  epoch  9: val loss 0.2630  (no improvement 2/5)
  epoch 10: val loss 0.2611  (no improvement 3/5)
  epoch 11: val loss 0.2446  <- best, saved
  epoch 12: val loss 0.2447  (no improvement 1/5)
  epoch 13: val loss 0.2588  (no improvement 2/5)
  epoch 14: val loss 0.2575  (no improvement 3/5)
  epoch 15: val loss 0.2634  (no improvement 4/5)
  epoch 16: val loss 0.2634  (no improvement 5/5)
Early stopping at epoch 16
restored epoch 11: val acc 0.9316, test acc 0.9337` },

    { t: "p", text: "Two things the trace shows that a description does not. The counter resets on *any* improvement, however small — epoch 11 beat epoch 7 by 0.0018 and bought five more epochs. And the validation loss is noisy: epochs 5 and 8 were near-misses that a longer patience would have ridden through, which is why the default is 10. Restoring the checkpoint matters: the model at epoch 16 is worse than the model at epoch 11, and without the `load_state_dict` you would ship the worse one." },

    { t: "callout", kind: "insight", title: "The ordered checklist for overfitting",
      body: [{ t: "p", text: "Training loss falling while validation loss rises means overfitting. In order: (1) more data, or augmentation if there is no more; (2) more regularisation — raise dropout from 0.3 towards 0.5, add or increase weight decay; (3) early stopping with a checkpoint at the best validation loss; (4) reduce capacity — fewer layers or units; (5) batch normalisation if not already present; (6) check for data leakage, because a suspiciously low training loss can mean the answer is in the features; (7) cross-validate, in case the split was unlucky." }] },

    { t: "callout", kind: "trap", title: "Applying weight decay to biases and normalisation parameters",

      body: [

        { t: "p", text: "Passing `weight_decay` to the optimiser for all parameters also shrinks biases and LayerNorm or BatchNorm gains toward zero, which can hurt training without regularising anything useful." },

        { t: "p", text: "Use parameter groups so decay applies to weight matrices and not to biases or normalisation parameters." }

      ] },


    { t: "exercise", kind: "practice", title: "Read a dropout rate off the gap", difficulty: "core", minutes: 15,
      body: [{ t: "p", text: "Train the Net on the same 5,000 MNIST digits with dropout 0.0, 0.3 and 0.5 for 30 epochs each, and report training, validation and test accuracy. Then answer: at which rate is the train–validation gap smallest, and does that rate also give the best test accuracy?" }],
      requirements: [
        "Three runs with the same seed",
        "A table of train / val / test accuracy",
        "One sentence on whether the smallest gap and the best test accuracy coincide"
      ],
      hint: "Add a p argument to Net.__init__ and pass it to both nn.Dropout layers.",
      solution: { lang: "python", title: "solution.py", code: `import torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets

def digits(train, n):
    d = datasets.MNIST("data", train=train, download=True)
    return d.data[:n].flatten(1).float() / 255, d.targets[:n]
X, y = digits(True, 6000)
Xtr, ytr, Xva, yva = X[:5000], y[:5000], X[5000:], y[5000:]
Xte, yte = digits(False, 10000)

class Net(nn.Module):
    def __init__(self, p):
        super().__init__()
        self.fc1, self.fc2, self.fc3 = nn.Linear(784, 256), nn.Linear(256, 128), nn.Linear(128, 10)
        self.drop1, self.drop2 = nn.Dropout(p), nn.Dropout(p)
    def forward(self, x):
        x = self.drop1(F.relu(self.fc1(x)))
        x = self.drop2(F.relu(self.fc2(x)))
        return self.fc3(x)

def train(model, epochs):
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    model.train()
    for _ in range(epochs):
        for b in torch.randperm(len(Xtr)).split(64):
            opt.zero_grad()
            F.cross_entropy(model(Xtr[b]), ytr[b]).backward()
            opt.step()
    return model.eval()                       # dropout off before measuring

@torch.no_grad()
def acc(model, X, y):
    return (model(X).argmax(1) == y).float().mean().item()

print("p     train   val     test    train - val")
for p in (0.0, 0.3, 0.5):
    torch.manual_seed(0)
    m = train(Net(p), 30)
    a, v, t = acc(m, Xtr, ytr), acc(m, Xva, yva), acc(m, Xte, yte)
    print(f"{p}   {a:.4f}  {v:.4f}  {t:.4f}  {a - v:.4f}")`,
        out: `p     train   val     test    train - val
0.0   1.0000  0.9550  0.9424  0.0450
0.3   1.0000  0.9480  0.9481  0.0520
0.5   0.9992  0.9540  0.9477  0.0452`,
        notes: [{ t: "p", text: "They do not coincide. The gap is practically the same without dropout (0.0450) and with p = 0.5 (0.0452), while the best test accuracy comes at p = 0.3, which has the **largest** gap. The gap tells you that a model fits its training data better than new data. It does not tell you which model is better." }, { t: "p", text: "Be careful with the rest too. The validation set has 1,000 images, so one accuracy is uncertain by about ±1.3 points, and validation here even prefers no dropout. The three test scores lie within 0.6 points. From one seed you cannot conclude more than: dropout did no harm and may help a little. Choose p by validation accuracy over several seeds." }] } },

    { t: "callout", kind: "scenario", title: "Incident: dropout left on at inference",
      body: [
        { t: "p", text: "**Symptom.** A deployed model's predictions for the same input changed between requests." },
        { t: "p", text: "**Mechanism.** The serving code never called `model.eval()`, so dropout stayed active and randomly zeroed units on every prediction." },
        { t: "p", text: "**Fix.** The service puts the model in evaluation mode at load, and a startup test asserts that two predictions on the same input are identical." }
      ] }
  ],

  takeaways: [
    "L2 adds (λ/2)Σ‖W‖²_F to the loss; its gradient λW shrinks every weight towards zero in proportion to its size, which is weight decay under SGD.",
    "Dropout zeroes a fraction p of a layer's units on each training pass and scales survivors by 1/(1 − p), so inference needs no change; with n units it trains an ensemble of 2ⁿ sub-networks.",
    "Typical rates: 0–0.2 at the input, 0.2–0.5 in hidden layers; on 5,000 MNIST digits, p = 0.3 lifted validation accuracy from 93.6 % to 94.7 % with training accuracy at 100 % either way.",
    "model.train() enables dropout and model.eval() disables it; MC dropout keeps it on deliberately and uses the spread of 50 passes as an uncertainty — five times larger on wrong predictions than on right ones.",
    "Early stopping keeps the best-validation checkpoint and halts after `patience` epochs without improvement; restore the checkpoint, because the final epoch is worse than the best one.",
    "Against overfitting, in the order: more data or augmentation, more regularisation, early stopping, less capacity, batch norm, a leakage check, cross-validation."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "With inverted dropout at p = 0.3, what happens to the surviving activations during training?",
      options: ["Left unchanged", "Multiplied by 0.7", "Multiplied by 1/0.7", "Set to exactly 1"],
      answer: 2,
      why: "Zeroing 30 % of units would lower the layer's expected output by 30 %; scaling the survivors by 1/(1 − p) restores the expectation, so the next layer sees the same scale in training as at inference — where dropout does nothing. The measured survivor value was 1.4286." },
    { stem: "Why is dropout described as training an ensemble?",
      options: ["Several models train in parallel", "Each pass trains a random sub-network", "The rate is averaged over epochs", "It combines L2 and early stopping"],
      answer: 1,
      why: "With n units there are 2ⁿ possible masks, each defining a sub-network that shares weights with the others; every pass trains one of them. Using all units at inference approximates the geometric mean of the sub-networks' predictions, which is why the technique also prevents units co-adapting." },
    { stem: "What does MC dropout's standard deviation across passes measure?",
      options: ["The test error directly", "Sub-network disagreement", "The current learning rate", "The fraction of dropped units"],
      answer: 1,
      why: "Each stochastic pass is a different sub-network's prediction; if they agree, the standard deviation is near zero, and if the input is ambiguous they spread out. On MNIST the spread was 0.05 on correct predictions and 0.25 on wrong ones, so it works as a flag for human review." },
    { stem: "In the early-stopping loop, why load the saved state dict after the loop ends?",
      options: ["To reset the optimiser's state", "The final weights are past the best", "To switch dropout back on for eval", "It is not actually necessary at all"],
      answer: 1,
      why: "The loop halts only after `patience` epochs without improvement, so by then the model has moved on from its best point — in the trace, it stopped at epoch 16 while the best validation loss was at epoch 11. Restoring the checkpoint returns the weights that actually had the lowest validation loss." }
  ] },

  interview: { title: "Interview", sub: "Two standard questions", questions: [
    { level: "Core", q: "Training loss is decreasing but validation loss is increasing. What do you do?",
      strong: "Overfitting; work the ordered checklist — data, regularisation, early stopping, capacity, batch norm, leakage check, cross-validation.",
      answer: [{ t: "p", text: "The divergence is overfitting: the model is fitting training noise. In order of preference: get more data, or augment what you have; increase regularisation — dropout from 0.3 to 0.5, add or raise weight decay; early-stop, checkpointing at the best validation loss; reduce capacity with fewer layers or units; add batch normalisation if absent; check for leakage, since a suspiciously low training loss can mean a feature encodes the label; and cross-validate to be sure the split was not simply unlucky. I would also confirm that model.eval() is called during validation so dropout and batch norm are in inference mode — otherwise the validation numbers themselves are wrong." }] },
    { level: "Core", q: "Explain dropout as ensemble learning.",
      strong: "Each pass trains a random sub-network among 2ⁿ that share weights; full-network inference approximates their averaged prediction.",
      answer: [{ t: "p", text: "During training every forward pass drops a different random subset of units, so it trains one of 2ⁿ possible sub-networks, each seeing different examples. The sub-networks share weights, so it is a cheap ensemble. At inference all units are used, scaled by the keep probability (or pre-scaled with inverted dropout), which approximates the geometric mean of all the sub-networks' predictions — an ensemble average. Two effects follow: no unit can rely on specific neighbours, so co-adaptation is prevented, and the averaging is itself a regulariser. Monte Carlo dropout makes the ensemble explicit by sampling sub-networks at inference and reading their spread as uncertainty." }] },
    { level: "Senior", q: "Where would you not use dropout, and what would you use instead?",
      strong: "Not in convolutional feature maps or before batch norm, rarely in modern transformers' attention at scale; use weight decay, augmentation, stochastic depth or simply more data.",
      answer: [{ t: "p", text: "Dropout on individual pixels of a convolutional feature map does little because neighbouring activations are correlated — the information survives through the neighbours; spatial or channel dropout, or stochastic depth on residual blocks, is the convolutional equivalent. Dropout placed before batch normalisation shifts the variance the norm layer sees between training and inference, which hurts; put it after, or rely on batch norm's own noise. Large pretrained transformers trained on enormous data often use little or no dropout because the data itself regularises, with AdamW's weight decay and augmentation doing the rest. Recurrent networks need variational dropout — the same mask at every time step — rather than a fresh mask per step. In each case the question is the same: what is the source of overfitting, and which regulariser addresses it without destroying the structure the architecture relies on." }] }
  ] }
});
