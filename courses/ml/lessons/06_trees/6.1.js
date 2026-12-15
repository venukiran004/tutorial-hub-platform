/* ============================================================================
   LESSON 6.1 — Decision Trees
   ========================================================================= */
EC.receiveLesson({
  id: "6.1",

  lede: "**A decision tree asks one question about one feature at a time, and each answer narrows the data until a leaf makes a prediction.** The whole method is in how the question is chosen: the split that makes the children purest, measured by entropy, Gini or variance, computed greedily at every node. This lesson works those numbers by hand on six rows (information gain 0.459 for Wind against 0.082 for Outlook, and the same choice by gain ratio and Gini), then grows trees on the churn data and watches the one failure trees are famous for: an unpruned tree scores AUC 1.000 in training and 0.520 in cross-validation, its root split changes in six of ten bootstrap resamples, and two trees grown on two resamples disagree on 16 % of rows. Pruning fixes the first; only averaging (6.2) fixes the rest. The lesson ends with the geometry — the staircase a tree draws around a diagonal, the XOR its greedy root cannot see — and the two things trees do that nothing in modules 4 and 5 could: find a kinked, multiplicative surface with no formula (spend MAE 7.90 against linear 20.94), and ignore scale entirely.",

  objectives: [
    "Compute entropy, information gain, gain ratio and Gini impurity for a candidate split by hand, and variance reduction for a regression split",
    "Distinguish ID3, C4.5 and CART, and explain how continuous thresholds, missing values and pruning are handled",
    "Read depth, min_samples_leaf and ccp_alpha as capacity dials, and diagnose overfitting and instability from the numbers",
    "Know the geometry of axis-aligned splits — staircases, XOR, no extrapolation — and where trees beat linear and distance models"
  ],

  prerequisites: ["1.3", "2.2", "3.2"],

  blocks: [

    { t: "h2", n: "01", text: "Choosing a split: three impurities, one dataset", id: "split" },

    {"kind": "trace", "title": "Two candidate splits on six rows, scored three ways", "caption": "Parent: 3 Yes / 3 No, so entropy is 1.000 bit and Gini 0.500. **Wind** sends four rows one way (3Y/1N) and two the other (pure), giving a weighted child entropy of 0.541 and an information gain of 0.459. **Outlook** splits into 1Y/2N and 2Y/1N — both still mixed — for a gain of only 0.082. Every criterion agrees here, and the last column shows why C4.5 added gain ratio: dividing by the split's own entropy penalises a feature for simply having more branches.", "left": "split", "codeW": 170, "vars": ["child entropy", "info gain", "Gini decrease", "gain ratio"], "steps": [{"code": "parent (3Y / 3N)", "state": ["1.000", "—", "G = 0.500", "—"], "tone": "violet"}, {"code": "Wind: weak / strong", "state": ["0.541", "0.459", "0.250", "0.500"], "changed": [1], "tone": "good", "note": "the winner"}, {"code": "Outlook: sunny / rain", "state": ["0.918", "0.082", "0.056", "0.082"], "tone": "crit"}, {"code": "a regression split at 1.5", "state": ["—", "—", "SSE 370.0", "—"], "tone": "accent", "note": "variance, not impurity"}], "t": "diagram", "id": "dg-6_1-01-0"},


























    { t: "code", lang: "text", title: "Six rows — predict Play from Outlook and Wind (executed)",
      code: `#   Outlook   Wind     Play              parent: 3 Yes / 3 No
1   Sunny     Weak     No                entropy  H = -0.5 log₂ 0.5 - 0.5 log₂ 0.5 = 1.000 bit
2   Sunny     Strong   No                Gini     G = 1 - (0.5² + 0.5²) = 0.500
3   Sunny     Weak     Yes
4   Rain      Weak     Yes               impurity decrease of a split:  ΔI = I(parent) - Σₖ (nₖ/n) I(childₖ)
5   Rain      Strong   No
6   Rain      Weak     Yes

SPLIT ON WIND
   Weak   {1,3,4,6} = No,Yes,Yes,Yes = 3Y/1N     H = -0.75 log₂ 0.75 - 0.25 log₂ 0.25 = 0.811     G = 1 - (0.75² + 0.25²) = 0.375
   Strong {2,5}     = No,No           = 0Y/2N     H = 0                                          G = 0
   weighted child entropy = (4/6)(0.811) + (2/6)(0)   = 0.541      ->  information gain  IG = 1.000 - 0.541 = 0.459
   weighted child Gini    = (4/6)(0.375) + (2/6)(0)   = 0.250      ->  Gini decrease         = 0.500 - 0.250 = 0.250
   split information = -(4/6) log₂(4/6) - (2/6) log₂(2/6) = 0.918   ->  gain ratio = 0.459 / 0.918 = 0.500

SPLIT ON OUTLOOK
   Sunny {1,2,3} = 1Y/2N   H = 0.918   G = 0.444          Rain {4,5,6} = 2Y/1N   H = 0.918   G = 0.444
   weighted child entropy = 0.918   ->  IG = 0.082          Gini decrease = 0.500 - 0.444 = 0.056
   split information = 1.000        ->  gain ratio = 0.082

every criterion picks WIND. Then recurse into the Weak branch with rows {1,3,4,6}; Strong is pure and becomes a leaf.`,
      caption: "Entropy measures surprise in bits; Gini measures the chance that two random draws from the node disagree. They rank splits almost identically (their curves in p are both symmetric bumps peaking at p = 0.5), Gini is cheaper because it has no logarithm, and scikit-learn defaults to it. The recursion is greedy: the best split now, never the best tree — finding that is NP-hard — which is the root cause of every instability in section 03."
    },

    { t: "code", lang: "text", title: "A regression split: variance reduction (executed)",
      code: `Hours = [1, 2, 3, 10, 11, 12]        Score = [2, 3, 4, 20, 21, 22]        parent mean 12, SSE = Σ(y - 12)² = 490

candidate thresholds sit between adjacent sorted values:
   split at 1.5:    left {2} mean 2.00, right {3,4,20,21,22} mean 14.00          child SSE 370.0
   split at 2.5:    left {2,3},          right {4,20,21,22}                        child SSE 219.2
   split at 3.5:    left {2,3,4} mean 3, right {20,21,22} mean 21                child SSE 2 + 2 = 4.0       <- 490 -> 4: chosen
   split at 10.5:                                                                 child SSE 219.2
   split at 11.5:                                                                 child SSE 370.0
the leaves predict their means, 3 and 21. Any threshold between 3 and 10 gives the same split; scikit-learn uses the midpoint, 6.5.`,
      caption: "For a continuous target the impurity is the sum of squared deviations from the leaf mean, and a leaf predicts that mean — a regression tree is a piecewise-constant function. For continuous *features* the same sort-and-scan finds the threshold: O(n log n) per feature per node, testing every gap between adjacent values."
    },

    { t: "table",
      head: ["", "ID3", "C4.5", "CART (scikit-learn)"],
      rows: [
        ["Criterion", "Information gain (entropy)", "Gain ratio = IG / split information", "Gini (classification); variance / MSE, MAE, Poisson (regression)"],
        ["Split shape", "One branch per category", "One branch per category; thresholds for continuous", "Always binary: x ≤ t, or category-subset"],
        ["Features", "Categorical only", "Categorical and continuous", "Both (categoricals encoded)"],
        ["Regression", "No", "No", "Yes"],
        ["Missing values", "No", "Fractional instances", "Surrogate splits (classic); native routing to the better child (scikit-learn ≥ 1.3)"],
        ["Pruning", "None", "Pessimistic post-pruning", "Cost-complexity: R(T) + α·leaves, `ccp_alpha`"],
        ["Bias to fix", "Prefers many-valued features (purer children for free)", "Split information penalises it", "Binary splits limit it; MDI importance inherits it"]
      ]
    },

    { t: "dl", items: [
      ["Entropy H", "−Σ pₖ log₂ pₖ: bits of surprise in a node's labels. 1.0 for a 50/50 binary node, 0 for a pure one."],
      ["Gini impurity G", "1 − Σ pₖ²: probability that two random draws from the node differ. 0.5 for 50/50, 0 for pure. Gini and entropy agree on nearly every split."],
      ["Information gain", "Parent impurity minus size-weighted child impurity. The quantity every split maximises; 'gain' with entropy, 'decrease' with Gini."],
      ["Gain ratio", "IG divided by the split's own entropy (split information). C4.5's correction for the free purity that many-valued features buy."],
      ["Leaf value", "Majority class (or class proportions as probabilities) for classification; the mean for regression."],
      ["Pre-pruning", "Stop growing: `max_depth`, `min_samples_leaf`, `min_samples_split`, `min_impurity_decrease`. Cheap, blind to splits that only pay off later."],
      ["Cost-complexity pruning", "Grow fully, then minimise R(T) + α|leaves|: collapse every subtree whose impurity gain per leaf is below α. `cost_complexity_pruning_path` lists the α values at which the tree changes; choose by CV."],
      ["Greedy", "Best split at this node, given the path so far. Globally optimal trees are NP-hard; the price of greed is instability."]
    ]},

    { t: "h2", n: "02", text: "A tree on the churn data: depth, pruning and what it learned", id: "churn" },

    {"kind": "tree", "title": "What a depth-3 tree actually learned, and what it is worth", "caption": "A readable model: three levels, eight leaves, and a rule you can print on a card. It scores 0.679 against the forest's 0.724 — so the tree costs about 0.045 of AUC and buys an explanation an on-call engineer can read at three in the morning. The catch from §03 is that the **rules themselves move** between resamples, so the explanation is less stable than it looks.", "root": {"label": "root: 16.2% churn", "sub": "989 customers", "tone": "violet", "children": [{"label": "tenure <= 12", "sub": "new customers: the highest-risk branch", "tone": "crit", "children": [{"label": "tickets >= 2", "sub": "angry and new", "tone": "crit"}, {"label": "tickets < 2", "sub": "new, quiet", "tone": "warn"}]}, {"label": "tenure > 12", "sub": "established", "tone": "good", "children": [{"label": "logins low", "sub": "disengaging", "tone": "warn"}, {"label": "logins normal", "sub": "the safe majority", "tone": "good"}]}]}, "t": "diagram", "id": "dg-6_1-02-1"},












    { t: "viz",
      title: "The depth-2 churn tree (executed; 989 rows, 15 % churn)",
      caption: "Each leaf shows its training counts [no churn, churn] and churn rate. The tree found what 4.5's coefficients said: few logins and short tenure churn. Note the eight-row leaf: five splits deeper and leaves like that become single customers.",
      svg: `<svg viewBox="0 0 880 300" role="img" aria-label="A binary tree of depth two. Root splits on logins less than or equal to 11.5. Left child splits on tenure less than or equal to 29.5 with leaves of 293 and 313 rows; right child splits on tenure less than or equal to 1.5 with leaves of 8 and 375 rows. Each leaf shows counts and churn rate.">
  <g style="stroke:var(--line)" stroke-width="1.4" fill="none">
    <line x1="440" y1="68" x2="230" y2="132"/><line x1="440" y1="68" x2="650" y2="132"/>
    <line x1="230" y1="168" x2="120" y2="228"/><line x1="230" y1="168" x2="340" y2="228"/>
    <line x1="650" y1="168" x2="540" y2="228"/><line x1="650" y1="168" x2="760" y2="228"/>
  </g>
  <rect x="340" y="30" width="200" height="40" rx="6" style="fill:var(--surface-2);stroke:var(--border)"/>
  <text x="440" y="55" text-anchor="middle" class="s-label" style="font-weight:600">logins_30d ≤ 11.5</text>
  <rect x="130" y="130" width="200" height="40" rx="6" style="fill:var(--surface-2);stroke:var(--border)"/>
  <text x="230" y="155" text-anchor="middle" class="s-label" style="font-weight:600">tenure ≤ 29.5</text>
  <rect x="550" y="130" width="200" height="40" rx="6" style="fill:var(--surface-2);stroke:var(--border)"/>
  <text x="650" y="155" text-anchor="middle" class="s-label" style="font-weight:600">tenure ≤ 1.5</text>
  <g class="s-sub"><text x="300" y="104" text-anchor="middle">yes</text><text x="580" y="104" text-anchor="middle">no</text><text x="150" y="204" text-anchor="middle">yes</text><text x="310" y="204" text-anchor="middle">no</text><text x="570" y="204" text-anchor="middle">yes</text><text x="730" y="204" text-anchor="middle">no</text></g>
  <g>
    <rect x="40" y="228" width="160" height="52" rx="6" style="fill:var(--crit);fill-opacity:.18;stroke:var(--crit)"/>
    <text x="120" y="250" text-anchor="middle" class="s-mono">[197, 96]</text><text x="120" y="270" text-anchor="middle" class="s-label" style="fill:var(--crit);font-weight:600">33 % churn</text>
    <rect x="260" y="228" width="160" height="52" rx="6" style="fill:var(--accent);fill-opacity:.12;stroke:var(--accent)"/>
    <text x="340" y="250" text-anchor="middle" class="s-mono">[274, 39]</text><text x="340" y="270" text-anchor="middle" class="s-label" style="font-weight:600">12 %</text>
    <rect x="460" y="228" width="160" height="52" rx="6" style="fill:var(--warn);fill-opacity:.18;stroke:var(--warn)"/>
    <text x="540" y="250" text-anchor="middle" class="s-mono">[5, 3]</text><text x="540" y="270" text-anchor="middle" class="s-label" style="fill:var(--warn);font-weight:600">38 % — eight rows</text>
    <rect x="680" y="228" width="160" height="52" rx="6" style="fill:var(--good);fill-opacity:.14;stroke:var(--good)"/>
    <text x="760" y="250" text-anchor="middle" class="s-mono">[352, 23]</text><text x="760" y="270" text-anchor="middle" class="s-label" style="fill:var(--good);font-weight:600">6 %</text>
  </g>
</svg>`
    },

    { t: "code", lang: "python", title: "Depth as the capacity dial (executed, 5-fold; features: five numerics with native NaN in tickets, plan/region/channel dummies)",
      hl: [3, 4, 5, 9, 10, 11],
      code: `DecisionTreeClassifier(max_depth=d, random_state=0)
#   depth    leaves    train AUC    CV AUC     CV log-loss
#     1         2        0.635      0.5905       0.441
#     2         4        0.714      0.6489       0.434
#     3         8        0.760      0.6738       0.459      <- best ranking
#     4        15        0.787      0.6590       0.503
#     6        36        0.848      0.6420       0.646
#     8        78        0.925      0.5845       1.035
#    12       170        0.997      0.5379       1.590
#   none      198        1.000      0.5196       1.796      <- one leaf per five rows; the training set memorised; a coin flip out of sample
# logistic regression on the same columns: CV AUC 0.7411`,
      caption: "The unpruned tree is the cleanest overfitting demonstration in the course: training AUC 1.000, cross-validated 0.520, log-loss 1.80 because leaves of one or two rows emit probabilities of exactly 0 and 1. The best single tree (depth 3, eight leaves) is still 0.07 behind logistic regression, and that is not a tuning failure: the churn logit is additive and smooth, and a tree approximates a smooth additive surface with axis-aligned steps, each of which costs a split and the rows to justify it."
    },

    { t: "code", lang: "python", title: "Post-pruning by cost complexity (executed)",
      hl: [3, 6, 7],
      code: `path = DecisionTreeClassifier(random_state=0).fit(X, y).cost_complexity_pruning_path(X, y)     # 71 distinct alphas from 0.0006 to 0.012
#   ccp_alpha    leaves    depth    CV AUC     log-loss
#   0             198       19      0.5196      1.796      <- the full tree
#   0.001         111       15      0.4975      1.650
#   0.002          16        9      0.5341      0.860
#   0.004           4        3      0.6600      0.433      <- the pruned tree: essentially the depth-2 tree above plus one split
#   0.008           3        2      0.6432      0.431
#   0.016           1        0      0.4968      0.444      <- pruned to the root: predicts the base rate
# R_α(T) = R(T) + α · |leaves|:  a subtree survives only if its impurity reduction per leaf exceeds α`,
      caption: "Pre-pruning (a depth cap) and post-pruning (grow, then collapse) reach similar trees here, but post-pruning is the principled one: a split that looks useless on its own can enable a valuable one below it, and only growing first and cutting back can see that. `ccp_alpha` is one dial on a log scale; choose it by CV exactly as you would C or λ."
    },


    /* trace:tree-regions — generated by .build/ml/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "plot",
      title: "A decision tree cuts the plane into rectangles",
      caption: "150 training points from two noisy half-moons; shading is the predicted class. Held-out accuracy is on 250 further points.",
      xlim: [-1.6, 2.6],
      ylim: [-1.2, 1.7],
      xlabel: "x₁",
      ylabel: "x₂",
      hint: "Four steps",
      frames: [
        {
          label: "depth 1",
          regions: [
            {
              rings: [
                [[-1.625, 0.301], [2.625, 0.301], [2.625, 0.352], [-1.625, 0.352]],
                [[-1.625, 0.352], [2.625, 0.352], [2.625, 0.403], [-1.625, 0.403]],
                [[-1.625, 0.403], [2.625, 0.403], [2.625, 0.454], [-1.625, 0.454]],
                [[-1.625, 0.453], [2.625, 0.453], [2.625, 0.504], [-1.625, 0.504]],
                [[-1.625, 0.504], [2.625, 0.504], [2.625, 0.555], [-1.625, 0.555]],
                [[-1.625, 0.555], [2.625, 0.555], [2.625, 0.606], [-1.625, 0.606]],
                [[-1.625, 0.606], [2.625, 0.606], [2.625, 0.657], [-1.625, 0.657]],
                [[-1.625, 0.657], [2.625, 0.657], [2.625, 0.708], [-1.625, 0.708]],
                [[-1.625, 0.708], [2.625, 0.708], [2.625, 0.759], [-1.625, 0.759]],
                [[-1.625, 0.759], [2.625, 0.759], [2.625, 0.81], [-1.625, 0.81]],
                [[-1.625, 0.81], [2.625, 0.81], [2.625, 0.861], [-1.625, 0.861]],
                [[-1.625, 0.861], [2.625, 0.861], [2.625, 0.911], [-1.625, 0.911]],
                [[-1.625, 0.911], [2.625, 0.911], [2.625, 0.962], [-1.625, 0.962]],
                [[-1.625, 0.962], [2.625, 0.962], [2.625, 1.013], [-1.625, 1.013]],
                [[-1.625, 1.013], [2.625, 1.013], [2.625, 1.064], [-1.625, 1.064]],
                [[-1.625, 1.064], [2.625, 1.064], [2.625, 1.115], [-1.625, 1.115]],
                [[-1.625, 1.115], [2.625, 1.115], [2.625, 1.166], [-1.625, 1.166]],
                [[-1.625, 1.166], [2.625, 1.166], [2.625, 1.217], [-1.625, 1.217]],
                [[-1.625, 1.217], [2.625, 1.217], [2.625, 1.268], [-1.625, 1.268]],
                [[-1.625, 1.268], [2.625, 1.268], [2.625, 1.318], [-1.625, 1.318]],
                [[-1.625, 1.318], [2.625, 1.318], [2.625, 1.369], [-1.625, 1.369]],
                [[-1.625, 1.369], [2.625, 1.369], [2.625, 1.42], [-1.625, 1.42]],
                [[-1.625, 1.42], [2.625, 1.42], [2.625, 1.471], [-1.625, 1.471]],
                [[-1.625, 1.471], [2.625, 1.471], [2.625, 1.522], [-1.625, 1.522]],
                [[-1.625, 1.522], [2.625, 1.522], [2.625, 1.573], [-1.625, 1.573]],
                [[-1.625, 1.573], [2.625, 1.573], [2.625, 1.624], [-1.625, 1.624]],
                [[-1.625, 1.624], [2.625, 1.624], [2.625, 1.675], [-1.625, 1.675]],
                [[-1.625, 1.675], [2.625, 1.675], [2.625, 1.725], [-1.625, 1.725]]
              ],
              tone: "accent",
              opacity: 0.16
            },
            {
              rings: [
                [[-1.625, -1.225], [2.625, -1.225], [2.625, -1.175], [-1.625, -1.175]],
                [[-1.625, -1.175], [2.625, -1.175], [2.625, -1.124], [-1.625, -1.124]],
                [[-1.625, -1.124], [2.625, -1.124], [2.625, -1.073], [-1.625, -1.073]],
                [[-1.625, -1.073], [2.625, -1.073], [2.625, -1.022], [-1.625, -1.022]],
                [[-1.625, -1.022], [2.625, -1.022], [2.625, -0.971], [-1.625, -0.971]],
                [[-1.625, -0.971], [2.625, -0.971], [2.625, -0.92], [-1.625, -0.92]],
                [[-1.625, -0.92], [2.625, -0.92], [2.625, -0.869], [-1.625, -0.869]],
                [[-1.625, -0.869], [2.625, -0.869], [2.625, -0.818], [-1.625, -0.818]],
                [[-1.625, -0.818], [2.625, -0.818], [2.625, -0.768], [-1.625, -0.768]],
                [[-1.625, -0.768], [2.625, -0.768], [2.625, -0.717], [-1.625, -0.717]],
                [[-1.625, -0.717], [2.625, -0.717], [2.625, -0.666], [-1.625, -0.666]],
                [[-1.625, -0.666], [2.625, -0.666], [2.625, -0.615], [-1.625, -0.615]],
                [[-1.625, -0.615], [2.625, -0.615], [2.625, -0.564], [-1.625, -0.564]],
                [[-1.625, -0.564], [2.625, -0.564], [2.625, -0.513], [-1.625, -0.513]],
                [[-1.625, -0.513], [2.625, -0.513], [2.625, -0.462], [-1.625, -0.462]],
                [[-1.625, -0.462], [2.625, -0.462], [2.625, -0.411], [-1.625, -0.411]],
                [[-1.625, -0.411], [2.625, -0.411], [2.625, -0.361], [-1.625, -0.361]],
                [[-1.625, -0.361], [2.625, -0.361], [2.625, -0.31], [-1.625, -0.31]],
                [[-1.625, -0.31], [2.625, -0.31], [2.625, -0.259], [-1.625, -0.259]],
                [[-1.625, -0.259], [2.625, -0.259], [2.625, -0.208], [-1.625, -0.208]],
                [[-1.625, -0.208], [2.625, -0.208], [2.625, -0.157], [-1.625, -0.157]],
                [[-1.625, -0.157], [2.625, -0.157], [2.625, -0.106], [-1.625, -0.106]],
                [[-1.625, -0.106], [2.625, -0.106], [2.625, -0.055], [-1.625, -0.055]],
                [[-1.625, -0.055], [2.625, -0.055], [2.625, -0.004], [-1.625, -0.004]],
                [[-1.625, -0.004], [2.625, -0.004], [2.625, 0.047], [-1.625, 0.047]],
                [[-1.625, 0.046], [2.625, 0.046], [2.625, 0.097], [-1.625, 0.097]],
                [[-1.625, 0.097], [2.625, 0.097], [2.625, 0.148], [-1.625, 0.148]],
                [[-1.625, 0.148], [2.625, 0.148], [2.625, 0.199], [-1.625, 0.199]],
                [[-1.625, 0.199], [2.625, 0.199], [2.625, 0.25], [-1.625, 0.25]],
                [[-1.625, 0.25], [2.625, 0.25], [2.625, 0.301], [-1.625, 0.301]]
              ],
              tone: "crit",
              opacity: 0.16
            }
          ],
          points: [
            { x: 1.254, y: 0.112, tone: "accent", r: 3.2 },
            { x: 1.852, y: 0.527, tone: "crit", r: 3.2 },
            { x: -0.27, y: 1.454, tone: "accent", r: 3.2 },
            { x: 0.93, y: 1.113, tone: "accent", r: 3.2 },
            { x: 0.263, y: -0.174, tone: "crit", r: 3.2 },
            { x: 1.939, y: 0.567, tone: "crit", r: 3.2 },
            { x: -0.535, y: 0.43, tone: "accent", r: 3.2 },
            { x: -0.689, y: -0.108, tone: "crit", r: 3.2 },
            { x: 0.656, y: 0.019, tone: "crit", r: 3.2 },
            { x: 1.153, y: -0.008, tone: "accent", r: 3.2 },
            { x: -0.178, y: 0.836, tone: "accent", r: 3.2 },
            { x: -0.316, y: 0.503, tone: "crit", r: 3.2 },
            { x: 2.095, y: 0.018, tone: "crit", r: 3.2 },
            { x: 0.772, y: 0.532, tone: "accent", r: 3.2 },
            { x: 0.597, y: 0.865, tone: "accent", r: 3.2 },
            { x: 0.222, y: 0.934, tone: "accent", r: 3.2 },
            { x: 0.17, y: -0.632, tone: "crit", r: 3.2 },
            { x: 0.379, y: -0.332, tone: "crit", r: 3.2 },
            { x: 1.904, y: 0.117, tone: "crit", r: 3.2 },
            { x: 0.257, y: 0.435, tone: "crit", r: 3.2 },
            { x: 0.829, y: -0.223, tone: "crit", r: 3.2 },
            { x: 1.163, y: -0.716, tone: "crit", r: 3.2 },
            { x: 0.223, y: -0.118, tone: "crit", r: 3.2 },
            { x: -0.443, y: 0.561, tone: "accent", r: 3.2 },
            { x: 1.449, y: -0.179, tone: "accent", r: 3.2 },
            { x: 0.094, y: 0.694, tone: "accent", r: 3.2 },
            { x: -0.725, y: 0.15, tone: "crit", r: 3.2 },
            { x: 1.547, y: -1.053, tone: "crit", r: 3.2 },
            { x: 2.076, y: -0.104, tone: "crit", r: 3.2 },
            { x: 0.587, y: 1.29, tone: "accent", r: 3.2 },
            { x: 1.589, y: -0.654, tone: "crit", r: 3.2 },
            { x: -0.625, y: 0.949, tone: "accent", r: 3.2 },
            { x: 0.29, y: 1.011, tone: "accent", r: 3.2 },
            { x: -0.107, y: 0.657, tone: "crit", r: 3.2 },
            { x: 1.672, y: 0.092, tone: "crit", r: 3.2 },
            { x: -0.666, y: 0.593, tone: "accent", r: 3.2 },
            { x: 0.033, y: 0.982, tone: "crit", r: 3.2 },
            { x: -0.69, y: 1.018, tone: "accent", r: 3.2 },
            { x: 1.969, y: -0.251, tone: "crit", r: 3.2 },
            { x: -0.649, y: 0.388, tone: "accent", r: 3.2 },
            { x: 0.812, y: -0.611, tone: "crit", r: 3.2 },
            { x: 1.86, y: -0.618, tone: "crit", r: 3.2 },
            { x: 0.331, y: 1.044, tone: "accent", r: 3.2 },
            { x: 0.42, y: 0.327, tone: "accent", r: 3.2 },
            { x: 1.285, y: -0.377, tone: "crit", r: 3.2 },
            { x: 0.635, y: 0.708, tone: "accent", r: 3.2 },
            { x: -0.224, y: -0.313, tone: "crit", r: 3.2 },
            { x: 1.679, y: -0.345, tone: "crit", r: 3.2 },
            { x: 1.641, y: 0.038, tone: "crit", r: 3.2 },
            { x: -1.312, y: -0.192, tone: "accent", r: 3.2 },
            { x: 1.33, y: 0.054, tone: "crit", r: 3.2 },
            { x: 2.084, y: 0.087, tone: "crit", r: 3.2 },
            { x: -0.899, y: 0.508, tone: "accent", r: 3.2 },
            { x: 1.603, y: 0.269, tone: "crit", r: 3.2 },
            { x: -1.028, y: 0.791, tone: "accent", r: 3.2 },
            { x: -0.852, y: 0.433, tone: "accent", r: 3.2 },
            { x: 0.125, y: -0.39, tone: "crit", r: 3.2 },
            { x: -0.892, y: 0.932, tone: "accent", r: 3.2 },
            { x: 1.287, y: -0.879, tone: "accent", r: 3.2 },
            { x: 0.454, y: 0.755, tone: "accent", r: 3.2 },
            { x: -1.053, y: -0.428, tone: "accent", r: 3.2 },
            { x: -0.724, y: 0.918, tone: "accent", r: 3.2 },
            { x: -0.653, y: 0.878, tone: "accent", r: 3.2 },
            { x: -0.45, y: 0.162, tone: "accent", r: 3.2 },
            { x: -0.229, y: 1.048, tone: "accent", r: 3.2 },
            { x: 0.453, y: 0.766, tone: "accent", r: 3.2 },
            { x: 1.985, y: -0.652, tone: "crit", r: 3.2 },
            { x: -1.239, y: -0.394, tone: "accent", r: 3.2 },
            { x: 1.87, y: 0.432, tone: "crit", r: 3.2 },
            { x: 1.798, y: 0.129, tone: "crit", r: 3.2 },
            { x: 1.102, y: 0.349, tone: "accent", r: 3.2 },
            { x: -0.663, y: 0.336, tone: "crit", r: 3.2 },
            { x: -0.871, y: 0.576, tone: "accent", r: 3.2 },
            { x: -0.362, y: 1.104, tone: "accent", r: 3.2 },
            { x: 0.519, y: -0.487, tone: "crit", r: 3.2 },
            { x: 2.063, y: 0.286, tone: "crit", r: 3.2 },
            { x: -0.992, y: -0.039, tone: "accent", r: 3.2 },
            { x: 0.911, y: 0.662, tone: "accent", r: 3.2 },
            { x: 0.631, y: -0.676, tone: "crit", r: 3.2 },
            { x: -0.518, y: 0.318, tone: "accent", r: 3.2 },
            { x: 1.825, y: -0.079, tone: "crit", r: 3.2 },
            { x: -0.911, y: 0.277, tone: "accent", r: 3.2 },
            { x: 0.812, y: -0.618, tone: "crit", r: 3.2 },
            { x: -0.179, y: 0.764, tone: "accent", r: 3.2 },
            { x: 0.447, y: 0.07, tone: "crit", r: 3.2 },
            { x: 0.098, y: -0.139, tone: "crit", r: 3.2 },
            { x: 1.105, y: -0.862, tone: "crit", r: 3.2 },
            { x: 1.23, y: -0.153, tone: "crit", r: 3.2 },
            { x: -0.286, y: 0.932, tone: "accent", r: 3.2 },
            { x: 0.875, y: 0.682, tone: "accent", r: 3.2 },
            { x: -1.152, y: 0.53, tone: "accent", r: 3.2 },
            { x: 1.003, y: -1.136, tone: "crit", r: 3.2 },
            { x: 1.726, y: 0.229, tone: "accent", r: 3.2 },
            { x: -0.667, y: 0.904, tone: "accent", r: 3.2 },
            { x: 0.796, y: -0.551, tone: "crit", r: 3.2 },
            { x: 0.881, y: 0.397, tone: "accent", r: 3.2 },
            { x: 0.28, y: -0.295, tone: "crit", r: 3.2 },
            { x: 0.086, y: 0.359, tone: "accent", r: 3.2 },
            { x: 0.223, y: 1.224, tone: "accent", r: 3.2 },
            { x: 0.95, y: -0.802, tone: "crit", r: 3.2 },
            { x: 1.156, y: -0.379, tone: "crit", r: 3.2 },
            { x: 1.257, y: -0.318, tone: "crit", r: 3.2 },
            { x: -1.19, y: -0.146, tone: "accent", r: 3.2 },
            { x: 1.491, y: 0.322, tone: "accent", r: 3.2 },
            { x: -1.249, y: 0.801, tone: "accent", r: 3.2 },
            { x: -1.065, y: 0.641, tone: "accent", r: 3.2 },
            { x: -0.84, y: 0.132, tone: "accent", r: 3.2 },
            { x: -0.084, y: 0.401, tone: "crit", r: 3.2 },
            { x: 0.708, y: 0.778, tone: "accent", r: 3.2 },
            { x: 0.528, y: -0.866, tone: "crit", r: 3.2 },
            { x: 1.872, y: 0.016, tone: "crit", r: 3.2 },
            { x: 0.155, y: 0.703, tone: "crit", r: 3.2 },
            { x: 1.807, y: 0.148, tone: "crit", r: 3.2 },
            { x: 0.76, y: -0.026, tone: "accent", r: 3.2 },
            { x: 2.178, y: 0.241, tone: "crit", r: 3.2 },
            { x: -0.481, y: 0.835, tone: "accent", r: 3.2 },
            { x: 0.382, y: 0.599, tone: "crit", r: 3.2 },
            { x: -0.077, y: 0.179, tone: "crit", r: 3.2 },
            { x: 0.401, y: 0.48, tone: "accent", r: 3.2 },
            { x: -0.529, y: 0.031, tone: "crit", r: 3.2 },
            { x: 1.471, y: -0.55, tone: "crit", r: 3.2 },
            { x: 0.678, y: 0.286, tone: "accent", r: 3.2 },
            { x: 0.949, y: 0.156, tone: "accent", r: 3.2 },
            { x: -0.411, y: 0.803, tone: "accent", r: 3.2 },
            { x: -0.243, y: 0.31, tone: "crit", r: 3.2 },
            { x: 1.327, y: -0.361, tone: "accent", r: 3.2 },
            { x: 0.438, y: 1.018, tone: "accent", r: 3.2 },
            { x: -0.38, y: 1.181, tone: "accent", r: 3.2 },
            { x: 0.406, y: 0.206, tone: "crit", r: 3.2 },
            { x: 1.586, y: 0.12, tone: "crit", r: 3.2 },
            { x: -0.369, y: 0.246, tone: "crit", r: 3.2 },
            { x: 0.389, y: 0.447, tone: "accent", r: 3.2 },
            { x: 0.698, y: 0.952, tone: "accent", r: 3.2 },
            { x: -0.752, y: -0.509, tone: "accent", r: 3.2 },
            { x: -0.668, y: 0.704, tone: "accent", r: 3.2 },
            { x: -0.591, y: 0.924, tone: "accent", r: 3.2 },
            { x: 0.296, y: -0.134, tone: "crit", r: 3.2 },
            { x: 0.34, y: 0.938, tone: "accent", r: 3.2 },
            { x: 0.81, y: -0.48, tone: "crit", r: 3.2 },
            { x: 2.463, y: 0.679, tone: "crit", r: 3.2 },
            { x: -0.175, y: -0.115, tone: "crit", r: 3.2 },
            { x: 1.627, y: -0.918, tone: "crit", r: 3.2 },
            { x: 0.646, y: -0.652, tone: "crit", r: 3.2 },
            { x: 0.993, y: -0.545, tone: "crit", r: 3.2 },
            { x: 0.24, y: 0.634, tone: "accent", r: 3.2 },
            { x: 1.253, y: -0.007, tone: "crit", r: 3.2 },
            { x: 2.244, y: 0.314, tone: "crit", r: 3.2 },
            { x: 0.614, y: 0.397, tone: "accent", r: 3.2 },
            { x: 0.231, y: -0.156, tone: "crit", r: 3.2 },
            { x: 0.041, y: 1.079, tone: "accent", r: 3.2 }
          ],
          vars: "leaves 2   train accuracy 80.0%   held-out accuracy 80.8%",
          note: "**Depth 1: one question, one cut.** The tree searches every feature and every threshold and keeps the split that most reduces Gini impurity: x₂ ≤ 0.32. Every split a tree makes is parallel to an axis, so its regions are always rectangles. Train 80.0%, held-out 80.8%."
        },
        {
          label: "depth 2",
          regions: [
            {
              rings: [
                [[-1.625, -1.225], [-0.715, -1.225], [-0.715, -1.175], [-1.625, -1.175]],
                [[-1.625, -1.175], [-0.715, -1.175], [-0.715, -1.124], [-1.625, -1.124]],
                [[-1.625, -1.124], [-0.715, -1.124], [-0.715, -1.073], [-1.625, -1.073]],
                [[-1.625, -1.073], [-0.715, -1.073], [-0.715, -1.022], [-1.625, -1.022]],
                [[-1.625, -1.022], [-0.715, -1.022], [-0.715, -0.971], [-1.625, -0.971]],
                [[-1.625, -0.971], [-0.715, -0.971], [-0.715, -0.92], [-1.625, -0.92]],
                [[-1.625, -0.92], [-0.715, -0.92], [-0.715, -0.869], [-1.625, -0.869]],
                [[-1.625, -0.869], [-0.715, -0.869], [-0.715, -0.818], [-1.625, -0.818]],
                [[-1.625, -0.818], [-0.715, -0.818], [-0.715, -0.768], [-1.625, -0.768]],
                [[-1.625, -0.768], [-0.715, -0.768], [-0.715, -0.717], [-1.625, -0.717]],
                [[-1.625, -0.717], [-0.715, -0.717], [-0.715, -0.666], [-1.625, -0.666]],
                [[-1.625, -0.666], [-0.715, -0.666], [-0.715, -0.615], [-1.625, -0.615]],
                [[-1.625, -0.615], [-0.715, -0.615], [-0.715, -0.564], [-1.625, -0.564]],
                [[-1.625, -0.564], [-0.715, -0.564], [-0.715, -0.513], [-1.625, -0.513]],
                [[-1.625, -0.513], [-0.715, -0.513], [-0.715, -0.462], [-1.625, -0.462]],
                [[-1.625, -0.462], [-0.715, -0.462], [-0.715, -0.411], [-1.625, -0.411]],
                [[-1.625, -0.411], [-0.715, -0.411], [-0.715, -0.361], [-1.625, -0.361]],
                [[-1.625, -0.361], [-0.715, -0.361], [-0.715, -0.31], [-1.625, -0.31]],
                [[-1.625, -0.31], [-0.715, -0.31], [-0.715, -0.259], [-1.625, -0.259]],
                [[-1.625, -0.259], [-0.715, -0.259], [-0.715, -0.208], [-1.625, -0.208]],
                [[-1.625, -0.208], [-0.715, -0.208], [-0.715, -0.157], [-1.625, -0.157]],
                [[-1.625, -0.157], [-0.715, -0.157], [-0.715, -0.106], [-1.625, -0.106]],
                [[-1.625, -0.106], [-0.715, -0.106], [-0.715, -0.055], [-1.625, -0.055]],
                [[-1.625, -0.055], [-0.715, -0.055], [-0.715, -0.004], [-1.625, -0.004]],
                [[-1.625, -0.004], [-0.715, -0.004], [-0.715, 0.047], [-1.625, 0.047]],
                [[-1.625, 0.046], [-0.715, 0.046], [-0.715, 0.097], [-1.625, 0.097]],
                [[-1.625, 0.097], [-0.715, 0.097], [-0.715, 0.148], [-1.625, 0.148]],
                [[-1.625, 0.148], [-0.715, 0.148], [-0.715, 0.199], [-1.625, 0.199]],
                [[-1.625, 0.199], [-0.715, 0.199], [-0.715, 0.25], [-1.625, 0.25]],
                [[-1.625, 0.25], [-0.715, 0.25], [-0.715, 0.301], [-1.625, 0.301]],
                [[-1.625, 0.301], [1.664, 0.301], [1.664, 0.352], [-1.625, 0.352]],
                [[-1.625, 0.352], [1.664, 0.352], [1.664, 0.403], [-1.625, 0.403]],
                [[-1.625, 0.403], [1.664, 0.403], [1.664, 0.454], [-1.625, 0.454]],
                [[-1.625, 0.453], [1.664, 0.453], [1.664, 0.504], [-1.625, 0.504]],
                [[-1.625, 0.504], [1.664, 0.504], [1.664, 0.555], [-1.625, 0.555]],
                [[-1.625, 0.555], [1.664, 0.555], [1.664, 0.606], [-1.625, 0.606]],
                [[-1.625, 0.606], [1.664, 0.606], [1.664, 0.657], [-1.625, 0.657]],
                [[-1.625, 0.657], [1.664, 0.657], [1.664, 0.708], [-1.625, 0.708]],
                [[-1.625, 0.708], [1.664, 0.708], [1.664, 0.759], [-1.625, 0.759]],
                [[-1.625, 0.759], [1.664, 0.759], [1.664, 0.81], [-1.625, 0.81]],
                [[-1.625, 0.81], [1.664, 0.81], [1.664, 0.861], [-1.625, 0.861]],
                [[-1.625, 0.861], [1.664, 0.861], [1.664, 0.911], [-1.625, 0.911]],
                [[-1.625, 0.911], [1.664, 0.911], [1.664, 0.962], [-1.625, 0.962]],
                [[-1.625, 0.962], [1.664, 0.962], [1.664, 1.013], [-1.625, 1.013]],
                [[-1.625, 1.013], [1.664, 1.013], [1.664, 1.064], [-1.625, 1.064]],
                [[-1.625, 1.064], [1.664, 1.064], [1.664, 1.115], [-1.625, 1.115]],
                [[-1.625, 1.115], [1.664, 1.115], [1.664, 1.166], [-1.625, 1.166]],
                [[-1.625, 1.166], [1.664, 1.166], [1.664, 1.217], [-1.625, 1.217]],
                [[-1.625, 1.217], [1.664, 1.217], [1.664, 1.268], [-1.625, 1.268]],
                [[-1.625, 1.268], [1.664, 1.268], [1.664, 1.318], [-1.625, 1.318]],
                [[-1.625, 1.318], [1.664, 1.318], [1.664, 1.369], [-1.625, 1.369]],
                [[-1.625, 1.369], [1.664, 1.369], [1.664, 1.42], [-1.625, 1.42]],
                [[-1.625, 1.42], [1.664, 1.42], [1.664, 1.471], [-1.625, 1.471]],
                [[-1.625, 1.471], [1.664, 1.471], [1.664, 1.522], [-1.625, 1.522]],
                [[-1.625, 1.522], [1.664, 1.522], [1.664, 1.573], [-1.625, 1.573]],
                [[-1.625, 1.573], [1.664, 1.573], [1.664, 1.624], [-1.625, 1.624]],
                [[-1.625, 1.624], [1.664, 1.624], [1.664, 1.675], [-1.625, 1.675]],
                [[-1.625, 1.675], [1.664, 1.675], [1.664, 1.725], [-1.625, 1.725]]
              ],
              tone: "accent",
              opacity: 0.16
            },
            {
              rings: [
                [[-0.715, -1.225], [2.625, -1.225], [2.625, -1.175], [-0.715, -1.175]],
                [[-0.715, -1.175], [2.625, -1.175], [2.625, -1.124], [-0.715, -1.124]],
                [[-0.715, -1.124], [2.625, -1.124], [2.625, -1.073], [-0.715, -1.073]],
                [[-0.715, -1.073], [2.625, -1.073], [2.625, -1.022], [-0.715, -1.022]],
                [[-0.715, -1.022], [2.625, -1.022], [2.625, -0.971], [-0.715, -0.971]],
                [[-0.715, -0.971], [2.625, -0.971], [2.625, -0.92], [-0.715, -0.92]],
                [[-0.715, -0.92], [2.625, -0.92], [2.625, -0.869], [-0.715, -0.869]],
                [[-0.715, -0.869], [2.625, -0.869], [2.625, -0.818], [-0.715, -0.818]],
                [[-0.715, -0.818], [2.625, -0.818], [2.625, -0.768], [-0.715, -0.768]],
                [[-0.715, -0.768], [2.625, -0.768], [2.625, -0.717], [-0.715, -0.717]],
                [[-0.715, -0.717], [2.625, -0.717], [2.625, -0.666], [-0.715, -0.666]],
                [[-0.715, -0.666], [2.625, -0.666], [2.625, -0.615], [-0.715, -0.615]],
                [[-0.715, -0.615], [2.625, -0.615], [2.625, -0.564], [-0.715, -0.564]],
                [[-0.715, -0.564], [2.625, -0.564], [2.625, -0.513], [-0.715, -0.513]],
                [[-0.715, -0.513], [2.625, -0.513], [2.625, -0.462], [-0.715, -0.462]],
                [[-0.715, -0.462], [2.625, -0.462], [2.625, -0.411], [-0.715, -0.411]],
                [[-0.715, -0.411], [2.625, -0.411], [2.625, -0.361], [-0.715, -0.361]],
                [[-0.715, -0.361], [2.625, -0.361], [2.625, -0.31], [-0.715, -0.31]],
                [[-0.715, -0.31], [2.625, -0.31], [2.625, -0.259], [-0.715, -0.259]],
                [[-0.715, -0.259], [2.625, -0.259], [2.625, -0.208], [-0.715, -0.208]],
                [[-0.715, -0.208], [2.625, -0.208], [2.625, -0.157], [-0.715, -0.157]],
                [[-0.715, -0.157], [2.625, -0.157], [2.625, -0.106], [-0.715, -0.106]],
                [[-0.715, -0.106], [2.625, -0.106], [2.625, -0.055], [-0.715, -0.055]],
                [[-0.715, -0.055], [2.625, -0.055], [2.625, -0.004], [-0.715, -0.004]],
                [[-0.715, -0.004], [2.625, -0.004], [2.625, 0.047], [-0.715, 0.047]],
                [[-0.715, 0.046], [2.625, 0.046], [2.625, 0.097], [-0.715, 0.097]],
                [[-0.715, 0.097], [2.625, 0.097], [2.625, 0.148], [-0.715, 0.148]],
                [[-0.715, 0.148], [2.625, 0.148], [2.625, 0.199], [-0.715, 0.199]],
                [[-0.715, 0.199], [2.625, 0.199], [2.625, 0.25], [-0.715, 0.25]],
                [[-0.715, 0.25], [2.625, 0.25], [2.625, 0.301], [-0.715, 0.301]],
                [[1.664, 0.301], [2.625, 0.301], [2.625, 0.352], [1.664, 0.352]],
                [[1.664, 0.352], [2.625, 0.352], [2.625, 0.403], [1.664, 0.403]],
                [[1.664, 0.403], [2.625, 0.403], [2.625, 0.454], [1.664, 0.454]],
                [[1.664, 0.453], [2.625, 0.453], [2.625, 0.504], [1.664, 0.504]],
                [[1.664, 0.504], [2.625, 0.504], [2.625, 0.555], [1.664, 0.555]],
                [[1.664, 0.555], [2.625, 0.555], [2.625, 0.606], [1.664, 0.606]],
                [[1.664, 0.606], [2.625, 0.606], [2.625, 0.657], [1.664, 0.657]],
                [[1.664, 0.657], [2.625, 0.657], [2.625, 0.708], [1.664, 0.708]],
                [[1.664, 0.708], [2.625, 0.708], [2.625, 0.759], [1.664, 0.759]],
                [[1.664, 0.759], [2.625, 0.759], [2.625, 0.81], [1.664, 0.81]],
                [[1.664, 0.81], [2.625, 0.81], [2.625, 0.861], [1.664, 0.861]],
                [[1.664, 0.861], [2.625, 0.861], [2.625, 0.911], [1.664, 0.911]],
                [[1.664, 0.911], [2.625, 0.911], [2.625, 0.962], [1.664, 0.962]],
                [[1.664, 0.962], [2.625, 0.962], [2.625, 1.013], [1.664, 1.013]],
                [[1.664, 1.013], [2.625, 1.013], [2.625, 1.064], [1.664, 1.064]],
                [[1.664, 1.064], [2.625, 1.064], [2.625, 1.115], [1.664, 1.115]],
                [[1.664, 1.115], [2.625, 1.115], [2.625, 1.166], [1.664, 1.166]],
                [[1.664, 1.166], [2.625, 1.166], [2.625, 1.217], [1.664, 1.217]],
                [[1.664, 1.217], [2.625, 1.217], [2.625, 1.268], [1.664, 1.268]],
                [[1.664, 1.268], [2.625, 1.268], [2.625, 1.318], [1.664, 1.318]],
                [[1.664, 1.318], [2.625, 1.318], [2.625, 1.369], [1.664, 1.369]],
                [[1.664, 1.369], [2.625, 1.369], [2.625, 1.42], [1.664, 1.42]],
                [[1.664, 1.42], [2.625, 1.42], [2.625, 1.471], [1.664, 1.471]],
                [[1.664, 1.471], [2.625, 1.471], [2.625, 1.522], [1.664, 1.522]],
                [[1.664, 1.522], [2.625, 1.522], [2.625, 1.573], [1.664, 1.573]],
                [[1.664, 1.573], [2.625, 1.573], [2.625, 1.624], [1.664, 1.624]],
                [[1.664, 1.624], [2.625, 1.624], [2.625, 1.675], [1.664, 1.675]],
                [[1.664, 1.675], [2.625, 1.675], [2.625, 1.725], [1.664, 1.725]]
              ],
              tone: "crit",
              opacity: 0.16
            }
          ],
          points: [
            { x: 1.254, y: 0.112, tone: "accent", r: 3.2 },
            { x: 1.852, y: 0.527, tone: "crit", r: 3.2 },
            { x: -0.27, y: 1.454, tone: "accent", r: 3.2 },
            { x: 0.93, y: 1.113, tone: "accent", r: 3.2 },
            { x: 0.263, y: -0.174, tone: "crit", r: 3.2 },
            { x: 1.939, y: 0.567, tone: "crit", r: 3.2 },
            { x: -0.535, y: 0.43, tone: "accent", r: 3.2 },
            { x: -0.689, y: -0.108, tone: "crit", r: 3.2 },
            { x: 0.656, y: 0.019, tone: "crit", r: 3.2 },
            { x: 1.153, y: -0.008, tone: "accent", r: 3.2 },
            { x: -0.178, y: 0.836, tone: "accent", r: 3.2 },
            { x: -0.316, y: 0.503, tone: "crit", r: 3.2 },
            { x: 2.095, y: 0.018, tone: "crit", r: 3.2 },
            { x: 0.772, y: 0.532, tone: "accent", r: 3.2 },
            { x: 0.597, y: 0.865, tone: "accent", r: 3.2 },
            { x: 0.222, y: 0.934, tone: "accent", r: 3.2 },
            { x: 0.17, y: -0.632, tone: "crit", r: 3.2 },
            { x: 0.379, y: -0.332, tone: "crit", r: 3.2 },
            { x: 1.904, y: 0.117, tone: "crit", r: 3.2 },
            { x: 0.257, y: 0.435, tone: "crit", r: 3.2 },
            { x: 0.829, y: -0.223, tone: "crit", r: 3.2 },
            { x: 1.163, y: -0.716, tone: "crit", r: 3.2 },
            { x: 0.223, y: -0.118, tone: "crit", r: 3.2 },
            { x: -0.443, y: 0.561, tone: "accent", r: 3.2 },
            { x: 1.449, y: -0.179, tone: "accent", r: 3.2 },
            { x: 0.094, y: 0.694, tone: "accent", r: 3.2 },
            { x: -0.725, y: 0.15, tone: "crit", r: 3.2 },
            { x: 1.547, y: -1.053, tone: "crit", r: 3.2 },
            { x: 2.076, y: -0.104, tone: "crit", r: 3.2 },
            { x: 0.587, y: 1.29, tone: "accent", r: 3.2 },
            { x: 1.589, y: -0.654, tone: "crit", r: 3.2 },
            { x: -0.625, y: 0.949, tone: "accent", r: 3.2 },
            { x: 0.29, y: 1.011, tone: "accent", r: 3.2 },
            { x: -0.107, y: 0.657, tone: "crit", r: 3.2 },
            { x: 1.672, y: 0.092, tone: "crit", r: 3.2 },
            { x: -0.666, y: 0.593, tone: "accent", r: 3.2 },
            { x: 0.033, y: 0.982, tone: "crit", r: 3.2 },
            { x: -0.69, y: 1.018, tone: "accent", r: 3.2 },
            { x: 1.969, y: -0.251, tone: "crit", r: 3.2 },
            { x: -0.649, y: 0.388, tone: "accent", r: 3.2 },
            { x: 0.812, y: -0.611, tone: "crit", r: 3.2 },
            { x: 1.86, y: -0.618, tone: "crit", r: 3.2 },
            { x: 0.331, y: 1.044, tone: "accent", r: 3.2 },
            { x: 0.42, y: 0.327, tone: "accent", r: 3.2 },
            { x: 1.285, y: -0.377, tone: "crit", r: 3.2 },
            { x: 0.635, y: 0.708, tone: "accent", r: 3.2 },
            { x: -0.224, y: -0.313, tone: "crit", r: 3.2 },
            { x: 1.679, y: -0.345, tone: "crit", r: 3.2 },
            { x: 1.641, y: 0.038, tone: "crit", r: 3.2 },
            { x: -1.312, y: -0.192, tone: "accent", r: 3.2 },
            { x: 1.33, y: 0.054, tone: "crit", r: 3.2 },
            { x: 2.084, y: 0.087, tone: "crit", r: 3.2 },
            { x: -0.899, y: 0.508, tone: "accent", r: 3.2 },
            { x: 1.603, y: 0.269, tone: "crit", r: 3.2 },
            { x: -1.028, y: 0.791, tone: "accent", r: 3.2 },
            { x: -0.852, y: 0.433, tone: "accent", r: 3.2 },
            { x: 0.125, y: -0.39, tone: "crit", r: 3.2 },
            { x: -0.892, y: 0.932, tone: "accent", r: 3.2 },
            { x: 1.287, y: -0.879, tone: "accent", r: 3.2 },
            { x: 0.454, y: 0.755, tone: "accent", r: 3.2 },
            { x: -1.053, y: -0.428, tone: "accent", r: 3.2 },
            { x: -0.724, y: 0.918, tone: "accent", r: 3.2 },
            { x: -0.653, y: 0.878, tone: "accent", r: 3.2 },
            { x: -0.45, y: 0.162, tone: "accent", r: 3.2 },
            { x: -0.229, y: 1.048, tone: "accent", r: 3.2 },
            { x: 0.453, y: 0.766, tone: "accent", r: 3.2 },
            { x: 1.985, y: -0.652, tone: "crit", r: 3.2 },
            { x: -1.239, y: -0.394, tone: "accent", r: 3.2 },
            { x: 1.87, y: 0.432, tone: "crit", r: 3.2 },
            { x: 1.798, y: 0.129, tone: "crit", r: 3.2 },
            { x: 1.102, y: 0.349, tone: "accent", r: 3.2 },
            { x: -0.663, y: 0.336, tone: "crit", r: 3.2 },
            { x: -0.871, y: 0.576, tone: "accent", r: 3.2 },
            { x: -0.362, y: 1.104, tone: "accent", r: 3.2 },
            { x: 0.519, y: -0.487, tone: "crit", r: 3.2 },
            { x: 2.063, y: 0.286, tone: "crit", r: 3.2 },
            { x: -0.992, y: -0.039, tone: "accent", r: 3.2 },
            { x: 0.911, y: 0.662, tone: "accent", r: 3.2 },
            { x: 0.631, y: -0.676, tone: "crit", r: 3.2 },
            { x: -0.518, y: 0.318, tone: "accent", r: 3.2 },
            { x: 1.825, y: -0.079, tone: "crit", r: 3.2 },
            { x: -0.911, y: 0.277, tone: "accent", r: 3.2 },
            { x: 0.812, y: -0.618, tone: "crit", r: 3.2 },
            { x: -0.179, y: 0.764, tone: "accent", r: 3.2 },
            { x: 0.447, y: 0.07, tone: "crit", r: 3.2 },
            { x: 0.098, y: -0.139, tone: "crit", r: 3.2 },
            { x: 1.105, y: -0.862, tone: "crit", r: 3.2 },
            { x: 1.23, y: -0.153, tone: "crit", r: 3.2 },
            { x: -0.286, y: 0.932, tone: "accent", r: 3.2 },
            { x: 0.875, y: 0.682, tone: "accent", r: 3.2 },
            { x: -1.152, y: 0.53, tone: "accent", r: 3.2 },
            { x: 1.003, y: -1.136, tone: "crit", r: 3.2 },
            { x: 1.726, y: 0.229, tone: "accent", r: 3.2 },
            { x: -0.667, y: 0.904, tone: "accent", r: 3.2 },
            { x: 0.796, y: -0.551, tone: "crit", r: 3.2 },
            { x: 0.881, y: 0.397, tone: "accent", r: 3.2 },
            { x: 0.28, y: -0.295, tone: "crit", r: 3.2 },
            { x: 0.086, y: 0.359, tone: "accent", r: 3.2 },
            { x: 0.223, y: 1.224, tone: "accent", r: 3.2 },
            { x: 0.95, y: -0.802, tone: "crit", r: 3.2 },
            { x: 1.156, y: -0.379, tone: "crit", r: 3.2 },
            { x: 1.257, y: -0.318, tone: "crit", r: 3.2 },
            { x: -1.19, y: -0.146, tone: "accent", r: 3.2 },
            { x: 1.491, y: 0.322, tone: "accent", r: 3.2 },
            { x: -1.249, y: 0.801, tone: "accent", r: 3.2 },
            { x: -1.065, y: 0.641, tone: "accent", r: 3.2 },
            { x: -0.84, y: 0.132, tone: "accent", r: 3.2 },
            { x: -0.084, y: 0.401, tone: "crit", r: 3.2 },
            { x: 0.708, y: 0.778, tone: "accent", r: 3.2 },
            { x: 0.528, y: -0.866, tone: "crit", r: 3.2 },
            { x: 1.872, y: 0.016, tone: "crit", r: 3.2 },
            { x: 0.155, y: 0.703, tone: "crit", r: 3.2 },
            { x: 1.807, y: 0.148, tone: "crit", r: 3.2 },
            { x: 0.76, y: -0.026, tone: "accent", r: 3.2 },
            { x: 2.178, y: 0.241, tone: "crit", r: 3.2 },
            { x: -0.481, y: 0.835, tone: "accent", r: 3.2 },
            { x: 0.382, y: 0.599, tone: "crit", r: 3.2 },
            { x: -0.077, y: 0.179, tone: "crit", r: 3.2 },
            { x: 0.401, y: 0.48, tone: "accent", r: 3.2 },
            { x: -0.529, y: 0.031, tone: "crit", r: 3.2 },
            { x: 1.471, y: -0.55, tone: "crit", r: 3.2 },
            { x: 0.678, y: 0.286, tone: "accent", r: 3.2 },
            { x: 0.949, y: 0.156, tone: "accent", r: 3.2 },
            { x: -0.411, y: 0.803, tone: "accent", r: 3.2 },
            { x: -0.243, y: 0.31, tone: "crit", r: 3.2 },
            { x: 1.327, y: -0.361, tone: "accent", r: 3.2 },
            { x: 0.438, y: 1.018, tone: "accent", r: 3.2 },
            { x: -0.38, y: 1.181, tone: "accent", r: 3.2 },
            { x: 0.406, y: 0.206, tone: "crit", r: 3.2 },
            { x: 1.586, y: 0.12, tone: "crit", r: 3.2 },
            { x: -0.369, y: 0.246, tone: "crit", r: 3.2 },
            { x: 0.389, y: 0.447, tone: "accent", r: 3.2 },
            { x: 0.698, y: 0.952, tone: "accent", r: 3.2 },
            { x: -0.752, y: -0.509, tone: "accent", r: 3.2 },
            { x: -0.668, y: 0.704, tone: "accent", r: 3.2 },
            { x: -0.591, y: 0.924, tone: "accent", r: 3.2 },
            { x: 0.296, y: -0.134, tone: "crit", r: 3.2 },
            { x: 0.34, y: 0.938, tone: "accent", r: 3.2 },
            { x: 0.81, y: -0.48, tone: "crit", r: 3.2 },
            { x: 2.463, y: 0.679, tone: "crit", r: 3.2 },
            { x: -0.175, y: -0.115, tone: "crit", r: 3.2 },
            { x: 1.627, y: -0.918, tone: "crit", r: 3.2 },
            { x: 0.646, y: -0.652, tone: "crit", r: 3.2 },
            { x: 0.993, y: -0.545, tone: "crit", r: 3.2 },
            { x: 0.24, y: 0.634, tone: "accent", r: 3.2 },
            { x: 1.253, y: -0.007, tone: "crit", r: 3.2 },
            { x: 2.244, y: 0.314, tone: "crit", r: 3.2 },
            { x: 0.614, y: 0.397, tone: "accent", r: 3.2 },
            { x: 0.231, y: -0.156, tone: "crit", r: 3.2 },
            { x: 0.041, y: 1.079, tone: "accent", r: 3.2 }
          ],
          vars: "leaves 4   train accuracy 88.0%   held-out accuracy 89.6%",
          note: "**Depth 2: each half is split again,** giving 4 rectangles. The tree is already following the rough shape of the moons. Train 88.0%, held-out 89.6%."
        },
        {
          label: "depth 4",
          regions: [
            {
              rings: [
                [[-1.625, -1.225], [-0.715, -1.225], [-0.715, -1.175], [-1.625, -1.175]],
                [[-1.625, -1.175], [-0.715, -1.175], [-0.715, -1.124], [-1.625, -1.124]],
                [[-1.625, -1.124], [-0.715, -1.124], [-0.715, -1.073], [-1.625, -1.073]],
                [[-1.625, -1.073], [-0.715, -1.073], [-0.715, -1.022], [-1.625, -1.022]],
                [[-1.625, -1.022], [-0.715, -1.022], [-0.715, -0.971], [-1.625, -0.971]],
                [[-1.625, -0.971], [-0.715, -0.971], [-0.715, -0.92], [-1.625, -0.92]],
                [[-1.625, -0.92], [-0.715, -0.92], [-0.715, -0.869], [-1.625, -0.869]],
                [[-1.625, -0.869], [-0.715, -0.869], [-0.715, -0.818], [-1.625, -0.818]],
                [[-1.625, -0.818], [-0.715, -0.818], [-0.715, -0.768], [-1.625, -0.768]],
                [[-1.625, -0.768], [-0.715, -0.768], [-0.715, -0.717], [-1.625, -0.717]],
                [[-1.625, -0.717], [-0.715, -0.717], [-0.715, -0.666], [-1.625, -0.666]],
                [[-1.625, -0.666], [-0.715, -0.666], [-0.715, -0.615], [-1.625, -0.615]],
                [[-1.625, -0.615], [-0.715, -0.615], [-0.715, -0.564], [-1.625, -0.564]],
                [[-1.625, -0.564], [-0.715, -0.564], [-0.715, -0.513], [-1.625, -0.513]],
                [[-1.625, -0.513], [-0.715, -0.513], [-0.715, -0.462], [-1.625, -0.462]],
                [[-1.625, -0.462], [-0.715, -0.462], [-0.715, -0.411], [-1.625, -0.411]],
                [[-1.625, -0.411], [-0.715, -0.411], [-0.715, -0.361], [-1.625, -0.361]],
                [[-1.625, -0.361], [-0.715, -0.361], [-0.715, -0.31], [-1.625, -0.31]],
                [[-1.625, -0.31], [-0.715, -0.31], [-0.715, -0.259], [-1.625, -0.259]],
                [[-1.625, -0.259], [-0.715, -0.259], [-0.715, -0.208], [-1.625, -0.208]],
                [[-1.625, -0.208], [-0.715, -0.208], [-0.715, -0.157], [-1.625, -0.157]],
                [[-1.625, -0.157], [-0.715, -0.157], [-0.715, -0.106], [-1.625, -0.106]],
                [[-1.625, -0.106], [-0.715, -0.106], [-0.715, -0.055], [-1.625, -0.055]],
                [[-1.625, -0.055], [-0.715, -0.055], [-0.715, -0.004], [-1.625, -0.004]],
                [[-1.625, -0.004], [-0.715, -0.004], [-0.715, 0.047], [-1.625, 0.047]],
                [[-1.625, 0.046], [-0.715, 0.046], [-0.715, 0.097], [-1.625, 0.097]],
                [[-1.625, 0.097], [-0.715, 0.097], [-0.715, 0.148], [-1.625, 0.148]],
                [[-1.625, 0.148], [-0.715, 0.148], [-0.715, 0.199], [-1.625, 0.199]],
                [[-1.625, 0.199], [-0.715, 0.199], [-0.715, 0.25], [-1.625, 0.25]],
                [[-1.625, 0.25], [-0.715, 0.25], [-0.715, 0.301], [-1.625, 0.301]],
                [[-1.625, 0.301], [1.664, 0.301], [1.664, 0.352], [-1.625, 0.352]],
                [[-1.625, 0.352], [1.664, 0.352], [1.664, 0.403], [-1.625, 0.403]],
                [[-1.625, 0.403], [1.664, 0.403], [1.664, 0.454], [-1.625, 0.454]],
                [[-1.625, 0.453], [1.664, 0.453], [1.664, 0.504], [-1.625, 0.504]],
                [[-1.625, 0.504], [1.664, 0.504], [1.664, 0.555], [-1.625, 0.555]],
                [[-1.625, 0.555], [1.664, 0.555], [1.664, 0.606], [-1.625, 0.606]],
                [[-1.625, 0.606], [1.664, 0.606], [1.664, 0.657], [-1.625, 0.657]],
                [[-1.625, 0.657], [1.664, 0.657], [1.664, 0.708], [-1.625, 0.708]],
                [[-1.625, 0.708], [1.664, 0.708], [1.664, 0.759], [-1.625, 0.759]],
                [[-1.625, 0.759], [1.664, 0.759], [1.664, 0.81], [-1.625, 0.81]],
                [[-1.625, 0.81], [1.664, 0.81], [1.664, 0.861], [-1.625, 0.861]],
                [[-1.625, 0.861], [1.664, 0.861], [1.664, 0.911], [-1.625, 0.911]],
                [[-1.625, 0.911], [1.664, 0.911], [1.664, 0.962], [-1.625, 0.962]],
                [[-1.625, 0.962], [1.664, 0.962], [1.664, 1.013], [-1.625, 1.013]],
                [[-1.625, 1.013], [1.664, 1.013], [1.664, 1.064], [-1.625, 1.064]],
                [[-1.625, 1.064], [1.664, 1.064], [1.664, 1.115], [-1.625, 1.115]],
                [[-1.625, 1.115], [1.664, 1.115], [1.664, 1.166], [-1.625, 1.166]],
                [[-1.625, 1.166], [1.664, 1.166], [1.664, 1.217], [-1.625, 1.217]],
                [[-1.625, 1.217], [1.664, 1.217], [1.664, 1.268], [-1.625, 1.268]],
                [[-1.625, 1.268], [1.664, 1.268], [1.664, 1.318], [-1.625, 1.318]],
                [[-1.625, 1.318], [1.664, 1.318], [1.664, 1.369], [-1.625, 1.369]],
                [[-1.625, 1.369], [1.664, 1.369], [1.664, 1.42], [-1.625, 1.42]],
                [[-1.625, 1.42], [1.664, 1.42], [1.664, 1.471], [-1.625, 1.471]],
                [[-1.625, 1.471], [1.664, 1.471], [1.664, 1.522], [-1.625, 1.522]],
                [[-1.625, 1.522], [1.664, 1.522], [1.664, 1.573], [-1.625, 1.573]],
                [[-1.625, 1.573], [1.664, 1.573], [1.664, 1.624], [-1.625, 1.624]],
                [[-1.625, 1.624], [1.664, 1.624], [1.664, 1.675], [-1.625, 1.675]],
                [[-1.625, 1.675], [1.664, 1.675], [1.664, 1.725], [-1.625, 1.725]]
              ],
              tone: "accent",
              opacity: 0.16
            },
            {
              rings: [
                [[-0.715, -1.225], [2.625, -1.225], [2.625, -1.175], [-0.715, -1.175]],
                [[-0.715, -1.175], [2.625, -1.175], [2.625, -1.124], [-0.715, -1.124]],
                [[-0.715, -1.124], [2.625, -1.124], [2.625, -1.073], [-0.715, -1.073]],
                [[-0.715, -1.073], [2.625, -1.073], [2.625, -1.022], [-0.715, -1.022]],
                [[-0.715, -1.022], [2.625, -1.022], [2.625, -0.971], [-0.715, -0.971]],
                [[-0.715, -0.971], [2.625, -0.971], [2.625, -0.92], [-0.715, -0.92]],
                [[-0.715, -0.92], [2.625, -0.92], [2.625, -0.869], [-0.715, -0.869]],
                [[-0.715, -0.869], [2.625, -0.869], [2.625, -0.818], [-0.715, -0.818]],
                [[-0.715, -0.818], [2.625, -0.818], [2.625, -0.768], [-0.715, -0.768]],
                [[-0.715, -0.768], [2.625, -0.768], [2.625, -0.717], [-0.715, -0.717]],
                [[-0.715, -0.717], [2.625, -0.717], [2.625, -0.666], [-0.715, -0.666]],
                [[-0.715, -0.666], [2.625, -0.666], [2.625, -0.615], [-0.715, -0.615]],
                [[-0.715, -0.615], [2.625, -0.615], [2.625, -0.564], [-0.715, -0.564]],
                [[-0.715, -0.564], [2.625, -0.564], [2.625, -0.513], [-0.715, -0.513]],
                [[-0.715, -0.513], [2.625, -0.513], [2.625, -0.462], [-0.715, -0.462]],
                [[-0.715, -0.462], [2.625, -0.462], [2.625, -0.411], [-0.715, -0.411]],
                [[-0.715, -0.411], [2.625, -0.411], [2.625, -0.361], [-0.715, -0.361]],
                [[-0.715, -0.361], [2.625, -0.361], [2.625, -0.31], [-0.715, -0.31]],
                [[-0.715, -0.31], [2.625, -0.31], [2.625, -0.259], [-0.715, -0.259]],
                [[-0.715, -0.259], [2.625, -0.259], [2.625, -0.208], [-0.715, -0.208]],
                [[-0.715, -0.208], [2.625, -0.208], [2.625, -0.157], [-0.715, -0.157]],
                [[-0.715, -0.157], [2.625, -0.157], [2.625, -0.106], [-0.715, -0.106]],
                [[-0.715, -0.106], [2.625, -0.106], [2.625, -0.055], [-0.715, -0.055]],
                [[-0.715, -0.055], [2.625, -0.055], [2.625, -0.004], [-0.715, -0.004]],
                [[-0.715, -0.004], [2.625, -0.004], [2.625, 0.047], [-0.715, 0.047]],
                [[-0.715, 0.046], [2.625, 0.046], [2.625, 0.097], [-0.715, 0.097]],
                [[-0.715, 0.097], [2.625, 0.097], [2.625, 0.148], [-0.715, 0.148]],
                [[-0.715, 0.148], [2.625, 0.148], [2.625, 0.199], [-0.715, 0.199]],
                [[-0.715, 0.199], [2.625, 0.199], [2.625, 0.25], [-0.715, 0.25]],
                [[-0.715, 0.25], [2.625, 0.25], [2.625, 0.301], [-0.715, 0.301]],
                [[1.664, 0.301], [2.625, 0.301], [2.625, 0.352], [1.664, 0.352]],
                [[1.664, 0.352], [2.625, 0.352], [2.625, 0.403], [1.664, 0.403]],
                [[1.664, 0.403], [2.625, 0.403], [2.625, 0.454], [1.664, 0.454]],
                [[1.664, 0.453], [2.625, 0.453], [2.625, 0.504], [1.664, 0.504]],
                [[1.664, 0.504], [2.625, 0.504], [2.625, 0.555], [1.664, 0.555]],
                [[1.664, 0.555], [2.625, 0.555], [2.625, 0.606], [1.664, 0.606]],
                [[1.664, 0.606], [2.625, 0.606], [2.625, 0.657], [1.664, 0.657]],
                [[1.664, 0.657], [2.625, 0.657], [2.625, 0.708], [1.664, 0.708]],
                [[1.664, 0.708], [2.625, 0.708], [2.625, 0.759], [1.664, 0.759]],
                [[1.664, 0.759], [2.625, 0.759], [2.625, 0.81], [1.664, 0.81]],
                [[1.664, 0.81], [2.625, 0.81], [2.625, 0.861], [1.664, 0.861]],
                [[1.664, 0.861], [2.625, 0.861], [2.625, 0.911], [1.664, 0.911]],
                [[1.664, 0.911], [2.625, 0.911], [2.625, 0.962], [1.664, 0.962]],
                [[1.664, 0.962], [2.625, 0.962], [2.625, 1.013], [1.664, 1.013]],
                [[1.664, 1.013], [2.625, 1.013], [2.625, 1.064], [1.664, 1.064]],
                [[1.664, 1.064], [2.625, 1.064], [2.625, 1.115], [1.664, 1.115]],
                [[1.664, 1.115], [2.625, 1.115], [2.625, 1.166], [1.664, 1.166]],
                [[1.664, 1.166], [2.625, 1.166], [2.625, 1.217], [1.664, 1.217]],
                [[1.664, 1.217], [2.625, 1.217], [2.625, 1.268], [1.664, 1.268]],
                [[1.664, 1.268], [2.625, 1.268], [2.625, 1.318], [1.664, 1.318]],
                [[1.664, 1.318], [2.625, 1.318], [2.625, 1.369], [1.664, 1.369]],
                [[1.664, 1.369], [2.625, 1.369], [2.625, 1.42], [1.664, 1.42]],
                [[1.664, 1.42], [2.625, 1.42], [2.625, 1.471], [1.664, 1.471]],
                [[1.664, 1.471], [2.625, 1.471], [2.625, 1.522], [1.664, 1.522]],
                [[1.664, 1.522], [2.625, 1.522], [2.625, 1.573], [1.664, 1.573]],
                [[1.664, 1.573], [2.625, 1.573], [2.625, 1.624], [1.664, 1.624]],
                [[1.664, 1.624], [2.625, 1.624], [2.625, 1.675], [1.664, 1.675]],
                [[1.664, 1.675], [2.625, 1.675], [2.625, 1.725], [1.664, 1.725]]
              ],
              tone: "crit",
              opacity: 0.16
            }
          ],
          points: [
            { x: 1.254, y: 0.112, tone: "accent", r: 3.2 },
            { x: 1.852, y: 0.527, tone: "crit", r: 3.2 },
            { x: -0.27, y: 1.454, tone: "accent", r: 3.2 },
            { x: 0.93, y: 1.113, tone: "accent", r: 3.2 },
            { x: 0.263, y: -0.174, tone: "crit", r: 3.2 },
            { x: 1.939, y: 0.567, tone: "crit", r: 3.2 },
            { x: -0.535, y: 0.43, tone: "accent", r: 3.2 },
            { x: -0.689, y: -0.108, tone: "crit", r: 3.2 },
            { x: 0.656, y: 0.019, tone: "crit", r: 3.2 },
            { x: 1.153, y: -0.008, tone: "accent", r: 3.2 },
            { x: -0.178, y: 0.836, tone: "accent", r: 3.2 },
            { x: -0.316, y: 0.503, tone: "crit", r: 3.2 },
            { x: 2.095, y: 0.018, tone: "crit", r: 3.2 },
            { x: 0.772, y: 0.532, tone: "accent", r: 3.2 },
            { x: 0.597, y: 0.865, tone: "accent", r: 3.2 },
            { x: 0.222, y: 0.934, tone: "accent", r: 3.2 },
            { x: 0.17, y: -0.632, tone: "crit", r: 3.2 },
            { x: 0.379, y: -0.332, tone: "crit", r: 3.2 },
            { x: 1.904, y: 0.117, tone: "crit", r: 3.2 },
            { x: 0.257, y: 0.435, tone: "crit", r: 3.2 },
            { x: 0.829, y: -0.223, tone: "crit", r: 3.2 },
            { x: 1.163, y: -0.716, tone: "crit", r: 3.2 },
            { x: 0.223, y: -0.118, tone: "crit", r: 3.2 },
            { x: -0.443, y: 0.561, tone: "accent", r: 3.2 },
            { x: 1.449, y: -0.179, tone: "accent", r: 3.2 },
            { x: 0.094, y: 0.694, tone: "accent", r: 3.2 },
            { x: -0.725, y: 0.15, tone: "crit", r: 3.2 },
            { x: 1.547, y: -1.053, tone: "crit", r: 3.2 },
            { x: 2.076, y: -0.104, tone: "crit", r: 3.2 },
            { x: 0.587, y: 1.29, tone: "accent", r: 3.2 },
            { x: 1.589, y: -0.654, tone: "crit", r: 3.2 },
            { x: -0.625, y: 0.949, tone: "accent", r: 3.2 },
            { x: 0.29, y: 1.011, tone: "accent", r: 3.2 },
            { x: -0.107, y: 0.657, tone: "crit", r: 3.2 },
            { x: 1.672, y: 0.092, tone: "crit", r: 3.2 },
            { x: -0.666, y: 0.593, tone: "accent", r: 3.2 },
            { x: 0.033, y: 0.982, tone: "crit", r: 3.2 },
            { x: -0.69, y: 1.018, tone: "accent", r: 3.2 },
            { x: 1.969, y: -0.251, tone: "crit", r: 3.2 },
            { x: -0.649, y: 0.388, tone: "accent", r: 3.2 },
            { x: 0.812, y: -0.611, tone: "crit", r: 3.2 },
            { x: 1.86, y: -0.618, tone: "crit", r: 3.2 },
            { x: 0.331, y: 1.044, tone: "accent", r: 3.2 },
            { x: 0.42, y: 0.327, tone: "accent", r: 3.2 },
            { x: 1.285, y: -0.377, tone: "crit", r: 3.2 },
            { x: 0.635, y: 0.708, tone: "accent", r: 3.2 },
            { x: -0.224, y: -0.313, tone: "crit", r: 3.2 },
            { x: 1.679, y: -0.345, tone: "crit", r: 3.2 },
            { x: 1.641, y: 0.038, tone: "crit", r: 3.2 },
            { x: -1.312, y: -0.192, tone: "accent", r: 3.2 },
            { x: 1.33, y: 0.054, tone: "crit", r: 3.2 },
            { x: 2.084, y: 0.087, tone: "crit", r: 3.2 },
            { x: -0.899, y: 0.508, tone: "accent", r: 3.2 },
            { x: 1.603, y: 0.269, tone: "crit", r: 3.2 },
            { x: -1.028, y: 0.791, tone: "accent", r: 3.2 },
            { x: -0.852, y: 0.433, tone: "accent", r: 3.2 },
            { x: 0.125, y: -0.39, tone: "crit", r: 3.2 },
            { x: -0.892, y: 0.932, tone: "accent", r: 3.2 },
            { x: 1.287, y: -0.879, tone: "accent", r: 3.2 },
            { x: 0.454, y: 0.755, tone: "accent", r: 3.2 },
            { x: -1.053, y: -0.428, tone: "accent", r: 3.2 },
            { x: -0.724, y: 0.918, tone: "accent", r: 3.2 },
            { x: -0.653, y: 0.878, tone: "accent", r: 3.2 },
            { x: -0.45, y: 0.162, tone: "accent", r: 3.2 },
            { x: -0.229, y: 1.048, tone: "accent", r: 3.2 },
            { x: 0.453, y: 0.766, tone: "accent", r: 3.2 },
            { x: 1.985, y: -0.652, tone: "crit", r: 3.2 },
            { x: -1.239, y: -0.394, tone: "accent", r: 3.2 },
            { x: 1.87, y: 0.432, tone: "crit", r: 3.2 },
            { x: 1.798, y: 0.129, tone: "crit", r: 3.2 },
            { x: 1.102, y: 0.349, tone: "accent", r: 3.2 },
            { x: -0.663, y: 0.336, tone: "crit", r: 3.2 },
            { x: -0.871, y: 0.576, tone: "accent", r: 3.2 },
            { x: -0.362, y: 1.104, tone: "accent", r: 3.2 },
            { x: 0.519, y: -0.487, tone: "crit", r: 3.2 },
            { x: 2.063, y: 0.286, tone: "crit", r: 3.2 },
            { x: -0.992, y: -0.039, tone: "accent", r: 3.2 },
            { x: 0.911, y: 0.662, tone: "accent", r: 3.2 },
            { x: 0.631, y: -0.676, tone: "crit", r: 3.2 },
            { x: -0.518, y: 0.318, tone: "accent", r: 3.2 },
            { x: 1.825, y: -0.079, tone: "crit", r: 3.2 },
            { x: -0.911, y: 0.277, tone: "accent", r: 3.2 },
            { x: 0.812, y: -0.618, tone: "crit", r: 3.2 },
            { x: -0.179, y: 0.764, tone: "accent", r: 3.2 },
            { x: 0.447, y: 0.07, tone: "crit", r: 3.2 },
            { x: 0.098, y: -0.139, tone: "crit", r: 3.2 },
            { x: 1.105, y: -0.862, tone: "crit", r: 3.2 },
            { x: 1.23, y: -0.153, tone: "crit", r: 3.2 },
            { x: -0.286, y: 0.932, tone: "accent", r: 3.2 },
            { x: 0.875, y: 0.682, tone: "accent", r: 3.2 },
            { x: -1.152, y: 0.53, tone: "accent", r: 3.2 },
            { x: 1.003, y: -1.136, tone: "crit", r: 3.2 },
            { x: 1.726, y: 0.229, tone: "accent", r: 3.2 },
            { x: -0.667, y: 0.904, tone: "accent", r: 3.2 },
            { x: 0.796, y: -0.551, tone: "crit", r: 3.2 },
            { x: 0.881, y: 0.397, tone: "accent", r: 3.2 },
            { x: 0.28, y: -0.295, tone: "crit", r: 3.2 },
            { x: 0.086, y: 0.359, tone: "accent", r: 3.2 },
            { x: 0.223, y: 1.224, tone: "accent", r: 3.2 },
            { x: 0.95, y: -0.802, tone: "crit", r: 3.2 },
            { x: 1.156, y: -0.379, tone: "crit", r: 3.2 },
            { x: 1.257, y: -0.318, tone: "crit", r: 3.2 },
            { x: -1.19, y: -0.146, tone: "accent", r: 3.2 },
            { x: 1.491, y: 0.322, tone: "accent", r: 3.2 },
            { x: -1.249, y: 0.801, tone: "accent", r: 3.2 },
            { x: -1.065, y: 0.641, tone: "accent", r: 3.2 },
            { x: -0.84, y: 0.132, tone: "accent", r: 3.2 },
            { x: -0.084, y: 0.401, tone: "crit", r: 3.2 },
            { x: 0.708, y: 0.778, tone: "accent", r: 3.2 },
            { x: 0.528, y: -0.866, tone: "crit", r: 3.2 },
            { x: 1.872, y: 0.016, tone: "crit", r: 3.2 },
            { x: 0.155, y: 0.703, tone: "crit", r: 3.2 },
            { x: 1.807, y: 0.148, tone: "crit", r: 3.2 },
            { x: 0.76, y: -0.026, tone: "accent", r: 3.2 },
            { x: 2.178, y: 0.241, tone: "crit", r: 3.2 },
            { x: -0.481, y: 0.835, tone: "accent", r: 3.2 },
            { x: 0.382, y: 0.599, tone: "crit", r: 3.2 },
            { x: -0.077, y: 0.179, tone: "crit", r: 3.2 },
            { x: 0.401, y: 0.48, tone: "accent", r: 3.2 },
            { x: -0.529, y: 0.031, tone: "crit", r: 3.2 },
            { x: 1.471, y: -0.55, tone: "crit", r: 3.2 },
            { x: 0.678, y: 0.286, tone: "accent", r: 3.2 },
            { x: 0.949, y: 0.156, tone: "accent", r: 3.2 },
            { x: -0.411, y: 0.803, tone: "accent", r: 3.2 },
            { x: -0.243, y: 0.31, tone: "crit", r: 3.2 },
            { x: 1.327, y: -0.361, tone: "accent", r: 3.2 },
            { x: 0.438, y: 1.018, tone: "accent", r: 3.2 },
            { x: -0.38, y: 1.181, tone: "accent", r: 3.2 },
            { x: 0.406, y: 0.206, tone: "crit", r: 3.2 },
            { x: 1.586, y: 0.12, tone: "crit", r: 3.2 },
            { x: -0.369, y: 0.246, tone: "crit", r: 3.2 },
            { x: 0.389, y: 0.447, tone: "accent", r: 3.2 },
            { x: 0.698, y: 0.952, tone: "accent", r: 3.2 },
            { x: -0.752, y: -0.509, tone: "accent", r: 3.2 },
            { x: -0.668, y: 0.704, tone: "accent", r: 3.2 },
            { x: -0.591, y: 0.924, tone: "accent", r: 3.2 },
            { x: 0.296, y: -0.134, tone: "crit", r: 3.2 },
            { x: 0.34, y: 0.938, tone: "accent", r: 3.2 },
            { x: 0.81, y: -0.48, tone: "crit", r: 3.2 },
            { x: 2.463, y: 0.679, tone: "crit", r: 3.2 },
            { x: -0.175, y: -0.115, tone: "crit", r: 3.2 },
            { x: 1.627, y: -0.918, tone: "crit", r: 3.2 },
            { x: 0.646, y: -0.652, tone: "crit", r: 3.2 },
            { x: 0.993, y: -0.545, tone: "crit", r: 3.2 },
            { x: 0.24, y: 0.634, tone: "accent", r: 3.2 },
            { x: 1.253, y: -0.007, tone: "crit", r: 3.2 },
            { x: 2.244, y: 0.314, tone: "crit", r: 3.2 },
            { x: 0.614, y: 0.397, tone: "accent", r: 3.2 },
            { x: 0.231, y: -0.156, tone: "crit", r: 3.2 },
            { x: 0.041, y: 1.079, tone: "accent", r: 3.2 }
          ],
          vars: "leaves 10   train accuracy 89.3%   held-out accuracy 89.2%",
          note: "**Depth 4: 10 leaves.** The staircase now traces the curved boundary. Train 89.3%, held-out 89.2%; this is close to the best this single tree will do."
        },
        {
          label: "fully grown",
          regions: [
            {
              rings: [
                [[-1.625, -1.225], [-0.715, -1.225], [-0.715, -1.175], [-1.625, -1.175]],
                [[1.31, -1.225], [1.461, -1.225], [1.461, -1.175], [1.31, -1.175]],
                [[-1.625, -1.175], [-0.715, -1.175], [-0.715, -1.124], [-1.625, -1.124]],
                [[1.31, -1.175], [1.461, -1.175], [1.461, -1.124], [1.31, -1.124]],
                [[-1.625, -1.124], [-0.715, -1.124], [-0.715, -1.073], [-1.625, -1.073]],
                [[1.31, -1.124], [1.461, -1.124], [1.461, -1.073], [1.31, -1.073]],
                [[-1.625, -1.073], [-0.715, -1.073], [-0.715, -1.022], [-1.625, -1.022]],
                [[1.31, -1.073], [1.461, -1.073], [1.461, -1.022], [1.31, -1.022]],
                [[-1.625, -1.022], [-0.715, -1.022], [-0.715, -0.971], [-1.625, -0.971]],
                [[1.31, -1.022], [1.461, -1.022], [1.461, -0.971], [1.31, -0.971]],
                [[-1.625, -0.971], [-0.715, -0.971], [-0.715, -0.92], [-1.625, -0.92]],
                [[1.31, -0.971], [1.461, -0.971], [1.461, -0.92], [1.31, -0.92]],
                [[-1.625, -0.92], [-0.715, -0.92], [-0.715, -0.869], [-1.625, -0.869]],
                [[1.31, -0.92], [1.461, -0.92], [1.461, -0.869], [1.31, -0.869]],
                [[-1.625, -0.869], [-0.715, -0.869], [-0.715, -0.818], [-1.625, -0.818]],
                [[1.31, -0.869], [1.461, -0.869], [1.461, -0.818], [1.31, -0.818]],
                [[-1.625, -0.818], [-0.715, -0.818], [-0.715, -0.768], [-1.625, -0.768]],
                [[1.31, -0.818], [1.461, -0.818], [1.461, -0.768], [1.31, -0.768]],
                [[-1.625, -0.768], [-0.715, -0.768], [-0.715, -0.717], [-1.625, -0.717]],
                [[1.31, -0.768], [1.461, -0.768], [1.461, -0.717], [1.31, -0.717]],
                [[-1.625, -0.717], [-0.715, -0.717], [-0.715, -0.666], [-1.625, -0.666]],
                [[1.31, -0.717], [1.461, -0.717], [1.461, -0.666], [1.31, -0.666]],
                [[-1.625, -0.666], [-0.715, -0.666], [-0.715, -0.615], [-1.625, -0.615]],
                [[1.31, -0.666], [1.461, -0.666], [1.461, -0.615], [1.31, -0.615]],
                [[-1.625, -0.615], [-0.715, -0.615], [-0.715, -0.564], [-1.625, -0.564]],
                [[1.31, -0.615], [1.461, -0.615], [1.461, -0.564], [1.31, -0.564]],
                [[-1.625, -0.564], [-0.715, -0.564], [-0.715, -0.513], [-1.625, -0.513]],
                [[1.31, -0.564], [1.461, -0.564], [1.461, -0.513], [1.31, -0.513]],
                [[-1.625, -0.513], [-0.715, -0.513], [-0.715, -0.462], [-1.625, -0.462]],
                [[1.31, -0.513], [1.461, -0.513], [1.461, -0.462], [1.31, -0.462]],
                [[-1.625, -0.462], [-0.715, -0.462], [-0.715, -0.411], [-1.625, -0.411]],
                [[1.31, -0.462], [1.461, -0.462], [1.461, -0.411], [1.31, -0.411]],
                [[-1.625, -0.411], [-0.715, -0.411], [-0.715, -0.361], [-1.625, -0.361]],
                [[1.31, -0.411], [1.461, -0.411], [1.461, -0.361], [1.31, -0.361]],
                [[-1.625, -0.361], [-0.715, -0.361], [-0.715, -0.31], [-1.625, -0.31]],
                [[1.31, -0.361], [1.461, -0.361], [1.461, -0.31], [1.31, -0.31]],
                [[-1.625, -0.31], [-0.715, -0.31], [-0.715, -0.259], [-1.625, -0.259]],
                [[1.31, -0.31], [1.461, -0.31], [1.461, -0.259], [1.31, -0.259]],
                [[-1.625, -0.259], [-0.715, -0.259], [-0.715, -0.208], [-1.625, -0.208]],
                [[1.31, -0.259], [1.461, -0.259], [1.461, -0.208], [1.31, -0.208]],
                [[-1.625, -0.208], [-0.715, -0.208], [-0.715, -0.157], [-1.625, -0.157]],
                [[1.31, -0.208], [1.461, -0.208], [1.461, -0.157], [1.31, -0.157]],
                [[-1.625, -0.157], [-0.715, -0.157], [-0.715, -0.106], [-1.625, -0.106]],
                [[1.31, -0.157], [1.461, -0.157], [1.461, -0.106], [1.31, -0.106]],
                [[-1.625, -0.106], [-0.715, -0.106], [-0.715, -0.055], [-1.625, -0.055]],
                [[0.702, -0.106], [1.208, -0.106], [1.208, -0.055], [0.702, -0.055]],
                [[1.259, -0.106], [1.461, -0.106], [1.461, -0.055], [1.259, -0.055]],
                [[-1.625, -0.055], [-0.715, -0.055], [-0.715, -0.004], [-1.625, -0.004]],
                [[0.702, -0.055], [1.208, -0.055], [1.208, -0.004], [0.702, -0.004]],
                [[1.259, -0.055], [1.31, -0.055], [1.31, -0.004], [1.259, -0.004]],
                [[-1.625, -0.004], [-0.715, -0.004], [-0.715, 0.047], [-1.625, 0.047]],
                [[0.702, -0.004], [1.208, -0.004], [1.208, 0.047], [0.702, 0.047]],
                [[1.259, -0.004], [1.31, -0.004], [1.31, 0.047], [1.259, 0.047]],
                [[-1.625, 0.046], [-0.715, 0.046], [-0.715, 0.097], [-1.625, 0.097]],
                [[0.702, 0.046], [1.208, 0.046], [1.208, 0.097], [0.702, 0.097]],
                [[1.259, 0.046], [1.31, 0.046], [1.31, 0.097], [1.259, 0.097]],
                [[-1.625, 0.097], [-0.715, 0.097], [-0.715, 0.148], [-1.625, 0.148]],
                [[0.702, 0.097], [1.208, 0.097], [1.208, 0.148], [0.702, 0.148]],
                [[1.259, 0.097], [1.31, 0.097], [1.31, 0.148], [1.259, 0.148]],
                [[-1.625, 0.148], [-0.715, 0.148], [-0.715, 0.199], [-1.625, 0.199]],
                [[0.551, 0.148], [1.158, 0.148], [1.158, 0.199], [0.551, 0.199]],
                [[1.664, 0.148], [1.917, 0.148], [1.917, 0.199], [1.664, 0.199]],
                [[-1.625, 0.199], [-0.715, 0.199], [-0.715, 0.25], [-1.625, 0.25]],
                [[0.551, 0.199], [1.158, 0.199], [1.158, 0.25], [0.551, 0.25]],
                [[1.664, 0.199], [1.917, 0.199], [1.917, 0.25], [1.664, 0.25]],
                [[-1.625, 0.25], [-0.715, 0.25], [-0.715, 0.301], [-1.625, 0.301]],
                [[0.551, 0.25], [1.158, 0.25], [1.158, 0.301], [0.551, 0.301]],
                [[1.664, 0.25], [1.917, 0.25], [1.917, 0.301], [1.664, 0.301]],
                [[-1.625, 0.301], [-0.36, 0.301], [-0.36, 0.352], [-1.625, 0.352]],
                [[-0.006, 0.301], [0.146, 0.301], [0.146, 0.352], [-0.006, 0.352]],
                [[0.399, 0.301], [1.664, 0.301], [1.664, 0.352], [0.399, 0.352]],
                [[-1.625, 0.352], [-0.36, 0.352], [-0.36, 0.403], [-1.625, 0.403]],
                [[-0.006, 0.352], [0.146, 0.352], [0.146, 0.403], [-0.006, 0.403]],
                [[0.399, 0.352], [1.664, 0.352], [1.664, 0.403], [0.399, 0.403]],
                [[-1.625, 0.403], [-0.36, 0.403], [-0.36, 0.454], [-1.625, 0.454]],
                [[-0.006, 0.403], [0.146, 0.403], [0.146, 0.454], [-0.006, 0.454]],
                [[0.399, 0.403], [1.664, 0.403], [1.664, 0.454], [0.399, 0.454]],
                [[-1.625, 0.453], [-0.36, 0.453], [-0.36, 0.504], [-1.625, 0.504]],
                [[-0.006, 0.453], [0.146, 0.453], [0.146, 0.504], [-0.006, 0.504]],
                [[0.399, 0.453], [1.664, 0.453], [1.664, 0.504], [0.399, 0.504]],
                [[-1.625, 0.504], [-0.36, 0.504], [-0.36, 0.555], [-1.625, 0.555]],
                [[-0.006, 0.504], [0.146, 0.504], [0.146, 0.555], [-0.006, 0.555]],
                [[0.399, 0.504], [1.664, 0.504], [1.664, 0.555], [0.399, 0.555]],
                [[-1.625, 0.555], [-0.36, 0.555], [-0.36, 0.606], [-1.625, 0.606]],
                [[-0.006, 0.555], [0.146, 0.555], [0.146, 0.606], [-0.006, 0.606]],
                [[0.399, 0.555], [1.664, 0.555], [1.664, 0.606], [0.399, 0.606]],
                [[-1.625, 0.606], [-0.36, 0.606], [-0.36, 0.657], [-1.625, 0.657]],
                [[-0.006, 0.606], [1.664, 0.606], [1.664, 0.657], [-0.006, 0.657]],
                [[-1.625, 0.657], [-0.36, 0.657], [-0.36, 0.708], [-1.625, 0.708]],
                [[-0.006, 0.657], [0.146, 0.657], [0.146, 0.708], [-0.006, 0.708]],
                [[0.399, 0.657], [1.664, 0.657], [1.664, 0.708], [0.399, 0.708]],
                [[-1.625, 0.708], [1.664, 0.708], [1.664, 0.759], [-1.625, 0.759]],
                [[-1.625, 0.759], [1.664, 0.759], [1.664, 0.81], [-1.625, 0.81]],
                [[-1.625, 0.81], [1.664, 0.81], [1.664, 0.861], [-1.625, 0.861]],
                [[-1.625, 0.861], [1.664, 0.861], [1.664, 0.911], [-1.625, 0.911]],
                [[-1.625, 0.911], [1.664, 0.911], [1.664, 0.962], [-1.625, 0.962]],
                [[-1.625, 1.013], [1.664, 1.013], [1.664, 1.064], [-1.625, 1.064]],
                [[-1.625, 1.064], [1.664, 1.064], [1.664, 1.115], [-1.625, 1.115]],
                [[-1.625, 1.115], [1.664, 1.115], [1.664, 1.166], [-1.625, 1.166]],
                [[-1.625, 1.166], [1.664, 1.166], [1.664, 1.217], [-1.625, 1.217]],
                [[-1.625, 1.217], [1.664, 1.217], [1.664, 1.268], [-1.625, 1.268]],
                [[-1.625, 1.268], [1.664, 1.268], [1.664, 1.318], [-1.625, 1.318]],
                [[-1.625, 1.318], [1.664, 1.318], [1.664, 1.369], [-1.625, 1.369]],
                [[-1.625, 1.369], [1.664, 1.369], [1.664, 1.42], [-1.625, 1.42]],
                [[-1.625, 1.42], [1.664, 1.42], [1.664, 1.471], [-1.625, 1.471]],
                [[-1.625, 1.471], [1.664, 1.471], [1.664, 1.522], [-1.625, 1.522]],
                [[-1.625, 1.522], [1.664, 1.522], [1.664, 1.573], [-1.625, 1.573]],
                [[-1.625, 1.573], [1.664, 1.573], [1.664, 1.624], [-1.625, 1.624]],
                [[-1.625, 1.624], [1.664, 1.624], [1.664, 1.675], [-1.625, 1.675]],
                [[-1.625, 1.675], [1.664, 1.675], [1.664, 1.725], [-1.625, 1.725]]
              ],
              tone: "accent",
              opacity: 0.16
            },
            {
              rings: [
                [[-0.715, -1.225], [1.31, -1.225], [1.31, -1.175], [-0.715, -1.175]],
                [[1.461, -1.225], [2.625, -1.225], [2.625, -1.175], [1.461, -1.175]],
                [[-0.715, -1.175], [1.31, -1.175], [1.31, -1.124], [-0.715, -1.124]],
                [[1.461, -1.175], [2.625, -1.175], [2.625, -1.124], [1.461, -1.124]],
                [[-0.715, -1.124], [1.31, -1.124], [1.31, -1.073], [-0.715, -1.073]],
                [[1.461, -1.124], [2.625, -1.124], [2.625, -1.073], [1.461, -1.073]],
                [[-0.715, -1.073], [1.31, -1.073], [1.31, -1.022], [-0.715, -1.022]],
                [[1.461, -1.073], [2.625, -1.073], [2.625, -1.022], [1.461, -1.022]],
                [[-0.715, -1.022], [1.31, -1.022], [1.31, -0.971], [-0.715, -0.971]],
                [[1.461, -1.022], [2.625, -1.022], [2.625, -0.971], [1.461, -0.971]],
                [[-0.715, -0.971], [1.31, -0.971], [1.31, -0.92], [-0.715, -0.92]],
                [[1.461, -0.971], [2.625, -0.971], [2.625, -0.92], [1.461, -0.92]],
                [[-0.715, -0.92], [1.31, -0.92], [1.31, -0.869], [-0.715, -0.869]],
                [[1.461, -0.92], [2.625, -0.92], [2.625, -0.869], [1.461, -0.869]],
                [[-0.715, -0.869], [1.31, -0.869], [1.31, -0.818], [-0.715, -0.818]],
                [[1.461, -0.869], [2.625, -0.869], [2.625, -0.818], [1.461, -0.818]],
                [[-0.715, -0.818], [1.31, -0.818], [1.31, -0.768], [-0.715, -0.768]],
                [[1.461, -0.818], [2.625, -0.818], [2.625, -0.768], [1.461, -0.768]],
                [[-0.715, -0.768], [1.31, -0.768], [1.31, -0.717], [-0.715, -0.717]],
                [[1.461, -0.768], [2.625, -0.768], [2.625, -0.717], [1.461, -0.717]],
                [[-0.715, -0.717], [1.31, -0.717], [1.31, -0.666], [-0.715, -0.666]],
                [[1.461, -0.717], [2.625, -0.717], [2.625, -0.666], [1.461, -0.666]],
                [[-0.715, -0.666], [1.31, -0.666], [1.31, -0.615], [-0.715, -0.615]],
                [[1.461, -0.666], [2.625, -0.666], [2.625, -0.615], [1.461, -0.615]],
                [[-0.715, -0.615], [1.31, -0.615], [1.31, -0.564], [-0.715, -0.564]],
                [[1.461, -0.615], [2.625, -0.615], [2.625, -0.564], [1.461, -0.564]],
                [[-0.715, -0.564], [1.31, -0.564], [1.31, -0.513], [-0.715, -0.513]],
                [[1.461, -0.564], [2.625, -0.564], [2.625, -0.513], [1.461, -0.513]],
                [[-0.715, -0.513], [1.31, -0.513], [1.31, -0.462], [-0.715, -0.462]],
                [[1.461, -0.513], [2.625, -0.513], [2.625, -0.462], [1.461, -0.462]],
                [[-0.715, -0.462], [1.31, -0.462], [1.31, -0.411], [-0.715, -0.411]],
                [[1.461, -0.462], [2.625, -0.462], [2.625, -0.411], [1.461, -0.411]],
                [[-0.715, -0.411], [1.31, -0.411], [1.31, -0.361], [-0.715, -0.361]],
                [[1.461, -0.411], [2.625, -0.411], [2.625, -0.361], [1.461, -0.361]],
                [[-0.715, -0.361], [1.31, -0.361], [1.31, -0.31], [-0.715, -0.31]],
                [[1.461, -0.361], [2.625, -0.361], [2.625, -0.31], [1.461, -0.31]],
                [[-0.715, -0.31], [1.31, -0.31], [1.31, -0.259], [-0.715, -0.259]],
                [[1.461, -0.31], [2.625, -0.31], [2.625, -0.259], [1.461, -0.259]],
                [[-0.715, -0.259], [1.31, -0.259], [1.31, -0.208], [-0.715, -0.208]],
                [[1.461, -0.259], [2.625, -0.259], [2.625, -0.208], [1.461, -0.208]],
                [[-0.715, -0.208], [1.31, -0.208], [1.31, -0.157], [-0.715, -0.157]],
                [[1.461, -0.208], [2.625, -0.208], [2.625, -0.157], [1.461, -0.157]],
                [[-0.715, -0.157], [1.31, -0.157], [1.31, -0.106], [-0.715, -0.106]],
                [[1.461, -0.157], [2.625, -0.157], [2.625, -0.106], [1.461, -0.106]],
                [[-0.715, -0.106], [0.702, -0.106], [0.702, -0.055], [-0.715, -0.055]],
                [[1.208, -0.106], [1.259, -0.106], [1.259, -0.055], [1.208, -0.055]],
                [[1.461, -0.106], [2.625, -0.106], [2.625, -0.055], [1.461, -0.055]],
                [[-0.715, -0.055], [0.702, -0.055], [0.702, -0.004], [-0.715, -0.004]],
                [[1.208, -0.055], [1.259, -0.055], [1.259, -0.004], [1.208, -0.004]],
                [[1.31, -0.055], [2.625, -0.055], [2.625, -0.004], [1.31, -0.004]],
                [[-0.715, -0.004], [0.702, -0.004], [0.702, 0.047], [-0.715, 0.047]],
                [[1.208, -0.004], [1.259, -0.004], [1.259, 0.047], [1.208, 0.047]],
                [[1.31, -0.004], [2.625, -0.004], [2.625, 0.047], [1.31, 0.047]],
                [[-0.715, 0.046], [0.702, 0.046], [0.702, 0.097], [-0.715, 0.097]],
                [[1.208, 0.046], [1.259, 0.046], [1.259, 0.097], [1.208, 0.097]],
                [[1.31, 0.046], [2.625, 0.046], [2.625, 0.097], [1.31, 0.097]],
                [[-0.715, 0.097], [0.702, 0.097], [0.702, 0.148], [-0.715, 0.148]],
                [[1.208, 0.097], [1.259, 0.097], [1.259, 0.148], [1.208, 0.148]],
                [[1.31, 0.097], [2.625, 0.097], [2.625, 0.148], [1.31, 0.148]],
                [[-0.715, 0.148], [0.551, 0.148], [0.551, 0.199], [-0.715, 0.199]],
                [[1.158, 0.148], [1.664, 0.148], [1.664, 0.199], [1.158, 0.199]],
                [[1.917, 0.148], [2.625, 0.148], [2.625, 0.199], [1.917, 0.199]],
                [[-0.715, 0.199], [0.551, 0.199], [0.551, 0.25], [-0.715, 0.25]],
                [[1.158, 0.199], [1.664, 0.199], [1.664, 0.25], [1.158, 0.25]],
                [[1.917, 0.199], [2.625, 0.199], [2.625, 0.25], [1.917, 0.25]],
                [[-0.715, 0.25], [0.551, 0.25], [0.551, 0.301], [-0.715, 0.301]],
                [[1.158, 0.25], [1.664, 0.25], [1.664, 0.301], [1.158, 0.301]],
                [[1.917, 0.25], [2.625, 0.25], [2.625, 0.301], [1.917, 0.301]],
                [[-0.36, 0.301], [-0.006, 0.301], [-0.006, 0.352], [-0.36, 0.352]],
                [[0.146, 0.301], [0.399, 0.301], [0.399, 0.352], [0.146, 0.352]],
                [[1.664, 0.301], [2.625, 0.301], [2.625, 0.352], [1.664, 0.352]],
                [[-0.36, 0.352], [-0.006, 0.352], [-0.006, 0.403], [-0.36, 0.403]],
                [[0.146, 0.352], [0.399, 0.352], [0.399, 0.403], [0.146, 0.403]],
                [[1.664, 0.352], [2.625, 0.352], [2.625, 0.403], [1.664, 0.403]],
                [[-0.36, 0.403], [-0.006, 0.403], [-0.006, 0.454], [-0.36, 0.454]],
                [[0.146, 0.403], [0.399, 0.403], [0.399, 0.454], [0.146, 0.454]],
                [[1.664, 0.403], [2.625, 0.403], [2.625, 0.454], [1.664, 0.454]],
                [[-0.36, 0.453], [-0.006, 0.453], [-0.006, 0.504], [-0.36, 0.504]],
                [[0.146, 0.453], [0.399, 0.453], [0.399, 0.504], [0.146, 0.504]],
                [[1.664, 0.453], [2.625, 0.453], [2.625, 0.504], [1.664, 0.504]],
                [[-0.36, 0.504], [-0.006, 0.504], [-0.006, 0.555], [-0.36, 0.555]],
                [[0.146, 0.504], [0.399, 0.504], [0.399, 0.555], [0.146, 0.555]],
                [[1.664, 0.504], [2.625, 0.504], [2.625, 0.555], [1.664, 0.555]],
                [[-0.36, 0.555], [-0.006, 0.555], [-0.006, 0.606], [-0.36, 0.606]],
                [[0.146, 0.555], [0.399, 0.555], [0.399, 0.606], [0.146, 0.606]],
                [[1.664, 0.555], [2.625, 0.555], [2.625, 0.606], [1.664, 0.606]],
                [[-0.36, 0.606], [-0.006, 0.606], [-0.006, 0.657], [-0.36, 0.657]],
                [[1.664, 0.606], [2.625, 0.606], [2.625, 0.657], [1.664, 0.657]],
                [[-0.36, 0.657], [-0.006, 0.657], [-0.006, 0.708], [-0.36, 0.708]],
                [[0.146, 0.657], [0.399, 0.657], [0.399, 0.708], [0.146, 0.708]],
                [[1.664, 0.657], [2.625, 0.657], [2.625, 0.708], [1.664, 0.708]],
                [[1.664, 0.708], [2.625, 0.708], [2.625, 0.759], [1.664, 0.759]],
                [[1.664, 0.759], [2.625, 0.759], [2.625, 0.81], [1.664, 0.81]],
                [[1.664, 0.81], [2.625, 0.81], [2.625, 0.861], [1.664, 0.861]],
                [[1.664, 0.861], [2.625, 0.861], [2.625, 0.911], [1.664, 0.911]],
                [[1.664, 0.911], [2.625, 0.911], [2.625, 0.962], [1.664, 0.962]],
                [[-1.625, 0.962], [2.625, 0.962], [2.625, 1.013], [-1.625, 1.013]],
                [[1.664, 1.013], [2.625, 1.013], [2.625, 1.064], [1.664, 1.064]],
                [[1.664, 1.064], [2.625, 1.064], [2.625, 1.115], [1.664, 1.115]],
                [[1.664, 1.115], [2.625, 1.115], [2.625, 1.166], [1.664, 1.166]],
                [[1.664, 1.166], [2.625, 1.166], [2.625, 1.217], [1.664, 1.217]],
                [[1.664, 1.217], [2.625, 1.217], [2.625, 1.268], [1.664, 1.268]],
                [[1.664, 1.268], [2.625, 1.268], [2.625, 1.318], [1.664, 1.318]],
                [[1.664, 1.318], [2.625, 1.318], [2.625, 1.369], [1.664, 1.369]],
                [[1.664, 1.369], [2.625, 1.369], [2.625, 1.42], [1.664, 1.42]],
                [[1.664, 1.42], [2.625, 1.42], [2.625, 1.471], [1.664, 1.471]],
                [[1.664, 1.471], [2.625, 1.471], [2.625, 1.522], [1.664, 1.522]],
                [[1.664, 1.522], [2.625, 1.522], [2.625, 1.573], [1.664, 1.573]],
                [[1.664, 1.573], [2.625, 1.573], [2.625, 1.624], [1.664, 1.624]],
                [[1.664, 1.624], [2.625, 1.624], [2.625, 1.675], [1.664, 1.675]],
                [[1.664, 1.675], [2.625, 1.675], [2.625, 1.725], [1.664, 1.725]]
              ],
              tone: "crit",
              opacity: 0.16
            }
          ],
          points: [
            { x: 1.254, y: 0.112, tone: "accent", r: 3.2 },
            { x: 1.852, y: 0.527, tone: "crit", r: 3.2 },
            { x: -0.27, y: 1.454, tone: "accent", r: 3.2 },
            { x: 0.93, y: 1.113, tone: "accent", r: 3.2 },
            { x: 0.263, y: -0.174, tone: "crit", r: 3.2 },
            { x: 1.939, y: 0.567, tone: "crit", r: 3.2 },
            { x: -0.535, y: 0.43, tone: "accent", r: 3.2 },
            { x: -0.689, y: -0.108, tone: "crit", r: 3.2 },
            { x: 0.656, y: 0.019, tone: "crit", r: 3.2 },
            { x: 1.153, y: -0.008, tone: "accent", r: 3.2 },
            { x: -0.178, y: 0.836, tone: "accent", r: 3.2 },
            { x: -0.316, y: 0.503, tone: "crit", r: 3.2 },
            { x: 2.095, y: 0.018, tone: "crit", r: 3.2 },
            { x: 0.772, y: 0.532, tone: "accent", r: 3.2 },
            { x: 0.597, y: 0.865, tone: "accent", r: 3.2 },
            { x: 0.222, y: 0.934, tone: "accent", r: 3.2 },
            { x: 0.17, y: -0.632, tone: "crit", r: 3.2 },
            { x: 0.379, y: -0.332, tone: "crit", r: 3.2 },
            { x: 1.904, y: 0.117, tone: "crit", r: 3.2 },
            { x: 0.257, y: 0.435, tone: "crit", r: 3.2 },
            { x: 0.829, y: -0.223, tone: "crit", r: 3.2 },
            { x: 1.163, y: -0.716, tone: "crit", r: 3.2 },
            { x: 0.223, y: -0.118, tone: "crit", r: 3.2 },
            { x: -0.443, y: 0.561, tone: "accent", r: 3.2 },
            { x: 1.449, y: -0.179, tone: "accent", r: 3.2 },
            { x: 0.094, y: 0.694, tone: "accent", r: 3.2 },
            { x: -0.725, y: 0.15, tone: "crit", r: 3.2 },
            { x: 1.547, y: -1.053, tone: "crit", r: 3.2 },
            { x: 2.076, y: -0.104, tone: "crit", r: 3.2 },
            { x: 0.587, y: 1.29, tone: "accent", r: 3.2 },
            { x: 1.589, y: -0.654, tone: "crit", r: 3.2 },
            { x: -0.625, y: 0.949, tone: "accent", r: 3.2 },
            { x: 0.29, y: 1.011, tone: "accent", r: 3.2 },
            { x: -0.107, y: 0.657, tone: "crit", r: 3.2 },
            { x: 1.672, y: 0.092, tone: "crit", r: 3.2 },
            { x: -0.666, y: 0.593, tone: "accent", r: 3.2 },
            { x: 0.033, y: 0.982, tone: "crit", r: 3.2 },
            { x: -0.69, y: 1.018, tone: "accent", r: 3.2 },
            { x: 1.969, y: -0.251, tone: "crit", r: 3.2 },
            { x: -0.649, y: 0.388, tone: "accent", r: 3.2 },
            { x: 0.812, y: -0.611, tone: "crit", r: 3.2 },
            { x: 1.86, y: -0.618, tone: "crit", r: 3.2 },
            { x: 0.331, y: 1.044, tone: "accent", r: 3.2 },
            { x: 0.42, y: 0.327, tone: "accent", r: 3.2 },
            { x: 1.285, y: -0.377, tone: "crit", r: 3.2 },
            { x: 0.635, y: 0.708, tone: "accent", r: 3.2 },
            { x: -0.224, y: -0.313, tone: "crit", r: 3.2 },
            { x: 1.679, y: -0.345, tone: "crit", r: 3.2 },
            { x: 1.641, y: 0.038, tone: "crit", r: 3.2 },
            { x: -1.312, y: -0.192, tone: "accent", r: 3.2 },
            { x: 1.33, y: 0.054, tone: "crit", r: 3.2 },
            { x: 2.084, y: 0.087, tone: "crit", r: 3.2 },
            { x: -0.899, y: 0.508, tone: "accent", r: 3.2 },
            { x: 1.603, y: 0.269, tone: "crit", r: 3.2 },
            { x: -1.028, y: 0.791, tone: "accent", r: 3.2 },
            { x: -0.852, y: 0.433, tone: "accent", r: 3.2 },
            { x: 0.125, y: -0.39, tone: "crit", r: 3.2 },
            { x: -0.892, y: 0.932, tone: "accent", r: 3.2 },
            { x: 1.287, y: -0.879, tone: "accent", r: 3.2 },
            { x: 0.454, y: 0.755, tone: "accent", r: 3.2 },
            { x: -1.053, y: -0.428, tone: "accent", r: 3.2 },
            { x: -0.724, y: 0.918, tone: "accent", r: 3.2 },
            { x: -0.653, y: 0.878, tone: "accent", r: 3.2 },
            { x: -0.45, y: 0.162, tone: "accent", r: 3.2 },
            { x: -0.229, y: 1.048, tone: "accent", r: 3.2 },
            { x: 0.453, y: 0.766, tone: "accent", r: 3.2 },
            { x: 1.985, y: -0.652, tone: "crit", r: 3.2 },
            { x: -1.239, y: -0.394, tone: "accent", r: 3.2 },
            { x: 1.87, y: 0.432, tone: "crit", r: 3.2 },
            { x: 1.798, y: 0.129, tone: "crit", r: 3.2 },
            { x: 1.102, y: 0.349, tone: "accent", r: 3.2 },
            { x: -0.663, y: 0.336, tone: "crit", r: 3.2 },
            { x: -0.871, y: 0.576, tone: "accent", r: 3.2 },
            { x: -0.362, y: 1.104, tone: "accent", r: 3.2 },
            { x: 0.519, y: -0.487, tone: "crit", r: 3.2 },
            { x: 2.063, y: 0.286, tone: "crit", r: 3.2 },
            { x: -0.992, y: -0.039, tone: "accent", r: 3.2 },
            { x: 0.911, y: 0.662, tone: "accent", r: 3.2 },
            { x: 0.631, y: -0.676, tone: "crit", r: 3.2 },
            { x: -0.518, y: 0.318, tone: "accent", r: 3.2 },
            { x: 1.825, y: -0.079, tone: "crit", r: 3.2 },
            { x: -0.911, y: 0.277, tone: "accent", r: 3.2 },
            { x: 0.812, y: -0.618, tone: "crit", r: 3.2 },
            { x: -0.179, y: 0.764, tone: "accent", r: 3.2 },
            { x: 0.447, y: 0.07, tone: "crit", r: 3.2 },
            { x: 0.098, y: -0.139, tone: "crit", r: 3.2 },
            { x: 1.105, y: -0.862, tone: "crit", r: 3.2 },
            { x: 1.23, y: -0.153, tone: "crit", r: 3.2 },
            { x: -0.286, y: 0.932, tone: "accent", r: 3.2 },
            { x: 0.875, y: 0.682, tone: "accent", r: 3.2 },
            { x: -1.152, y: 0.53, tone: "accent", r: 3.2 },
            { x: 1.003, y: -1.136, tone: "crit", r: 3.2 },
            { x: 1.726, y: 0.229, tone: "accent", r: 3.2 },
            { x: -0.667, y: 0.904, tone: "accent", r: 3.2 },
            { x: 0.796, y: -0.551, tone: "crit", r: 3.2 },
            { x: 0.881, y: 0.397, tone: "accent", r: 3.2 },
            { x: 0.28, y: -0.295, tone: "crit", r: 3.2 },
            { x: 0.086, y: 0.359, tone: "accent", r: 3.2 },
            { x: 0.223, y: 1.224, tone: "accent", r: 3.2 },
            { x: 0.95, y: -0.802, tone: "crit", r: 3.2 },
            { x: 1.156, y: -0.379, tone: "crit", r: 3.2 },
            { x: 1.257, y: -0.318, tone: "crit", r: 3.2 },
            { x: -1.19, y: -0.146, tone: "accent", r: 3.2 },
            { x: 1.491, y: 0.322, tone: "accent", r: 3.2 },
            { x: -1.249, y: 0.801, tone: "accent", r: 3.2 },
            { x: -1.065, y: 0.641, tone: "accent", r: 3.2 },
            { x: -0.84, y: 0.132, tone: "accent", r: 3.2 },
            { x: -0.084, y: 0.401, tone: "crit", r: 3.2 },
            { x: 0.708, y: 0.778, tone: "accent", r: 3.2 },
            { x: 0.528, y: -0.866, tone: "crit", r: 3.2 },
            { x: 1.872, y: 0.016, tone: "crit", r: 3.2 },
            { x: 0.155, y: 0.703, tone: "crit", r: 3.2 },
            { x: 1.807, y: 0.148, tone: "crit", r: 3.2 },
            { x: 0.76, y: -0.026, tone: "accent", r: 3.2 },
            { x: 2.178, y: 0.241, tone: "crit", r: 3.2 },
            { x: -0.481, y: 0.835, tone: "accent", r: 3.2 },
            { x: 0.382, y: 0.599, tone: "crit", r: 3.2 },
            { x: -0.077, y: 0.179, tone: "crit", r: 3.2 },
            { x: 0.401, y: 0.48, tone: "accent", r: 3.2 },
            { x: -0.529, y: 0.031, tone: "crit", r: 3.2 },
            { x: 1.471, y: -0.55, tone: "crit", r: 3.2 },
            { x: 0.678, y: 0.286, tone: "accent", r: 3.2 },
            { x: 0.949, y: 0.156, tone: "accent", r: 3.2 },
            { x: -0.411, y: 0.803, tone: "accent", r: 3.2 },
            { x: -0.243, y: 0.31, tone: "crit", r: 3.2 },
            { x: 1.327, y: -0.361, tone: "accent", r: 3.2 },
            { x: 0.438, y: 1.018, tone: "accent", r: 3.2 },
            { x: -0.38, y: 1.181, tone: "accent", r: 3.2 },
            { x: 0.406, y: 0.206, tone: "crit", r: 3.2 },
            { x: 1.586, y: 0.12, tone: "crit", r: 3.2 },
            { x: -0.369, y: 0.246, tone: "crit", r: 3.2 },
            { x: 0.389, y: 0.447, tone: "accent", r: 3.2 },
            { x: 0.698, y: 0.952, tone: "accent", r: 3.2 },
            { x: -0.752, y: -0.509, tone: "accent", r: 3.2 },
            { x: -0.668, y: 0.704, tone: "accent", r: 3.2 },
            { x: -0.591, y: 0.924, tone: "accent", r: 3.2 },
            { x: 0.296, y: -0.134, tone: "crit", r: 3.2 },
            { x: 0.34, y: 0.938, tone: "accent", r: 3.2 },
            { x: 0.81, y: -0.48, tone: "crit", r: 3.2 },
            { x: 2.463, y: 0.679, tone: "crit", r: 3.2 },
            { x: -0.175, y: -0.115, tone: "crit", r: 3.2 },
            { x: 1.627, y: -0.918, tone: "crit", r: 3.2 },
            { x: 0.646, y: -0.652, tone: "crit", r: 3.2 },
            { x: 0.993, y: -0.545, tone: "crit", r: 3.2 },
            { x: 0.24, y: 0.634, tone: "accent", r: 3.2 },
            { x: 1.253, y: -0.007, tone: "crit", r: 3.2 },
            { x: 2.244, y: 0.314, tone: "crit", r: 3.2 },
            { x: 0.614, y: 0.397, tone: "accent", r: 3.2 },
            { x: 0.231, y: -0.156, tone: "crit", r: 3.2 },
            { x: 0.041, y: 1.079, tone: "accent", r: 3.2 }
          ],
          vars: "leaves 28   train accuracy 100.0%   held-out accuracy 89.2%",
          note: "**Unlimited depth: the tree splits until every leaf is pure.** It needs 28 leaves and depth 9 to reach 100% training accuracy, carving slivers around individual noisy points. Held-out accuracy is 89.2%: no better than the depth-4 tree, which used 10 leaves instead of 28. The extra splits bought nothing on new data, and they make the tree unstable: retrain on a slightly different sample and they all move. This is the variance that pruning, minimum leaf sizes, and above all forests exist to remove."
        }
      ]
    },
    /* end trace:tree-regions */

    { t: "h2", n: "03", text: "The failure that defines trees: variance", id: "variance" },

    {"kind": "matrix", "title": "Two noise columns ranked with the best real feature", "caption": "A random integer id with 989 distinct values and a random normal, added to the churn features. Mean-decrease-in-impurity ranks the noise at the top: a column with many distinct values offers many candidate thresholds, and among many random thresholds one always looks good on the training rows. Permutation importance puts random_normal at 0.032, and the CV AUC was 0.674 with the noise columns against 0.662 without — the tree used them to memorise.", "cols": ["MDI says", "What it is"], "rows": ["tenure", "random_normal", "random_id", "fee", "logins"], "cells": [[{"text": "0.178", "tone": "good"}, "a real feature; permutation 0.164"], [{"text": "0.178", "tone": "crit"}, "pure noise; permutation 0.032"], [{"text": "0.175", "tone": "crit"}, "a random id, 989 distinct values"], [{"text": "0.162", "tone": "good"}, "a real feature"], [{"text": "0.159", "tone": "warn"}, "ranked last here, first by permutation"]], "t": "diagram", "id": "dg-6_1-03-2"},






















    { t: "code", lang: "python", title: "Instability under resampling (executed)",
      code: `# the root split of a depth-3 tree on ten bootstrap resamples of the churn data:
#   logins_30d <= 7.5      4 times
#   tenure_months <= 29.5  2 times
#   logins_30d <= 11.5     2 times
#   monthly_fee <= 8.53    1 time
#   logins_30d <= 13.5     1 time
# two unpruned trees grown on two bootstrap resamples disagree on 15.9 % of the rows' predicted labels`,
      caption: "Resample the data and the tree changes from the root down, because a greedy choice near the top cascades into everything below. That sensitivity to the sample is variance in the exact sense of 1.3, and a single tree has a lot of it: the same feature ranking and the same rows produce different rules and different predictions. It is also why a tree's *explanation* — 'the model splits on logins at 7.5' — is a property of one sample, not of the problem. Averaging over resamples is the cure, and it is the entire idea of 6.2."
    },

    { t: "code", lang: "python", title: "Geometry: what axis-aligned splits can and cannot draw (executed)",
      hl: [2, 5, 6, 10, 11, 13],
      code: `# a diagonal boundary, y = 1 if x₁ > x₂, 1,000 uniform points
#   tree depth 1: 0.774    depth 3: 0.918    depth 6: 0.979 (27 leaves)    unlimited: 0.974 (32 leaves)     logistic regression: 0.993
#   the tree draws a staircase around a straight line and needs 27 leaves to get within 1.4 points of a model with 3 parameters
#   add the rotated feature x₁ - x₂ and a depth-1 tree scores 0.999: one split, because the boundary is now axis-aligned

# XOR: y = 1 if x₁x₂ > 0
#   depth 1: 0.503    depth 2: 0.613    depth 3: 0.892    depth 5: 0.990
#   the best root split has almost no gain: parent Gini 0.499, children 0.500 and 0.436. Every single-feature split of XOR is useless;
#   only the SECOND split, conditioned on the first, sees the pattern. Greedy search cannot see two moves ahead, so depth 2 finds a
#   poor root and depth 3 is needed to recover. Trees find interactions -- but not when the interaction hides every marginal effect.

# extrapolation: regression tree on spend, min_samples_leaf 10
#   prediction at tenure 60 / 80 / 120 (fee 12.99, no discount): 156.2 / 156.2 / 156.2      <- constant beyond the last split; a tree cannot extrapolate`,
      caption: "A tree partitions the feature space into axis-aligned boxes and predicts a constant in each. That is the right shape for thresholds, categories and interactions (the churn tree's 'few logins AND short tenure'), and the wrong shape for anything smooth or diagonal — where the linear model's three parameters beat 27 leaves. Feature engineering that aligns the boundary with an axis (x₁ − x₂, a ratio, a log) does for a tree what a kernel does for an SVM. And a tree never predicts a value it has not seen: beyond the training range its prediction is flat, which is safe (4.4's −6,649 cannot happen) and useless."
    },

    { t: "code", lang: "python", title: "Where a single tree wins: spend, whose truth is a kinked product (executed, 5-fold MAE)",
      hl: [5, 6, 10],
      code: `DecisionTreeRegressor(max_depth=d)                      # tenure, fee, discount
#   depth  2:  MAE 19.93   (4 leaves)             linear regression:   20.94
#   depth  4:       9.67   (16 leaves)            KNN k=3, weighted:    8.81
#   depth  6:       8.28   (58 leaves)            one engineered column: 6.34   (noise floor 6.38)
#   depth  8:       7.90   (159 leaves)           <- better than KNN, with no metric and no scaling
#   depth 12:       9.00   (463 leaves)
#   unlimited:      9.83   (973 leaves)           <- one leaf per row: back to memorising noise
#   min_samples_leaf 5 / 10 / 20 (unlimited depth):  8.33 / 8.76 / 11.02
# gini vs entropy on the churn classifier at depth 4: 0.6590 vs 0.6815 -- usually equivalent; here a different early split. Try both.
# scaling: depth-4 AUC 0.6619 raw, 0.6621 standardised -- thresholds are compared, not distances; scale is irrelevant to a tree`,
      caption: "The spend surface is fee × min(tenure, 12) × (1 − discount): a kink and a product, which a tree carves with a few dozen boxes and no knowledge of the formula, beating both the linear model and KNN. `min_samples_leaf` is the more natural regression dial than depth — it caps how noisy a leaf's mean can be — and either dial, pushed too far, returns to one row per leaf. Two things the tree never needed: feature scaling, and a distance metric."
    },

    { t: "callout", kind: "trap", title: "Impurity importance is not importance", body: [
      { t: "p", text: "Add two useless columns to the churn features — a random integer id with 989 distinct values and a random normal — and grow a full tree. The mean-decrease-in-impurity importances come out **tenure 0.178, random_normal 0.178, random_id 0.175**, fee 0.162, logins 0.159: the noise columns rank with the best real feature. A column with many distinct values offers many candidate thresholds, and among many random thresholds one always looks good on the training rows; deep in the tree, where nodes are tiny, that is all the splits are. Permutation importance on the same model puts logins 0.178, tenure 0.164, and random_normal at 0.032; and the CV AUC with and without the noise columns is 0.674 versus 0.662 — the tree used them to memorise. **Read MDI as 'how much the tree used the feature', never as 'how much the feature matters'**; 6.2 and 9.1 have the honest alternatives." }
    ]},

    { t: "code", lang: "python", title: "Missing values: native routing in scikit-learn ≥ 1.3 (executed, 126 missing tickets)",
      code: `# depth-4 CV AUC with tickets missing for 126 rows:
#   native NaN handling (each split learns which child gets the missing rows)      0.6590
#   median-imputed                                                                0.6619
#   median-imputed + a missing indicator column                                   0.6606
# the three agree to within noise here; native handling avoids a pipeline step and can exploit informative missingness (3.3: MAR by plan)`,
      caption: "Trees are the one model family that can take missing values directly: at each split the rows with NaN are sent to whichever child improves the criterion, which is learned like any other part of the split. Classic CART used surrogate splits — a backup feature that mimics the primary split — which scikit-learn does not implement. Either way, a tree needs no imputer; a pipeline that feeds a tree ensemble can drop that step."
    },

    { t: "ladder",
      title: "A rules-based eligibility model that compliance must be able to read",
      rungs: [
        { level: "bad", label: "Unlimited tree, importances in the report", code: `DecisionTreeClassifier().fit(X, y); tree.feature_importances_`,
          note: "**198 leaves nobody can read, a training AUC of 1.000 that will not survive contact with new data, and importances that rank a random id with tenure.**" },
        { level: "ok", label: "Depth capped by CV, plotted", code: `GridSearchCV(DecisionTreeClassifier(), {"max_depth": [2, 3, 4, 5], "min_samples_leaf": [10, 25, 50]}, cv=5, scoring="roc_auc"); plot_tree(best)`,
          note: "**A readable tree with honest capacity.** Its rules are still one sample's rules — the root moved in six of ten resamples — so the document should not claim they are *the* rules." },
        { level: "best", label: "Pruned tree for the rulebook, an ensemble for the score, and stability reported", code: `path = full.cost_complexity_pruning_path(X, y); best_alpha = cv_over(path.ccp_alphas)      # the rules: a ccp-pruned tree, 4-8 leaves
rf = RandomForestClassifier(500, min_samples_leaf=20).fit(X, y)                              # the score: 6.2
# report: the pruned tree's rules; bootstrap root-split frequencies; permutation importances; the gap between the tree's AUC and the forest's`,
          note: "**Compliance reads a small tree, the product uses a forest, and the report says how much the readable rules cost and how stable they are** — which is the truthful relationship between interpretability and accuracy for trees." }
      ]
    },

    { t: "h2", n: "04", text: "Practice", id: "practice" },

    { t: "exercise",
      kind: "Compute",
      title: "Split the Weak branch, prune by hand, and break a tree with a rotation",
      difficulty: "core",
      minutes: 30,
      body: [
        { t: "p", text: "**(a)** After the Wind split, the Weak branch holds rows {1, 3, 4, 6} = No, Yes, Yes, Yes. Compute the information gain and Gini decrease of splitting it on Outlook, state the resulting tree and its training accuracy, and say whether C4.5's gain ratio would change the choice. **(b)** For the regression example, compute the cost-complexity value R_α(T) for the one-split tree and the root-only tree at α = 100 and at α = 300 (use SSE as R), and state at which α the split is pruned. **(c)** Generate the diagonal-boundary data and fit trees of depth 1, 3 and 6 on (x₁, x₂), then on (x₁ − x₂, x₁ + x₂); report accuracies and leaf counts, and explain the difference in one sentence about geometry." }
      ],
      requirements: [
        "(a) IG and Gini decrease for the second split, the final tree, and the gain-ratio remark.",
        "(b) four values of R_α and the pruning threshold.",
        "(c) six accuracies with leaf counts and the geometric explanation."
      ],
      hint: "(a) Sunny within Weak is {1, 3} = No, Yes; Rain within Weak is {4, 6} = Yes, Yes. (b) R_α = SSE + α × leaves; the split is worth keeping while the SSE it saves exceeds α per extra leaf. (c) In the rotated coordinates the boundary is x₁ − x₂ = 0: one axis-aligned threshold.",
      solution: {
        lang: "python",
        title: "tree_practice.py",
        code: `# (a) Weak branch: 3 Yes / 1 No, H = 0.811, G = 0.375
#   split on Outlook:  Sunny {1,3} = 1Y/1N -> H = 1.000, G = 0.500     Rain {4,6} = 2Y/0N -> H = 0, G = 0
#   weighted child entropy = (2/4)(1.0) + (2/4)(0) = 0.500   ->  IG = 0.811 - 0.500 = 0.311
#   weighted child Gini    = (2/4)(0.5) + (2/4)(0) = 0.250   ->  Gini decrease = 0.375 - 0.250 = 0.125
#   the tree: Wind=Strong -> No; Wind=Weak & Outlook=Rain -> Yes; Wind=Weak & Outlook=Sunny -> {No, Yes} tie, leaf predicts either
#   training accuracy 5/6 (the Sunny-Weak leaf gets one of its two rows wrong). Gain ratio: Outlook is the only feature left, so the
#   choice is unchanged; split information = 1.0 so the ratio equals the gain (0.311).

# (b) R_α(T) = SSE + α · |leaves|
#   one-split tree: SSE 4, 2 leaves          root only: SSE 490, 1 leaf
#   α = 100:  4 + 200 = 204   vs   490 + 100 = 590   -> keep the split
#   α = 300:  4 + 600 = 604   vs   490 + 300 = 790   -> still keep it
#   the split is pruned when 4 + 2α > 490 + α, i.e. α > 486 -- the split's SSE saving per extra leaf. That 486 is this subtree's
#   'effective alpha', the number cost_complexity_pruning_path reports for it.

# (c) executed pattern (lesson section 03): on (x₁, x₂) depth 1 / 3 / 6 scored 0.774 / 0.918 / 0.979 with 2 / 8 / 27 leaves;
#   on (x₁ - x₂, x₁ + x₂) a depth-1 tree scored 0.999 with 2 leaves, and deeper trees cannot improve on it.
#   geometry: a tree can only cut perpendicular to an axis, so it approximates a diagonal with a staircase of many cuts; rotate the
#   axes so the boundary IS an axis and one cut suffices. The model did not change; the coordinates did.`,
        notes: [
          { t: "p", text: "**(a)** shows the recursion producing an impure leaf: with the features exhausted, the tree stops, and its prediction there is a tie. Real trees stop on depth, leaf size or a pure node — and every stopping rule is a capacity decision." },
          { t: "p", text: "**(b)** is cost-complexity pruning as arithmetic: each subtree has an α at which its saving no longer pays for its leaves, and the pruning path is the sorted list of those α values." },
          { t: "p", text: "**(c)** is the most practical fact about trees: they are not rotation-invariant. Ratios, differences and logs of pairs of features are worth more to a tree than to any other model." }
        ]
      }
    },

    { t: "quiz",
      inline: true,
      title: "Quick check",
      questions: [
        {
          stem: "The full churn tree has training AUC 1.000 and cross-validated 0.520. Which number is wrong, and why?",
          options: [
            "The CV number; the folds were too small",
            "Neither is wrong — they measure different things. With 198 leaves for 989 rows the tree has memorised the training labels (leaves of one or two rows), so it reproduces them perfectly and predicts nothing about new rows; the 0.52 is its real skill. Depth 3 (eight leaves) scores 0.674 out of sample",
            "The training number; AUC cannot be 1.0",
            "Both; the tree should be scaled"
          ],
          answer: 1,
          why: "A leaf with one row emits a probability of exactly 0 or 1 — the log-loss of 1.80 is the same fact seen through the probabilities."
        }
      ]
    },

    { t: "callout", kind: "scenario", title: "Incident: a feature ranked first that meant nothing",
      body: [
        { t: "p", text: "**Symptom.** A decision tree's impurity importance ranked customer id as the most important feature." },
        { t: "p", text: "**Mechanism.** Id had a unique value per row, so it offered many split points and the tree used it to memorise the training data. Impurity importance rewards high-cardinality features." },
        { t: "p", text: "**Fix.** Identifiers are removed before training, and importance is measured with permutation importance on held-out data." }
      ] }
  ],

  takeaways: [
    "**A split is chosen by impurity decrease** — entropy (IG 0.459 for Wind), Gini (0.250) or gain ratio (0.500) — greedily at every node; the best tree overall is NP-hard.",
    "**Regression trees split on variance reduction** (SSE 490 → 4) and predict the leaf mean: a piecewise-constant function.",
    "**ID3 → C4.5 → CART**: entropy/multiway/categorical → gain ratio/continuous/pruning → Gini/binary/regression/cost-complexity, which is what scikit-learn implements.",
    "**Depth is the capacity dial**: train AUC 1.000 vs CV 0.520 unpruned; best at depth 3 (0.674); logistic regression 0.741 on the same additive truth.",
    "**Prune post hoc with ccp_alpha** (4 leaves at α = 0.004, AUC 0.660) — grow first so later splits can justify earlier ones.",
    "**Variance is the tree's defining failure**: the root split changed in 6 of 10 resamples; two resampled trees disagree on 16 % of rows. Averaging (6.2) is the cure.",
    "**Axis-aligned geometry**: a staircase around a diagonal (27 leaves for 0.979 vs logistic 0.993; one rotated feature → 0.999); XOR invisible to the greedy root (depth 2: 0.613); no extrapolation (156.2 forever).",
    "**Where trees win**: kinks, products and interactions with no formula — spend MAE 7.90 at depth 8 against linear 20.94 and KNN 8.81 — with no scaling and native missing values.",
    "**MDI importance is 'how much the tree used it'**: a random id scored 0.175 against tenure's 0.178; use permutation importance.",
    "**A small pruned tree is an explanation of one sample; a forest is a model** — report both and the gap between them."
  ],

  quiz: {
    title: "Knowledge check",
    questions: [
      {
        stem: "Why does information gain favour a feature with many distinct values, and how does C4.5 correct it?",
        options: ["It does not; every feature is treated equally", "Many small children are purer for free; C4.5 normalises", "Because entropy is undefined for continuous features", "Because many-valued features are usually informative"],
        answer: 1,
        why: "The same bias appears as many candidate thresholds for a continuous column: among many random thresholds one always looks good on the training rows."
      },
      {
        stem: "What does cost-complexity pruning minimise, and how do you set α?",
        options: ["Training error alone, with α set to zero", "Leaf impurity plus α per leaf; choose α by CV", "The number of leaves alone, with α as a cap", "The depth of the tree, with α as maximum depth"],
        answer: 1,
        why: "Post-pruning sees splits that only pay off through their children; a depth cap cannot."
      },
      {
        stem: "A depth-2 tree scored 0.613 on XOR and depth 3 scored 0.892. Why did depth 2 fail when XOR needs only two splits?",
        options: ["The data were not scaled before fitting", "Greedy splits on XOR show no gain at the root", "A depth-2 tree has too few leaves for XOR", "Gini cannot detect XOR, though entropy can"],
        answer: 1,
        why: "The rotated-feature trick applies here too: the product x₁x₂ as a feature makes XOR a depth-1 problem."
      },
      {
        stem: "Why does a single decision tree not need feature scaling, and why can it not extrapolate?",
        options: ["It scales internally and extrapolates linearly", "Thresholds ignore scale; constant leaves stay flat", "It needs scaling for Gini and uses the leaf slope", "It ignores continuous features entirely"],
        answer: 1,
        why: "Flat extrapolation is safe compared with a polynomial's, and useless for a trend that continues."
      },
      {
        stem: "When is a single tree the right model?",
        options: ["Whenever accuracy is the top priority", "When rules must be read, or inside an ensemble", "Whenever the dataset is relatively small", "Whenever most of the features are categorical"],
        answer: 1,
        why: "Trees are the most interpretable model and the most unstable; ensembles trade the first for the second."
      }
    ]
  },

  interview: {
    title: "Interview lens",
    sub: "Answer out loud before opening",
    questions: [
      {
        level: "core",
        q: "How does a decision tree choose a split? Compute one.",
        strong: "At each node it evaluates every feature and every candidate threshold and keeps the one with the largest impurity decrease — parent impurity minus the size-weighted impurity of the children — where impurity is entropy, Gini or, for regression, the sum of squared deviations from the leaf mean. On six rows with three Yes and three No the parent entropy is 1 bit. Splitting on Wind gives Weak with three Yes and one No, entropy 0.811, and Strong with two No, entropy 0; the weighted child entropy is 0.541 and the gain 0.459. Splitting on Outlook gives two children each with entropy 0.918 and a gain of 0.082, so Wind wins; Gini gives the same order, 0.250 against 0.056, and C4.5's gain ratio, which divides by the split's own entropy to penalise many-valued features, gives 0.500 against 0.082. For a continuous feature the candidates are the midpoints between sorted adjacent values. The search is greedy — best split now, given the path so far — because the globally optimal tree is NP-hard, and that greed is why trees are unstable.",
        answer: [
          { t: "p", text: "The criterion, the worked numbers under three impurities, continuous thresholds, and greed." }
        ]
      },
      {
        level: "core",
        q: "Why do trees overfit, and what are the controls?",
        strong: "Grown to purity, a tree keeps splitting until each leaf holds one or two rows, at which point it has memorised the training labels: on the churn data the full tree had 198 leaves for 989 rows, a training AUC of 1.000 and a cross-validated AUC of 0.520, and a log-loss of 1.8 because one-row leaves emit probabilities of exactly 0 and 1. The controls are pre-pruning — cap the depth, require a minimum number of rows per leaf, require a minimum impurity decrease — and post-pruning, which grows the full tree and collapses every subtree whose impurity saving per leaf is below a price α, chosen by cross-validation; post-pruning is better because a weak split can enable a strong one below it, which a depth cap never sees. On the churn data depth 3 or α = 0.004 gave a four-to-eight-leaf tree at AUC 0.66–0.67. But the deeper answer is that even a well-pruned single tree carries variance a cap cannot remove — its root split changed in six of ten bootstrap resamples — and the real control is averaging many trees, which is a random forest.",
        answer: [
          { t: "p", text: "The mechanism with numbers, pre- and post-pruning and why post is better, and the limit of pruning." }
        ]
      },
      {
        level: "advanced",
        q: "A colleague reports a tree's feature importances as 'the drivers of churn'. Critique.",
        strong: "Three objections, in order of severity. First, the importances are almost certainly mean decrease in impurity, which measures how much the tree used a feature, not how much the feature matters: it is biased toward columns with many distinct values because they offer many thresholds, and in a full tree one of those thresholds always looks good on a tiny node — when I added a random integer id and a random normal to the churn features, they scored 0.175 and 0.178 against tenure's 0.178. Permutation importance on held-out data, or SHAP, is the honest alternative and ranked the noise columns near zero. Second, a single tree's structure is a property of the sample: the root split moved in six of ten resamples, so 'the tree splits on logins first' is not a stable fact about churn. A forest's averaged importances, or a bootstrap of the tree's, would say how stable each ranking is. Third, and regardless of the method, importance is not causation — it says what the model used, and 1.5's refund column would top every importance list while being an effect of churn, not a driver. I would re-run with permutation importance on a forest, report the spread across resamples, and word the result as 'features the model relies on'.",
        answer: [
          { t: "p", text: "MDI bias with the executed evidence, single-tree instability, and the importance-versus-causation caveat, each with its remedy." }
        ]
      }
    ]
  }
});
