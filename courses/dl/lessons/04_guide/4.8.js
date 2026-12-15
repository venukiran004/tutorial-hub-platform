/* ============================================================================
   LESSON 4.8 — Project: House Prices with a Dense Network
   ========================================================================= */
EC.receiveLesson({
  id: "4.8",

  lede: "**The first of four projects, and the one with the most uncomfortable result.** The standard version of this project builds a dense network for California house prices, and it works — R² of 0.60 against a linear model's 0.58. But adding a baseline that version omits changes the conclusion entirely: **gradient-boosted trees reach R² 0.837 and cut the error by more than a third**, in seconds, with no tuning. This lesson runs all of it, because knowing when not to use a neural network is part of knowing how to use one.",

  objectives: [
    "Build and train a regression ANN on real tabular data",
    "Fit a scaler correctly and recognise the leakage from doing it wrong",
    "Measure how much feature scaling actually matters",
    "Compare against baselines, including one that wins",
    "Read RMSE and R² in the units of the problem"
  ],

  prerequisites: ["4.7", "1.14"],

  blocks: [

    { t: "h2", n: "01", text: "The data", id: "data" },

    {"kind": "flow", "title": "The sentiment data, and the one decision that shapes everything after", "caption": "Vocabulary and sequence length are chosen before any model exists, and both are irreversible in effect: a 10,000-word vocabulary maps everything rarer to `<unk>`, and truncating at 200 tokens discards the end of every longer review — which matters because sentiment is often concluded at the end. Both choices should be made from the data's own length distribution rather than from habit.", "cols": 3, "nodes": [{"id": "r", "label": "Raw reviews", "sub": "variable length", "tone": "violet"}, {"id": "t", "label": "Tokenise, build a vocabulary", "sub": "10,000 words, say", "tone": "accent"}, {"id": "u", "label": "Everything rarer becomes <unk>", "sub": "irreversibly", "tone": "warn"}, {"id": "l", "label": "Truncate or pad to a fixed length", "sub": "200 tokens, say", "tone": "accent"}, {"id": "d", "label": "The end of long reviews is lost", "sub": "where the verdict often is", "tone": "crit"}, {"id": "p", "label": "Choose both from the length histogram", "sub": "not from habit", "tone": "good"}], "edges": [["r", "t"], ["t", "u"], ["t", "l"], ["l", "d"], ["d", "p"]], "t": "diagram", "id": "dg-4_8-01-0"},





    /* program:1 */ { t: "code", lang: "python", title: "The data (executed)", code: `import numpy as np, torch, torch.nn as nn
from sklearn.datasets import fetch_california_housing
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
data = fetch_california_housing(data_home="sk")
X, y = data.data, data.target
print(f"{len(X):,} census blocks, {X.shape[1]} features: {', '.join(data.feature_names)}")
print(f"target in $100,000s, range [{y.min():.2f}, {y.max():.2f}], at the cap: {(y >= 5).sum():,} blocks ({(y >= 5).mean():.1%})")
raw_train, raw_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
scaler = StandardScaler().fit(raw_train)
X_train, X_test = scaler.transform(raw_train), scaler.transform(raw_test)`,
      out: `20,640 census blocks, 8 features: MedInc, HouseAge, AveRooms, AveBedrms, Population, AveOccup, Latitude, Longitude
target in $100,000s, range [0.15, 5.00], at the cap: 992 blocks (4.8%)` } /* end program:1 */,

    { t: "p", text: "Real data — 20,640 California census blocks. The target is capped at 5.0, which is worth noticing before modelling: every block worth more than $500,000 is recorded as exactly 5.0, so the model cannot distinguish them and the error at the top of the range is a property of the data rather than the model." },

    { t: "h2", n: "02", text: "Scaling, and the leak next to it", id: "scaling" },

    {"kind": "flow", "title": "Scaling, and the leak next to it", "caption": "The leak here is a specific and common one: fitting the tokeniser's **vocabulary** on the whole dataset before splitting. The vocabulary is a fitted object like a scaler — it encodes which words exist, which is information from the test set — and the effect is small but real, and entirely avoidable by building it from the training split alone.", "cols": 3, "nodes": [{"id": "a", "label": "Build the vocabulary on everything", "sub": "the tempting order", "tone": "crit"}, {"id": "l", "label": "It encodes which words exist", "sub": "including the test set's", "tone": "crit"}, {"id": "s", "label": "Split first", "sub": "then build from train only", "tone": "good"}, {"id": "u", "label": "Test-only words become <unk>", "sub": "which is the honest situation", "tone": "good"}, {"id": "n", "label": "Same rule as any scaler", "sub": "a fitted object belongs in the fold", "tone": "good"}, {"id": "e", "label": "The effect is small but real", "sub": "and free to avoid", "tone": "teal"}], "edges": [["a", "l"], ["l", "s"], ["s", "u"], ["u", "n"], ["n", "e"]], "t": "diagram", "id": "dg-4_8-02-1"},





    { t: "code", lang: "python", title: "Fit on train, transform both",
      code: `X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2,
                                                    random_state=42)
scaler = StandardScaler()
X_train = scaler.fit_transform(X_train)     # fit_transform on TRAIN
X_test  = scaler.transform(X_test)          # transform only on TEST`,
      caption: "`fit_transform` on train, `transform` on test. Calling `fit_transform` on both is the single most common leakage bug in tabular pipelines." },

    /* program:after:Fit on train, transform both */ { t: "code", lang: "python", title: "Train statistics applied to both sides (executed)", code: `print(f"train after scaling: mean {X_train.mean():+.4f}, sd {X_train.std():.4f}")
print(f"test  after scaling: mean {X_test.mean():+.4f}, sd {X_test.std():.4f}")
own = StandardScaler().fit_transform(raw_test)
print(f"test scaled by ITSELF, the leak: mean {own.mean():+.4f}, sd {own.std():.4f}")`,
      out: `train after scaling: mean -0.0000, sd 1.0000
test  after scaling: mean -0.0047, sd 1.0177
test scaled by ITSELF, the leak: mean -0.0000, sd 1.0000` } /* end program:after:Fit on train, transform both */,

    { t: "callout", kind: "trap", title: "The tell is that the test set looks too clean",
      body: [{ t: "p", text: "Correctly scaled test data has mean −0.0047 and standard deviation 1.0177 — close to standardised but not exactly, because it was transformed using statistics computed from *other* data. If your test set comes out at exactly mean 0 and standard deviation 1, the scaler saw it. The information leaked here is small and the metric inflation is mild, which is exactly why it survives: nothing fails, and the result is only slightly too good. The same pattern applies to imputation, target encoding and feature selection — any step that learns from data must be fitted inside the training fold." }] },

    { t: "h2", n: "03", text: "The model", id: "model" },

    {"kind": "layers", "title": "The sentiment model, layer by layer", "caption": "Four layers and one shape question. The embedding holds most of the parameters — 10,000 × 128 is 1.28 million against the LSTM's 200 thousand — so this model is mostly a lookup table, and its regularisation should be aimed there first.", "items": [{"label": "Linear -> 1, sigmoid", "sub": "the verdict", "tone": "teal", "side": "129 params"}, {"label": "Dropout", "sub": "on the pooled representation", "tone": "good", "side": ""}, {"label": "LSTM, hidden 128", "sub": "take the true final state (3.6)", "tone": "accent", "side": "~132k"}, {"label": "Embedding 10,000 x 128", "sub": "most of the model", "tone": "violet", "side": "1.28M"}, {"label": "Token ids, padded to 200", "sub": "with a padding mask", "tone": "good", "side": ""}], "t": "diagram", "id": "dg-4_8-03-2"},





    { t: "code", lang: "python", title: "The architecture",
      code: `class HousePriceANN(nn.Module):
    def __init__(self, input_features=8):
        super().__init__()
        self.network = nn.Sequential(
            nn.Linear(input_features, 128), nn.BatchNorm1d(128), nn.ReLU(), nn.Dropout(0.3),
            nn.Linear(128, 64),             nn.BatchNorm1d(64),  nn.ReLU(), nn.Dropout(0.2),
            nn.Linear(64, 32),                                   nn.ReLU(),
            nn.Linear(32, 1))

    def forward(self, x):
        return self.network(x)`,
      caption: "Note the output layer has no activation — a regression head must be able to produce any real value, and a ReLU here would clamp every prediction at zero or above." },

    { t: "out", text: `  model parameters: 11,905
  hand check: 8*128+128 + 128*64+64 + 64*32+32 + 32*1+1 = 11,521 weights+biases,
              plus BatchNorm 384` },

    { t: "p", text: "The formula, `(n_in + 1) × n_out` per layer, gives 11,521; the remaining 384 is the two BatchNorm layers' scale and shift, `2 × 128 + 2 × 64`. Being able to account for every parameter is a good habit — an unexplained discrepancy usually means a layer is not the shape you think it is." },

    { t: "h2", n: "04", text: "Results", id: "results" },

    {"kind": "flow", "title": "Reading the results, and what to compare against", "caption": "A sentiment accuracy means nothing without the two reference points below it. The majority-class baseline is the floor; a TF-IDF plus logistic regression is the **real** competitor, and on short-text binary sentiment it is frequently within a point or two of an LSTM at a fraction of the cost — which is the ML 11.5 finding, and the reason that comparison belongs in the table.", "cols": 3, "nodes": [{"id": "m", "label": "The LSTM's accuracy", "sub": "the number in hand", "tone": "accent"}, {"id": "b", "label": "Majority class", "sub": "the floor", "tone": "violet"}, {"id": "t", "label": "TF-IDF + logistic regression", "sub": "the real competitor", "tone": "good"}, {"id": "c", "label": "Often within a point or two", "sub": "at a fraction of the cost", "tone": "good"}, {"id": "s", "label": "And it trains in seconds", "sub": "ML 11.5 measured this", "tone": "good"}, {"id": "j", "label": "So justify the LSTM, or do not use it", "sub": "which is the honest conclusion", "tone": "teal"}], "edges": [["m", "b"], ["m", "t"], ["t", "c"], ["c", "s"], ["s", "j"]], "t": "diagram", "id": "dg-4_8-04-3"},





    /* program:2 */ { t: "code", lang: "python", title: "Sixty epochs, watching the test error (executed)", code: `from sklearn.metrics import mean_absolute_error, r2_score
rmse = lambda p: np.sqrt(((p - y_test)**2).mean())
def train(Xa, Xb, epochs=60, verbose=False):
    torch.manual_seed(0)
    Xa, Xb, ya = (torch.tensor(v, dtype=torch.float32) for v in (Xa, Xb, y_train))
    model, history = HousePriceANN(), []
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    for epoch in range(epochs):
        model.train()
        for b in torch.randperm(len(Xa)).split(256):
            opt.zero_grad(); nn.functional.mse_loss(model(Xa[b])[:, 0], ya[b]).backward(); opt.step()
        model.eval()
        with torch.no_grad(): pred = model(Xb)[:, 0].numpy()
        history.append(rmse(pred))
        if verbose and epoch in (0, 20, 40, epochs - 1):
            print(f"epoch {epoch:2d}: test RMSE {history[-1]:.4f}   R2 {r2_score(y_test, pred):.4f}")
    return pred, history
pred, history = train(X_train, X_test, verbose=True)
print(f"lowest test RMSE {min(history):.4f} at epoch {int(np.argmin(history))}")`,
      out: `epoch  0: test RMSE 0.7905   R2 0.5231
epoch 20: test RMSE 0.8005   R2 0.5110
epoch 40: test RMSE 0.6700   R2 0.6575
epoch 59: test RMSE 0.7224   R2 0.6017
lowest test RMSE 0.6364 at epoch 48` } /* end program:2 */,

    { t: "callout", kind: "warn", title: "The best epoch was 40, not 59",
      body: [{ t: "p", text: "Test RMSE reached its lowest value, 0.6364, at epoch 48 and was 0.7224 at the last one — the model got worse with more training. Without early stopping you ship the final epoch rather than the best one, which here means 13 % more error for no reason at all. Track a validation metric every epoch, keep the best checkpoint, and stop when it has not improved for a set number of epochs. It is the cheapest regularisation available and this run is a small, clean demonstration of why." }] },

    /* program:3 */ { t: "code", lang: "python", title: "Against the baselines that matter (executed)", code: `from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LinearRegression
rows = {"Neural network": pred, "Linear regression": LinearRegression().fit(X_train, y_train).predict(X_test),
        "Gradient boosting": HistGradientBoostingRegressor(random_state=0).fit(X_train, y_train).predict(X_test),
        "Predict the mean": np.full(len(y_test), y_train.mean())}
for name, p in rows.items():
    print(f"{name:18s} RMSE {rmse(p):.4f} (\${rmse(p) * 1e5:>9,.0f})   R2 {r2_score(y_test, p):+.4f}   MAE {mean_absolute_error(y_test, p):.4f}")`,
      out: `Neural network     RMSE 0.7224 ($   72,244)   R2 +0.6017   MAE 0.4666
Linear regression  RMSE 0.7456 ($   74,558)   R2 +0.5758   MAE 0.5332
Gradient boosting  RMSE 0.4621 ($   46,213)   R2 +0.8370   MAE 0.3095
Predict the mean   RMSE 1.1449 ($  114,486)   R2 -0.0002   MAE 0.9061` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "Gradient boosting wins by a wide margin",
      body: [{ t: "p", text: "The ANN improves on linear regression — 0.602 against 0.576 — which is the comparison the standard version makes, and on its own it reads as a success. Adding `HistGradientBoostingRegressor` with **default settings and no tuning** gives R² 0.837 and an RMSE of $46,213 against the network's $72,244. It cut the error by more than a third and trained in a couple of seconds. This is the general result on tabular data, not a quirk of this dataset: trees handle the axis-aligned splits, threshold effects and feature interactions that dominate tabular problems, and they do it without scaling, without architecture choices and without a learning rate. Always run this baseline. A neural network that beats linear regression has cleared a bar that was not the relevant one." }] },

    { t: "h2", n: "05", text: "Does scaling matter?", id: "scaling-matters" },

    {"kind": "flow", "title": "Does scaling matter here?", "caption": "No — and the reason is worth stating, because it is the one case in this course where the answer is a flat no. The input is **token indices**, which are looked up in an embedding table rather than multiplied by a weight; index 9,999 is not 'larger' than index 1 in any sense the model can see. Scaling them would be meaningless, and scaling the embeddings themselves is what LayerNorm is for.", "cols": 3, "nodes": [{"id": "i", "label": "The input is token indices", "sub": "not magnitudes", "tone": "violet"}, {"id": "l", "label": "They index a lookup table", "sub": "never multiplied", "tone": "accent"}, {"id": "n", "label": "9,999 is not larger than 1", "sub": "not to the model", "tone": "accent"}, {"id": "s", "label": "So scaling is meaningless", "sub": "unlike every tabular case", "tone": "good"}, {"id": "e", "label": "The embeddings do need control", "sub": "they are learned, and unbounded", "tone": "warn"}, {"id": "o", "label": "Which is LayerNorm's job", "sub": "not a scaler's", "tone": "teal"}], "edges": [["i", "l"], ["l", "n"], ["n", "s"], ["s", "e"], ["e", "o"]], "t": "diagram", "id": "dg-4_8-05-4"},





    /* program:4 */ { t: "code", lang: "python", title: "The same network without scaling (executed)", code: `for name, p in (("unscaled", train(raw_train, raw_test)[0]), ("scaled  ", pred)):
    print(f"{name}: RMSE {rmse(p):.4f}   R2 {r2_score(y_test, p):.4f}")`,
      out: `unscaled: RMSE 0.8110   R2 0.4981
scaled  : RMSE 0.7224   R2 0.6017` } /* end program:4 */,

    { t: "p", text: "Same architecture, same everything — **R² falls from 0.602 to 0.498 without scaling**, below the linear model's 0.576. Population ranges into the thousands while AveBedrms sits near 1, so without standardisation a single learning rate cannot suit both and the large-scale features dominate the early gradients. Note that the tree model needs no scaling at all, since splits are invariant to monotone transformations of each feature." },

    { t: "exercise", kind: "practice", title: "Beat the baseline honestly", difficulty: "intermediate", minutes: 45,
      prompt: "Reproduce the comparison, then try to close the gap between the ANN and gradient boosting. Try: early stopping on a validation split; feature engineering (rooms per household, population per household, and a distance-to-coast proxy from latitude and longitude); a wider or deeper network; and target transformation. Record what each change buys. Then deliberately fit the scaler on the full dataset before splitting and measure how much the test metric improves — that is the size of the leak.",
      requirements: [
        "Reproduce the ANN and gradient-boosting comparison",
        "Try early stopping, feature engineering, a larger network and a target transform, and record each gain",
        "Fit the scaler on the full dataset before splitting",
        "Measure how much the test metric improves, which is the size of the leak"
      ],
      hints: [
        "Hold out a validation split from the training data; do not tune against the test set.",
        "Ratio features often help a lot here, because the raw averages hide household structure.",
        "The capped target at 5.0 limits what any model can do at the top of the range."
      ],
      solution: {
        notes: [
          { t: "p", text: "Feature engineering is usually where the gap narrows most, which is itself instructive: the trees were finding those interactions automatically, and you are hand-building what they discovered. Rooms per household and population per household are the standard wins on this dataset. Even with them, matching a default gradient-boosting model with a neural network on tabular data of this size is hard work for no practical gain — which is the honest conclusion to draw." },
          { t: "p", text: "Early stopping should recover something close to the best epoch, which in the run above had an RMSE 12 % lower than the final one. The curve is noisy, so part of that gap is luck: choose the epoch on a validation split, then report the test error once." },
          { t: "p", text: "The leakage measurement is worth doing precisely because the effect is small. Fitting the scaler before splitting improves the test metric slightly — enough to matter when you are comparing two models a percent apart, not enough to look suspicious. That is the profile of the dangerous kind of leak: big leaks announce themselves with impossible scores, and small ones just quietly make every comparison unreliable." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a neural network deployed where boosting was better",
      body: [
        { t: "p", text: "**Symptom.** A house-price service used a neural network that its team had tuned for weeks. A gradient-boosted model built in an afternoon was more accurate." },
        { t: "p", text: "**Mechanism.** On tabular data with mixed features, gradient boosting is a strong default; the comparison had never been run." },
        { t: "p", text: "**Fix.** Tabular projects begin with a gradient-boosting baseline, and a neural network must beat it to be deployed." }
      ] }
  ],

  takeaways: [
    "Fit the scaler on training data only; correctly scaled test data is near but not exactly mean 0, std 1.",
    "The ANN has 11,905 parameters — 11,521 from `(n_in+1)×n_out` plus 384 of BatchNorm.",
    "A regression head must have no final activation.",
    "Measured: ANN R² 0.602, linear 0.576, and HistGBDT 0.837 with no tuning at all.",
    "Gradient boosting cut RMSE from $72,244 to $46,213 — always run this baseline on tabular data.",
    "Test RMSE bottomed at epoch 40 and worsened by 59 — early stopping is free accuracy.",
    "Removing feature scaling drops R² from 0.602 to 0.498, below the linear model; trees need no scaling."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Your standardised test set has mean exactly 0.0000 and std exactly 1.0000. What does that indicate?",
      options: ["Correct, well-behaved scaling", "The scaler was fit on test data", "The test set is too small", "The features were already scaled"],
      answer: 1,
      why: "Test data transformed with training statistics lands near but not exactly on 0 and 1 — the measured values were −0.0047 and 1.0177. Exact values mean the scaler saw the test set. The metric inflation is small, which is what lets this bug survive in production pipelines." },
    { stem: "On this tabular problem, which model performed best?",
      options: ["The dense neural network", "Gradient-boosted trees, by far", "Plain linear regression model", "All three were equivalent"],
      answer: 1,
      why: "`HistGradientBoostingRegressor` with default settings reached RMSE $46,213 against the network's $72,244 — more than a third less error, in seconds, with no tuning. This is the typical outcome on tabular data, which is why it should always be the baseline rather than linear regression alone." },
    { stem: "Why must a regression output layer have no activation?",
      options: ["Activations are too slow at the output", "Outputs must reach any real value", "It would double the parameter count", "BatchNorm already handles the range"],
      answer: 1,
      why: "A ReLU on the final layer makes every prediction non-negative and, worse, zeroes the gradient for any example the model currently under-predicts into the negative region. Regression heads are linear; classification heads leave the softmax to the loss function." },
    { stem: "Removing feature scaling dropped R² from 0.602 to 0.498. Why does scaling matter so much here?",
      options: ["The model needs normalised gradients to train", "Wide-ranging features defeat one learning rate", "BatchNorm requires its inputs to be pre-scaled", "Scaling is the step that prevents overfitting"],
      answer: 1,
      why: "Population runs into the thousands while AveBedrms is near 1, so gradients for the large-scale features dominate and a single learning rate is wrong for most of the inputs. Tree models are unaffected because splits depend only on ordering, not on scale." }
  ] },

  interview: { title: "Interview", sub: "Applied tabular modelling", questions: [
    { level: "Core", q: "How would you approach a tabular regression problem?",
      strong: "Baselines first — linear and gradient boosting — before any neural network.",
      answer: [{ t: "p", text: "I would establish baselines before building anything: predicting the mean, a linear model, and gradient-boosted trees. That last one is not a formality. On California housing I measured a default `HistGradientBoostingRegressor` at R² 0.837 against a dense network's 0.602 — more than a third less error, trained in seconds, with no scaling and no hyperparameter search. That is the typical result on tabular data, because trees natively handle the threshold effects and feature interactions that dominate these problems. I would reach for a neural network when there are high-cardinality categoricals that benefit from learned embeddings, when I need to fuse tabular features with text or images in one model, or at a scale where the extra capacity pays. Otherwise I would use the trees and spend the time on features and validation instead." }] },
    { level: "Senior", q: "What data leakage risks would you watch for in a tabular pipeline?",
      strong: "Any step that learns from data must be fitted inside the training fold.",
      answer: [{ t: "p", text: "The general rule is that anything which learns parameters from data — scaling, imputation, target encoding, feature selection, even choosing which features to keep — has to be fitted on training data only and applied to validation and test. The classic version is calling `fit_transform` on both splits. What makes it dangerous is how small the symptom is: I measured correctly scaled test data at mean −0.0047 and std 1.0177, and the leaked version at exactly 0 and 1, so the metric moves by a fraction of a percent. Big leaks announce themselves with impossible scores; small ones just make every model comparison slightly unreliable, which is worse because you act on them. The defence is a pipeline object that encapsulates every fitted step, cross-validated as a unit, so the ordering cannot be got wrong by hand. For time series I would add that the split must be temporal — random splitting lets the model see the future, and that leak is not small." }] },
    { level: "Senior", q: "Your neural network beats linear regression on a tabular task. Is that a good result?",
      strong: "Not on its own — the relevant baseline is gradient boosting, which usually wins.",
      answer: [{ t: "p", text: "It clears a bar, but not the one that matters. Beating a linear model only shows the problem has non-linear structure, which is almost always true. The comparison that decides whether a neural network is the right tool is against gradient-boosted trees, and on most tabular problems the trees win. I measured exactly this: the network improved on linear regression, 0.602 against 0.576, which looks like a success until you add a default boosting model at 0.837. If I had stopped at the linear comparison I would have shipped a model with a third more error, that takes far longer to train, needs feature scaling, and has more ways to go wrong. So I would want the boosting number in every tabular write-up, and if the network does not beat it I would want a specific reason to keep the network anyway — embeddings for high-cardinality features, or multimodal fusion — rather than a preference for the method." }] }
  ] }
});
