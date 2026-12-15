"""Lesson 0.1 — What Deep Learning Is, and When to Use It."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, H2, IQ, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
TAB = C.code("Two problems, two winners (executed)", '''
import time, numpy as np, torch, torch.nn as nn
from sklearn.datasets import fetch_california_housing, fetch_openml
from sklearn.ensemble import HistGradientBoostingRegressor, HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from torchvision import datasets

def digits(n_train=5000, n_test=2000):
    tr, te = datasets.MNIST("data", train=True, download=True), datasets.MNIST("data", train=False, download=True)
    f = lambda d, n: (d.data[:n].float() / 255, d.targets[:n])
    return *f(tr, n_train), *f(te, n_test)

Xtr, ytr, Xte, yte = digits()
print("one image:", tuple(Xtr[0].shape), "=", Xtr[0].numel(), "pixels; labels:", sorted(set(ytr.tolist())))
''')
IMG = C.code("Digits: raw pixels into three models (executed)", '''
flat = lambda X: X.flatten(1).numpy()
score = {}
score["logistic regression"] = LogisticRegression(max_iter=300).fit(flat(Xtr), ytr).score(flat(Xte), yte)
score["gradient boosting"] = HistGradientBoostingClassifier(max_iter=60, random_state=0).fit(flat(Xtr), ytr).score(flat(Xte), yte)

torch.manual_seed(0)
cnn = nn.Sequential(nn.Conv2d(1, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
                    nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Flatten(), nn.Linear(32 * 49, 10))
opt = torch.optim.Adam(cnn.parameters(), lr=2e-3)
for epoch in range(6):
    for b in torch.randperm(len(Xtr)).split(64):
        opt.zero_grad(); nn.functional.cross_entropy(cnn(Xtr[b][:, None]), ytr[b]).backward(); opt.step()
accuracy = lambda X: (cnn(X[:, None]).argmax(1) == yte).float().mean().item()
with torch.no_grad(): score["small CNN"] = accuracy(Xte)
for k, v in score.items(): print(f"{k:20s} test accuracy {v:.1%}")
''')
SHUF = C.code("The same pixels in a scrambled order (executed)", '''
perm = torch.randperm(784, generator=torch.Generator().manual_seed(1))
scramble = lambda X: X.flatten(1)[:, perm].reshape(-1, 28, 28)
A, B = scramble(Xtr), scramble(Xte)
torch.manual_seed(0)
cnn2 = nn.Sequential(nn.Conv2d(1, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
                     nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Flatten(), nn.Linear(32 * 49, 10))
opt = torch.optim.Adam(cnn2.parameters(), lr=2e-3)
for epoch in range(6):
    for b in torch.randperm(len(A)).split(64):
        opt.zero_grad(); nn.functional.cross_entropy(cnn2(A[b][:, None]), ytr[b]).backward(); opt.step()
with torch.no_grad(): cnn_s = (cnn2(B[:, None]).argmax(1) == yte).float().mean().item()
log_s = LogisticRegression(max_iter=300).fit(flat(A), ytr).score(flat(B), yte)
print(f"small CNN            {score['small CNN']:.1%} -> {cnn_s:.1%}")
print(f"logistic regression  {score['logistic regression']:.1%} -> {log_s:.1%}")
''')
C.data("sizes", '''
out = {"log": [], "gbm": [], "cnn": []}
Xte_f = flat(Xte)
for n in (100, 300, 1000, 2500, 5000):
    out["log"].append([n, LogisticRegression(max_iter=300).fit(flat(Xtr[:n]), ytr[:n]).score(Xte_f, yte)])
    out["gbm"].append([n, HistGradientBoostingClassifier(max_iter=60, random_state=0).fit(flat(Xtr[:n]), ytr[:n]).score(Xte_f, yte)])
    torch.manual_seed(0)
    m = nn.Sequential(nn.Conv2d(1, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Flatten(), nn.Linear(32 * 49, 10))
    o = torch.optim.Adam(m.parameters(), lr=2e-3)
    for step in range(max(300, 6 * n // 64)):
        b = torch.randint(0, n, (64,)); o.zero_grad(); nn.functional.cross_entropy(m(Xtr[b][:, None]), ytr[b]).backward(); o.step()
    with torch.no_grad(): out["cnn"].append([n, (m(Xte[:, None]).argmax(1) == yte).float().mean().item()])
print(json.dumps(out))
''')
SOL = C.solution("solution.py", '''
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import cross_val_score
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
X, y = load_breast_cancer(return_X_y=True)                       # 569 rows, 30 measured features
models = {"logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
          "gradient boosting": HistGradientBoostingClassifier(random_state=0),
          "neural network 64-64": make_pipeline(StandardScaler(), MLPClassifier((64, 64), max_iter=600, random_state=0))}
for name, m in models.items():
    t = time.perf_counter(); s = cross_val_score(m, X, y, cv=5)
    print(f"{name:22s} {s.mean():.3f} +/- {s.std():.3f}")
''', ["The three averages are within 0.016 of each other, about the size of the spread across folds. On 569 rows the extra capacity has nothing to work with.",
      "Pick the logistic regression: it is the cheapest to run, to explain and to retrain. Write that reason down with the numbers."])
C.run()
d = C["sizes"]
lab = {"log": "logistic", "gbm": "boosting", "cnn": "small CNN"}
tone = {"log": "muted", "gbm": "accent", "cnn": "good"}
import math
pts = {k: [[round(math.log10(n), 3), round(a, 4)] for n, a in v] for k, v in d.items()}
fr = []
for i, n in enumerate((100, 300, 1000, 2500, 5000)):
    best = max(d, key=lambda k: d[k][i][1])
    row = "   ".join(f"{lab[k]} {d[k][i][1]:.1%}" for k in d)
    txt = {100: "**100 images, ten per class.** All three models are data-starved.", 300: "**300 images.** Every model gains quickly; more data helps all of them.",
           1000: "**1,000 images.** The CNN already uses each pixel's neighbours, which the other two treat as unrelated columns.",
           2500: "**2,500 images.** The linear model gained least from the last step up. It cannot represent everything that separates the digits, however many it sees.",
           5000: "**5,000 images.** The gap that remains is structure, not sample size."}[n]
    fr.append({"label": f"{n:,} images", "series": [S(pts[k][:i + 1], tone[k], label=lab[k], width=2.4) for k in d],
               "points": [{"x": pts[k][i][0], "y": pts[k][i][1], "tone": tone[k], "r": 4} for k in d], "vars": f"test accuracy:   {row}",
               "note": txt + f" Best here: {lab[best]}."})
trace = PLOT("Accuracy against the number of training images", "Same 2,000 test digits every time. The horizontal axis is log10 of the training size: 2 means 100 images, 3 means 1,000. The CNN is retrained from scratch at each size.",
             fr, xlim=[1.9, 3.8], ylim=[0.5, 1.12], xlabel="log10(training images)", ylabel="test accuracy", hint="Five steps")

blocks = [
    H2("01", "what", "What makes it deep"),
    P("A neural network is a function with many adjustable numbers. It is built from simple layers: multiply the input by a matrix, add an offset, bend the result with a non-linear function, and pass it on. **Deep** means several such layers in a row. Training adjusts the matrices so the final output matches the examples you have."),
    P("The difference from classical machine learning is **who designs the features**. With a spreadsheet of house prices, the columns already mean something: bedrooms, income, age. With an image, one column is the brightness of one pixel, which means nothing alone. Deep learning learns the useful features from the raw input, layer by layer."),
    DIAGRAM("flow", "Who builds the features", "The two routes differ in the middle step. Everything else about a good project is the same: data, a split, a metric, a baseline.", cols=4,
            nodes=[N("a", "Raw input", "pixels, text, sound", "violet"), N("b", "Hand-built features", "designed by a person", "accent"), N("c", "Simple model", "linear, trees", "accent"), N("o", "Prediction", None, "teal"),
                   N("d", "Early layers", "edges, letter pairs", "good"), N("e", "Later layers", "shapes, phrases", "good"), N("f", "Last layer", "a linear model", "good")],
            edges=[["a", "b", "classical"], ["b", "c"], ["c", "o"], ["a", "d", "deep"], ["d", "e"], ["e", "f"], ["f", "o"]]),
    H2("02", "measure", "Measured: where it wins"),
    P("Here are handwritten digits from MNIST: 5,000 images to train on and 2,000 to test."), TAB, IMG,
    P("The CNN wins because it is built on two facts about images: nearby pixels belong together, and a stroke means the same thing wherever it appears. Destroy the first fact and see what is left. The next program scrambles the pixel positions, using the same scramble for every image. No information is lost, only the arrangement:"),
    SHUF,
    P("The linear model does not care, because it never knew which pixels were neighbours. The CNN loses much of its advantage. **A network wins when its structure matches the structure of the data.** That idea, called inductive bias, explains convolutions for images (Module 2), recurrence for sequences (Module 3) and attention for language (Module 4)."),
    trace,
    H2("03", "when", "When not to use it"),
    P("On tables of measured columns, gradient-boosted trees are the standard to beat. Lesson 4.8 measures it on California house prices: boosting cuts the network's error by about a third, with no tuning."),
    TABLE(["Your data", "Start with", "Why"], [
        ["Table of numbers and categories", "Gradient boosting", "Columns already mean something; trees handle thresholds and mixed scales"],
        ["Images, audio, video", "A pretrained network", "Raw values mean nothing alone; structure is local and repeated"],
        ["Text", "A pretrained transformer", "Meaning depends on order and distant words"],
        ["A few hundred rows of anything", "A linear model", "Too little data to fit many weights, and easy to explain"],
        ["Must run in microseconds, or be audited line by line", "Linear model or small tree", "Cost and explanation outweigh a small accuracy gain"]]),
    CALLOUT("trap", "Choosing the model before measuring a baseline", "\"We will use a neural network\" is not a plan. Fit the simplest sensible model first and write its score down. If the network does not beat it by a margin that pays for its training, serving and maintenance, ship the simple one."),
    H2("04", "loop", "The loop you will repeat all course"),
    DIAGRAM("steps", "Every training run in this course", "Modules change what is inside the model. This loop stays the same.", items=[
        {"label": "Take a batch", "desc": "A few dozen examples and their labels.", "tone": "violet"},
        {"label": "Forward pass", "desc": "Compute predictions from the current weights (1.3).", "tone": "accent"},
        {"label": "Loss", "desc": "One number that says how wrong they are (1.3).", "tone": "warn"},
        {"label": "Backward pass", "desc": "How the loss changes with each weight (1.4; automated in 0.3).", "tone": "accent"},
        {"label": "Step", "desc": "Move every weight a little in the direction that lowers the loss (1.5).", "tone": "good"}]),
    CALLOUT("insight", "How this course is organised", "This module gives you the tools: tensors (0.2), automatic gradients (0.3) and the PyTorch training loop (0.4). Module 1 opens the box and derives everything by hand. Modules 2 to 5 are the architectures, 6 is audio, 7 is what goes wrong, 8 is generative and self-supervised learning, 9 is evaluation and efficiency, and 10 is projects. Comfortable with PyTorch already? Start at 1.1."),
    EX("Argue for the simpler model", "foundation", 15, [
        "Scikit-learn's breast-cancer table has 569 rows and 30 measured columns. Compare a logistic regression, a gradient-boosting model and a neural network with two layers of 64 units, using 5-fold cross-validation. Then write two sentences recommending one."],
       ["Score all three with the same five folds", "Report the mean and the spread across folds", "Recommend one model and give a reason that is not only accuracy"],
       "Put the scaler inside a pipeline with the model, so each fold fits it on its own training part.", SOL),
    CALLOUT("scenario", "The same question at work", "A support team asks for \"an AI model\" to route 400 tickets a day into six queues, and has 900 labelled examples. A linear model on word counts takes an afternoon and gives you a score. A fine-tuned transformer may beat it, and now you know by how much, so the team can decide whether the extra accuracy is worth a GPU and someone to look after it."),
]
L = lesson("0.1",
    lede="**Deep learning learns its own features from raw data.** That is why it took over images, speech and language, and why it often loses to simpler models on tables. This lesson measures both sides on a real dataset before you invest in the rest of the course.",
    objectives=["Explain what \"deep\" means and what the layers learn", "Compare a CNN with classical models on the same images", "Show that a CNN's advantage comes from spatial structure", "Choose a sensible first model for images, text and tables", "Name the five steps of a training loop"],
    prerequisites=[], blocks=blocks,
    takeaways=["A deep network is a stack of matrix multiplications and non-linear functions with trainable weights.", "It learns features from raw input; classical models rely on features someone designed.", "On 5,000 digits the small CNN beat both classical models on the same pixels.", "Scramble the pixel positions and the CNN loses most of that advantage, while the linear model is unaffected.", "For tables, start with gradient boosting. For images and text, start with a pretrained network.", "Always record a simple baseline first."],
    quiz=[Q("Why did scrambling the pixels hurt the CNN but not logistic regression?", ["The scramble deleted some of the information in each image", "The CNN relies on neighbouring pixels being related", "Logistic regression was trained for many more epochs", "The CNN has too few parameters to learn a new order"], 1, "The scramble keeps every pixel value, so no information is lost. Convolutions look at small neighbourhoods, and after the scramble neighbours are unrelated. A linear model never used the arrangement."),
          Q("You have 2,000 rows of customer data with 25 measured columns. What do you fit first?", ["A transformer with pretrained weights on the rows", "A convolutional network over the 25 columns", "A gradient-boosting model with default settings", "An autoencoder, then a network on its code"], 2, "On tables the columns already carry meaning, and boosted trees are a strong default that needs no scaling or architecture choices. A network has to beat that number to be worth using."),
          Q("What does \"deep\" refer to?", ["How much training data the model has seen", "How many examples are in each training batch", "How many layers the input passes through", "How long training takes compared with trees"], 2, "Depth is the number of successive layers. Each builds on the features of the previous one, which is how edges become strokes and strokes become digits."),
          Q("What does the backward pass compute?", ["The predictions for the next batch of data", "How the loss changes with each weight", "The accuracy on the validation examples", "A copy of the weights from the last step"], 1, "It computes the gradient of the loss with respect to every weight. The optimiser then uses those gradients to take a step that should lower the loss.")],
    interview=[IQ("Junior", "When would you choose deep learning over gradient boosting?", "Ties the choice to the structure of the data and mentions a baseline.", "When the raw input has structure a tree cannot use directly: pixels, audio samples, words in order. A network can learn features from that. On a table of measured columns I start with gradient boosting, because the features already mean something and it is hard to beat. Either way I record a simple baseline first, so the extra cost of a network has a number next to it.", "**Likely follow-up:** *What if the table also has a free-text column?* I would embed the text with a pretrained model and give those values to the boosting model as extra columns, then compare with a network that takes both."),
               IQ("Mid", "What is inductive bias? Give an example.", "Defines it as built-in assumptions and shows when it helps and hurts.", "It is the set of assumptions an architecture makes before it sees data. A convolution assumes that nearby pixels are related and that a pattern means the same thing anywhere in the image. If that is true, the model needs far fewer examples. If it is false, it hurts: when I scramble the pixel positions of MNIST, a CNN loses most of its lead over a linear model.", "**Likely follow-up:** *What is the bias of a transformer?* It is weak: any token may attend to any other. That flexibility is why it needs more data, or pretraining, to match a CNN on small image datasets."),
               IQ("Senior", "A stakeholder wants a neural network because competitors use one. How do you respond?", "Reframes around the outcome, a baseline and total cost.", "I would ask what decision the model supports and how we will measure success. Then I propose a short comparison: a simple baseline and a small network on the same split, reported with accuracy, response time, running cost and the effort to maintain it. If the network wins by enough to matter for that decision, we use it. If not, we have saved months, and we have the numbers to explain why.", "**Likely follow-up:** *How much better is enough?* I convert the difference into the business measure, such as tickets misrouted per week, and compare that with the cost of running and maintaining the larger model.")])
emit(L, "courses/dl/lessons/00_start/0.1.js", "What Deep Learning Is, and When to Use It")
