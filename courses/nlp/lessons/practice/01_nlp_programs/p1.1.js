/* ============================================================================
   PRACTICE P1.1 — NLP and Text Processing Programs · 1
   ----------------------------------------------------------------------------
   ========================================================================= */
EC.receiveLesson({
 "id": "p1.1",
 "lede": "**25 programs** from NLP and Text Processing Programs. Read the title, write the program yourself, then open the published version and what it printed when it was run.",
 "objectives": [
  "Write each program from its title before opening the published version",
  "Predict the printed shapes and numbers before revealing the output",
  "Say which layer, loss or trick each program demonstrates and when you would reach for it",
  "Change one thing in each program — a shape, a hyperparameter — and predict what the output becomes"
 ],
 "prerequisites": [],
 "blocks": [
  {
   "t": "drill",
   "n": "701",
   "q": "Text Preprocessing Pipeline",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import re\n\ndef preprocess(text):\n    text = text.lower()\n    text = re.sub(r'http\\S+', '', text)           # Remove URLs\n    text = re.sub(r'[^a-zA-Z\\s]', '', text)       # Remove special chars\n    text = re.sub(r'\\s+', ' ', text).strip()       # Remove extra spaces\n    tokens = text.split()\n    return tokens\n\ntext = \"Check https://example.com! NLP is AWESOME #AI @2024\"\nprint(preprocess(text))\n# ['check', 'nlp', 'is', 'awesome', 'ai']"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "['check', 'nlp', 'is', 'awesome', 'ai']"
    },
    {
     "t": "p",
     "text": "The pattern `[^a-zA-Z\\s]` deletes every accented letter, digit and non-Latin script, so `café` becomes `caf`. Use `\\w` with Unicode, or keep the text and let a subword tokenizer handle it."
    }
   ],
   "kind": "program",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "702",
   "q": "Bag of Words",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import Counter\n\ndef bag_of_words(corpus):\n    vocab = set()\n    for doc in corpus:\n        vocab.update(doc.lower().split())\n    vocab = sorted(vocab)\n    \n    bow_matrix = []\n    for doc in corpus:\n        words = doc.lower().split()\n        counts = Counter(words)\n        bow_matrix.append([counts.get(w, 0) for w in vocab])\n    return bow_matrix, vocab\n\ncorpus = [\"I love NLP\", \"NLP is great\", \"I love deep learning\"]\nmatrix, vocab = bag_of_words(corpus)\nprint(f\"Vocab: {vocab}\")\nfor i, row in enumerate(matrix):\n    print(f\"Doc {i}: {row}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Vocab: ['deep', 'great', 'i', 'is', 'learning', 'love', 'nlp']\nDoc 0: [0, 0, 1, 0, 0, 1, 1]\nDoc 1: [0, 1, 0, 1, 0, 0, 1]\nDoc 2: [1, 0, 1, 0, 1, 1, 0]"
    },
    {
     "t": "p",
     "text": "The vector length equals the vocabulary size and word order is lost: \"dog bites man\" and \"man bites dog\" give identical vectors."
    }
   ],
   "kind": "program",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "703",
   "q": "TF-IDF from Scratch",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import math\nfrom collections import Counter\n\ndef compute_tfidf(corpus):\n    docs = [doc.lower().split() for doc in corpus]\n    vocab = sorted(set(w for doc in docs for w in doc))\n    N = len(docs)\n    \n    # IDF\n    idf = {}\n    for word in vocab:\n        df = sum(1 for doc in docs if word in doc)\n        idf[word] = math.log(N / (df + 1)) + 1\n    \n    # TF-IDF\n    tfidf_matrix = []\n    for doc in docs:\n        tf = Counter(doc)\n        total = len(doc)\n        row = [tf.get(w, 0) / total * idf[w] for w in vocab]\n        tfidf_matrix.append(row)\n    return tfidf_matrix, vocab\n\ncorpus = [\"the cat sat on the mat\", \"the dog sat on the log\", \"cats and dogs\"]\nmatrix, vocab = compute_tfidf(corpus)\nprint(f\"Vocab ({len(vocab)}): {vocab}\")\nfor i, row in enumerate(matrix):\n    top_words = sorted(zip(vocab, row), key=lambda x: -x[1])[:3]\n    print(f\"Doc {i} top words: {top_words}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Vocab (10): ['and', 'cat', 'cats', 'dog', 'dogs', 'log', 'mat', 'on', 'sat', 'the']\nDoc 0 top words: [('the', 0.3333333333333333), ('cat', 0.23424418468469405), ('mat', 0.23424418468469405)]\nDoc 1 top words: [('the', 0.3333333333333333), ('dog', 0.23424418468469405), ('log', 0.23424418468469405)]\nDoc 2 top words: [('and', 0.4684883693693881), ('cats', 0.4684883693693881), ('dogs', 0.4684883693693881)]"
    },
    {
     "t": "p",
     "text": "Compare with scikit-learn before relying on it: `TfidfVectorizer` uses a smoothed IDF, `ln((1+N)/(1+df)) + 1`, and L2-normalises each row, so its numbers differ from the textbook formula."
    }
   ],
   "kind": "program",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "704",
   "q": "Word2Vec Skip-gram (Simple)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import torch\nimport torch.nn as nn\nimport torch.nn.functional as F\ntorch.manual_seed(0)\n\ncorpus = (\"the king rules the land . the queen rules the land . \"\n          \"the dog chases the cat . the cat chases the mouse .\").split()\nvocab = sorted(set(corpus))\nidx = {w: i for i, w in enumerate(vocab)}\npairs = [(idx[corpus[i]], idx[corpus[j]])\n         for i in range(len(corpus)) for j in range(max(0, i - 2), min(len(corpus), i + 3)) if i != j]\ncentre, context = (torch.tensor(x) for x in zip(*pairs))\n\nclass SkipGram(nn.Module):\n    def __init__(self, vocab_size, dim):\n        super().__init__()\n        self.centre = nn.Embedding(vocab_size, dim)\n        self.context = nn.Embedding(vocab_size, dim)\n\n    def forward(self, c, o):                       # one logit per (centre, context) pair\n        return (self.centre(c) * self.context(o)).sum(-1)\n\nmodel = SkipGram(len(vocab), 16)\nopt = torch.optim.Adam(model.parameters(), lr=0.02)\nfor step in range(301):\n    negatives = torch.randint(0, len(vocab), (len(centre), 5))          # 5 noise words per pair\n    pos = F.logsigmoid(model(centre, context))\n    neg = F.logsigmoid(-model(centre[:, None], negatives)).sum(1)\n    loss = -(pos + neg).mean()\n    opt.zero_grad(); loss.backward(); opt.step()\n    if step % 100 == 0:\n        print(f\"step {step:3d}  loss {loss.item():.3f}\")\n\nv = F.normalize(model.centre.weight.detach(), dim=1)\nfor a, b in [(\"king\", \"queen\"), (\"king\", \"mouse\"), (\"dog\", \"cat\")]:\n    print(f\"cos({a}, {b}) = {(v[idx[a]] @ v[idx[b]]).item():.2f}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "step   0  loss 7.777\nstep 100  loss 2.152\nstep 200  loss 2.022\nstep 300  loss 2.023\ncos(king, queen) = 0.42\ncos(king, mouse) = 0.12\ncos(dog, cat) = 0.29"
    },
    {
     "t": "p",
     "text": "This trains with the negative-sampling loss. On a corpus of 24 tokens the cosines only show that the mechanism runs; Lesson 1.11 measures skip-gram on 4.6 million words."
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "705",
   "q": "N-gram Language Model",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import defaultdict, Counter\n\ndef build_ngram_model(text, n=2):\n    tokens = text.lower().split()\n    model = defaultdict(Counter)\n    for i in range(len(tokens) - n + 1):\n        context = tuple(tokens[i:i+n-1])\n        next_word = tokens[i+n-1]\n        model[context][next_word] += 1\n    # Convert to probabilities\n    for context in model:\n        total = sum(model[context].values())\n        model[context] = {w: c/total for w, c in model[context].items()}\n    return model\n\ntext = \"the cat sat on the mat the cat ate the food the dog sat on the log\"\nmodel = build_ngram_model(text, n=2)\nfor context, probs in list(model.items())[:5]:\n    print(f\"{context} → {probs}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "('the',) → {'cat': 0.3333333333333333, 'mat': 0.16666666666666666, 'food': 0.16666666666666666, 'dog': 0.16666666666666666, 'log': 0.16666666666666666}\n('cat',) → {'sat': 0.5, 'ate': 0.5}\n('sat',) → {'on': 1.0}\n('on',) → {'the': 1.0}\n('mat',) → {'the': 1.0}"
    },
    {
     "t": "p",
     "text": "An unseen n-gram gets probability zero without smoothing, and one zero makes the probability of the whole sentence zero."
    }
   ],
   "kind": "program",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "706",
   "q": "Text Classification with Naive Bayes (from scratch)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import defaultdict, Counter\nimport math\n\nclass NaiveBayesClassifier:\n    def __init__(self):\n        self.class_counts = Counter()\n        self.word_counts = defaultdict(Counter)\n        self.vocab = set()\n    \n    def fit(self, texts, labels):\n        for text, label in zip(texts, labels):\n            self.class_counts[label] += 1\n            for word in text.lower().split():\n                self.word_counts[label][word] += 1\n                self.vocab.add(word)\n    \n    def predict(self, text):\n        words = text.lower().split()\n        scores = {}\n        total = sum(self.class_counts.values())\n        for label in self.class_counts:\n            score = math.log(self.class_counts[label] / total)\n            total_words = sum(self.word_counts[label].values())\n            for word in words:\n                count = self.word_counts[label].get(word, 0) + 1  # Laplace\n                score += math.log(count / (total_words + len(self.vocab)))\n            scores[label] = score\n        return max(scores, key=scores.get)\n\ntexts = [\"great movie loved it\", \"terrible waste of time\", \"amazing film beautiful\",\n         \"horrible acting bad plot\", \"wonderful story great cast\", \"awful boring slow\"]\nlabels = [\"pos\", \"neg\", \"pos\", \"neg\", \"pos\", \"neg\"]\n\nnb = NaiveBayesClassifier()\nnb.fit(texts, labels)\nprint(nb.predict(\"great film loved the cast\"))        # pos\nprint(nb.predict(\"terrible boring waste\"))             # neg"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "pos\nneg"
    }
   ],
   "kind": "program",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "707",
   "q": "Sentiment Analysis Pipeline",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import re\nfrom collections import Counter\n\npositive_words = {\"good\", \"great\", \"excellent\", \"amazing\", \"wonderful\", \"love\", \"best\", \"happy\", \"fantastic\"}\nnegative_words = {\"bad\", \"terrible\", \"awful\", \"horrible\", \"worst\", \"hate\", \"boring\", \"poor\", \"ugly\"}\n\ndef sentiment_score(text):\n    words = set(re.sub(r'[^a-z\\s]', '', text.lower()).split())\n    pos = len(words & positive_words)\n    neg = len(words & negative_words)\n    total = pos + neg\n    if total == 0:\n        return 0.0, \"neutral\"\n    score = (pos - neg) / total\n    label = \"positive\" if score > 0 else (\"negative\" if score < 0 else \"neutral\")\n    return score, label\n\nreviews = [\n    \"This movie is great and amazing!\",\n    \"Terrible acting and horrible plot\",\n    \"The weather is okay today\",\n    \"Best restaurant, excellent food, love it\"\n]\nfor review in reviews:\n    score, label = sentiment_score(review)\n    print(f\"{label:>8s} ({score:+.2f}): {review}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "positive (+1.00): This movie is great and amazing!\nnegative (-1.00): Terrible acting and horrible plot\n neutral (+0.00): The weather is okay today\npositive (+1.00): Best restaurant, excellent food, love it"
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "708",
   "q": "Named Entity Recognition (Rule-based)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import re\n\ndef extract_entities(text):\n    entities = {\n        'EMAIL': re.findall(r'\\b[\\w.-]+@[\\w.-]+\\.\\w+\\b', text),\n        'PHONE': re.findall(r'\\b\\d{3}[-.]?\\d{3}[-.]?\\d{4}\\b', text),\n        'URL': re.findall(r'https?://\\S+', text),\n        'DATE': re.findall(r'\\b\\d{1,2}/\\d{1,2}/\\d{2,4}\\b', text),\n        'MONEY': re.findall(r'\\$[\\d,]+\\.?\\d*', text),\n        'HASHTAG': re.findall(r'#\\w+', text),\n    }\n    return {k: v for k, v in entities.items() if v}\n\ntext = \"\"\"Contact john@example.com or call 555-123-4567.\nVisit https://example.com for deals! Sale ends 12/25/2024.\nPrice: $49.99 #BlackFriday #Sale\"\"\"\n\nentities = extract_entities(text)\nfor etype, values in entities.items():\n    print(f\"{etype}: {values}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "EMAIL: ['john@example.com']\nPHONE: ['555-123-4567']\nURL: ['https://example.com']\nDATE: ['12/25/2024']\nMONEY: ['$49.99']\nHASHTAG: ['#BlackFriday', '#Sale']"
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "709",
   "q": "Levenshtein Distance (Edit Distance)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "def levenshtein(s1, s2):\n    m, n = len(s1), len(s2)\n    dp = [[0] * (n + 1) for _ in range(m + 1)]\n    for i in range(m + 1):\n        dp[i][0] = i\n    for j in range(n + 1):\n        dp[0][j] = j\n    for i in range(1, m + 1):\n        for j in range(1, n + 1):\n            cost = 0 if s1[i-1] == s2[j-1] else 1\n            dp[i][j] = min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + cost)\n    return dp[m][n]\n\npairs = [(\"kitten\", \"sitting\"), (\"saturday\", \"sunday\"), (\"python\", \"pytorch\")]\nfor a, b in pairs:\n    print(f\"'{a}' → '{b}': {levenshtein(a, b)} edits\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "'kitten' → 'sitting': 3 edits\n'saturday' → 'sunday': 3 edits\n'python' → 'pytorch': 4 edits"
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "710",
   "q": "Text Similarity (Jaccard & Cosine)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import Counter\nimport math\n\ndef jaccard_similarity(text1, text2):\n    s1, s2 = set(text1.lower().split()), set(text2.lower().split())\n    return len(s1 & s2) / len(s1 | s2)\n\ndef cosine_similarity_text(text1, text2):\n    c1, c2 = Counter(text1.lower().split()), Counter(text2.lower().split())\n    words = set(c1) | set(c2)\n    dot = sum(c1.get(w, 0) * c2.get(w, 0) for w in words)\n    mag1 = math.sqrt(sum(v**2 for v in c1.values()))\n    mag2 = math.sqrt(sum(v**2 for v in c2.values()))\n    return dot / (mag1 * mag2) if mag1 and mag2 else 0\n\nt1 = \"machine learning is great\"\nt2 = \"deep learning is awesome\"\nprint(f\"Jaccard: {jaccard_similarity(t1, t2):.4f}\")\nprint(f\"Cosine:  {cosine_similarity_text(t1, t2):.4f}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Jaccard: 0.3333\nCosine:  0.5000"
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "711",
   "q": "BPE Tokeniser (Simplified)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import Counter\n\ndef get_pairs(word):\n    return [(word[i], word[i+1]) for i in range(len(word)-1)]\n\ndef bpe_train(corpus, num_merges=10):\n    vocab = Counter()\n    for word in corpus:\n        vocab[' '.join(word) + ' </w>'] += 1\n    \n    merges = []\n    for _ in range(num_merges):\n        pairs = Counter()\n        for word, count in vocab.items():\n            symbols = word.split()\n            for i in range(len(symbols)-1):\n                pairs[(symbols[i], symbols[i+1])] += count\n        if not pairs:\n            break\n        best = max(pairs, key=pairs.get)\n        merges.append(best)\n        new_vocab = {}\n        bigram = ' '.join(best)\n        replacement = ''.join(best)\n        for word in vocab:\n            new_word = word.replace(bigram, replacement)\n            new_vocab[new_word] = vocab[word]\n        vocab = new_vocab\n    return merges, vocab\n\ncorpus = [\"low\", \"lower\", \"lowest\", \"new\", \"newer\", \"newest\"]\nmerges, vocab = bpe_train(corpus, num_merges=5)\nprint(\"Merges:\")\nfor m in merges:\n    print(f\"  {m[0]} + {m[1]} → {''.join(m)}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Merges:\n  w + e → we\n  l + o → lo\n  n + e → ne\n  w + </w> → w</w>\n  lo + we → lowe"
    }
   ],
   "kind": "program",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "712",
   "q": "BLEU Score",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import Counter\nimport math\n\ndef ngrams(tokens, n):\n    return Counter(tuple(tokens[i:i+n]) for i in range(len(tokens) - n + 1))\n\ndef bleu(reference, candidate, max_n=4, smooth=False):\n    ref, cand = reference.lower().split(), candidate.lower().split()\n    bp = min(1.0, math.exp(1 - len(ref) / len(cand)))\n    logs = []\n    for n in range(1, max_n + 1):\n        r, c = ngrams(ref, n), ngrams(cand, n)\n        matched = sum((c & r).values())            # & takes the minimum count: clipping\n        total = sum(c.values())\n        if smooth and n > 1:                       # add-one smoothing for n > 1\n            matched, total = matched + 1, total + 1\n        print(f\"   {n}-gram precision {matched}/{total}\")\n        if matched == 0:\n            return 0.0\n        logs.append(math.log(matched / total))\n    return bp * math.exp(sum(logs) / max_n)\n\nref, cand = \"the cat is on the mat\", \"the cat sits on the mat\"\nprint(f\"unsmoothed BLEU-4: {bleu(ref, cand):.4f}\")\nprint(f\"smoothed BLEU-4:   {bleu(ref, cand, smooth=True):.4f}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "   1-gram precision 5/6\n   2-gram precision 3/5\n   3-gram precision 1/4\n   4-gram precision 0/3\nunsmoothed BLEU-4: 0.0000\n   1-gram precision 5/6\n   2-gram precision 4/6\n   3-gram precision 2/5\n   4-gram precision 1/4\nsmoothed BLEU-4:   0.4855"
    },
    {
     "t": "p",
     "text": "Five of the six words match and the sentence is close to the reference, yet unsmoothed BLEU-4 is **zero** because no 4-gram matches. This is why sentence-level BLEU needs smoothing and why BLEU is normally reported for a whole test set."
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "713",
   "q": "ROUGE Score (Simplified)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import Counter\n\ndef rouge_n(reference, hypothesis, n=1):\n    def grams(text):\n        t = text.lower().split()\n        return Counter(tuple(t[i:i+n]) for i in range(len(t) - n + 1))\n    ref, hyp = grams(reference), grams(hypothesis)\n    overlap = sum((ref & hyp).values())            # clipped counts, not a set intersection\n    p = overlap / max(sum(hyp.values()), 1)\n    r = overlap / max(sum(ref.values()), 1)\n    f = 2 * p * r / (p + r) if overlap else 0.0\n    return p, r, f\n\nref = \"the cat is sitting on the mat\"\nhyp = \"the cat sat on the mat quietly\"\nfor n in (1, 2):\n    p, r, f = rouge_n(ref, hyp, n)\n    print(f\"ROUGE-{n}: P={p:.3f} R={r:.3f} F1={f:.3f}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "ROUGE-1: P=0.714 R=0.714 F1=0.714\nROUGE-2: P=0.500 R=0.500 F1=0.500"
    },
    {
     "t": "p",
     "text": "`Counter & Counter` takes the minimum count, so the repeated \"the\" counts twice. A set intersection would count it once and give 0.571 in place of 0.714."
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "714",
   "q": "Text Summarisation (Extractive)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import Counter\n\ndef extractive_summary(text, num_sentences=2):\n    sentences = text.split('. ')\n    words = text.lower().split()\n    word_freq = Counter(words)\n    \n    # Score sentences by word frequency\n    scores = []\n    for sent in sentences:\n        score = sum(word_freq.get(w.lower(), 0) for w in sent.split())\n        scores.append((score, sent))\n    \n    # Take top sentences in original order\n    top = sorted(scores, key=lambda x: -x[0])[:num_sentences]\n    top_sents = set(s[1] for s in top)\n    summary = [s for s in sentences if s in top_sents]\n    return '. '.join(summary)\n\ntext = \"\"\"Natural language processing is a field of AI. It deals with text and speech. \nNLP uses machine learning algorithms. Deep learning has improved NLP significantly. \nTransformers are the backbone of modern NLP. BERT and GPT are popular transformer models\"\"\"\nprint(extractive_summary(text, 2))"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Transformers are the backbone of modern NLP. BERT and GPT are popular transformer models"
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "715",
   "q": "Spell Checker",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import Counter\n\ndef build_spell_checker(words):\n    word_freq = Counter(words)\n    \n    def candidates(word):\n        alphabet = 'abcdefghijklmnopqrstuvwxyz'\n        splits = [(word[:i], word[i:]) for i in range(len(word)+1)]\n        deletes = [a + b[1:] for a, b in splits if b]\n        transposes = [a + b[1] + b[0] + b[2:] for a, b in splits if len(b) > 1]\n        replaces = [a + c + b[1:] for a, b in splits if b for c in alphabet]\n        inserts = [a + c + b for a, b in splits for c in alphabet]\n        return set(deletes + transposes + replaces + inserts)\n    \n    def correct(word):\n        word = word.lower()\n        if word in word_freq:\n            return word\n        cands = [w for w in candidates(word) if w in word_freq]\n        return max(cands, key=word_freq.get) if cands else word\n    \n    return correct\n\nknown_words = \"the quick brown fox jumps over the lazy dog python machine learning\".split()\nspell = build_spell_checker(known_words * 10)\nfor word in [\"pythn\", \"machne\", \"learing\"]:\n    print(f\"'{word}' → '{spell(word)}'\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "'pythn' → 'python'\n'machne' → 'machine'\n'learing' → 'learning'"
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "716",
   "q": "Keyword Extraction (TF-IDF based)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import math\nfrom collections import Counter\n\ndef extract_keywords(doc, corpus, top_k=5):\n    words = doc.lower().split()\n    tf = Counter(words)\n    total = len(words)\n    \n    keywords = []\n    stop_words = {\"the\", \"is\", \"a\", \"an\", \"in\", \"on\", \"at\", \"to\", \"for\", \"of\", \"and\", \"it\", \"with\"}\n    for word in set(words) - stop_words:\n        tf_score = tf[word] / total\n        df = sum(1 for d in corpus if word in d.lower())\n        idf = math.log(len(corpus) / (df + 1)) + 1\n        keywords.append((word, tf_score * idf))\n    \n    return sorted(keywords, key=lambda x: -x[1])[:top_k]\n\ncorpus = [\n    \"machine learning algorithms for data analysis\",\n    \"deep learning neural networks for image recognition\",\n    \"natural language processing with transformers\"\n]\nfor i, doc in enumerate(corpus):\n    kw = extract_keywords(doc, corpus, top_k=3)\n    print(f\"Doc {i}: {[(w, round(s, 4)) for w, s in kw]}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Doc 0: [('data', 0.2342), ('machine', 0.2342), ('analysis', 0.2342)]\nDoc 1: [('neural', 0.2008), ('deep', 0.2008), ('networks', 0.2008)]\nDoc 2: [('transformers', 0.2811), ('language', 0.2811), ('processing', 0.2811)]"
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "717",
   "q": "Language Detection (Character N-gram)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import Counter\n\ndef create_profile(text, n=3):\n    text = text.lower()\n    ngrams = [text[i:i+n] for i in range(len(text)-n+1)]\n    return Counter(ngrams)\n\ndef detect_language(text, profiles):\n    text_profile = create_profile(text)\n    scores = {}\n    for lang, profile in profiles.items():\n        common = set(text_profile) & set(profile)\n        scores[lang] = sum(min(text_profile[ng], profile[ng]) for ng in common)\n    return max(scores, key=scores.get)\n\n# Build profiles\nprofiles = {\n    'english': create_profile(\"the quick brown fox jumps over the lazy dog \" * 10),\n    'spanish': create_profile(\"el rápido zorro marrón salta sobre el perro perezoso \" * 10),\n    'french': create_profile(\"le rapide renard brun saute par dessus le chien paresseux \" * 10),\n}\n\ntests = [\"the cat is on the mat\", \"el gato está en la mesa\", \"le chat est sur la table\"]\nfor t in tests:\n    print(f\"'{t}' → {detect_language(t, profiles)}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "'the cat is on the mat' → english\n'el gato está en la mesa' → spanish\n'le chat est sur la table' → french"
    },
    {
     "t": "p",
     "text": "The profiles come from one sentence per language, so this only works on easy inputs. Real profiles use thousands of sentences and report a confidence."
    }
   ],
   "kind": "program",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "718",
   "q": "Text Augmentation",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import random\nrandom.seed(5)\n\ndef synonym_replace(text, synonyms, n=1):\n    words = text.split()\n    candidates = [i for i, w in enumerate(words) if w.lower() in synonyms]\n    for i in random.sample(candidates, min(n, len(candidates))):    # only replaceable positions\n        words[i] = random.choice(synonyms[words[i].lower()])\n    return \" \".join(words)\n\ndef random_swap(text):\n    words = text.split()\n    i, j = random.sample(range(len(words)), 2)\n    words[i], words[j] = words[j], words[i]\n    return \" \".join(words)\n\ndef random_deletion(text, p=0.1):\n    words = text.split()\n    return \" \".join(w for w in words if random.random() > p) or random.choice(words)\n\nsynonyms = {\"good\": [\"great\", \"excellent\", \"nice\"], \"fast\": [\"quick\", \"rapid\", \"swift\"]}\ntext = \"this is not a good and fast model\"\nprint(f\"original:  {text}\")\nprint(f\"synonym:   {synonym_replace(text, synonyms)}\")\nprint(f\"swap:      {random_swap(text)}\")\nfor _ in range(4):\n    out = random_deletion(text, p=0.3)\n    print(f\"deletion:  {out}\" + (\"\" if \"not\" in out.split() else \"     <- 'not' is gone: the label may have flipped\"))"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "original:  this is not a good and fast model\nsynonym:   this is not a good and swift model\nswap:      this is not a good fast and model\ndeletion:  this is not a good and\ndeletion:  is not a fast model\ndeletion:  is not a and fast\ndeletion:  this not a fast"
    },
    {
     "t": "p",
     "text": "Augmentation is safe only if the label survives. Deleting \"not\" reverses a sentiment label, so inspect a sample before training on augmented text."
    }
   ],
   "kind": "program",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "719",
   "q": "Semantic Similarity with Embeddings",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import numpy as np\nfrom sklearn.decomposition import TruncatedSVD\nfrom sklearn.feature_extraction.text import TfidfVectorizer\n\ndocs = [\"machine learning trains models on data\", \"deep learning trains neural models on data\",\n        \"a neural network is a deep learning model\", \"statistical learning fits models to data\",\n        \"the chef cooks pasta with tomato sauce\", \"bake the bread with flour and butter\",\n        \"tomato soup and fresh bread\", \"the recipe needs butter and flour\"]\ntfidf = TfidfVectorizer(stop_words=\"english\")\nX = tfidf.fit_transform(docs)\nsvd = TruncatedSVD(n_components=2, random_state=0).fit(X)\n\ndef embed(text):\n    return svd.transform(tfidf.transform([text]))[0]\n\ndef cos(a, b):\n    return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12))\n\npairs = [(\"machine learning\", \"neural network\"), (\"machine learning\", \"bread and butter\"), (\"tomato pasta\", \"flour\")]\nfor a, b in pairs:\n    sparse = (tfidf.transform([a]) @ tfidf.transform([b]).T).toarray()[0, 0]\n    print(f\"{a!r:20} vs {b!r:20} TF-IDF {sparse:.2f}   LSA {cos(embed(a), embed(b)):.2f}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "'machine learning'   vs 'neural network'     TF-IDF 0.00   LSA 1.00\n'machine learning'   vs 'bread and butter'   TF-IDF 0.00   LSA 0.00\n'tomato pasta'       vs 'flour'              TF-IDF 0.00   LSA 1.00"
    },
    {
     "t": "p",
     "text": "\"machine learning\" and \"neural network\" share no words, so TF-IDF scores them 0. LSA places them together because they occur with the same words across the documents. With only two components the space has room for about two topics, which is why the LSA scores come out as 0 or 1."
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "720",
   "q": "Beam Search Decoding",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import math\n\n# P(next | current) for a tiny language model\nP = {\"<s>\": {\"the\": 0.6, \"a\": 0.4},\n     \"the\": {\"dog\": 0.4, \"cat\": 0.35, \"nice\": 0.25},\n     \"a\":   {\"nice\": 0.9, \"dog\": 0.1},\n     \"nice\": {\"house\": 0.9, \"dog\": 0.1},\n     \"dog\": {\"</s>\": 1.0}, \"cat\": {\"</s>\": 1.0}, \"house\": {\"</s>\": 1.0}}\n\ndef beam_search(width, max_len=6):\n    beams, finished = [(0.0, [\"<s>\"])], []\n    for _ in range(max_len):\n        grown = [(score + math.log(p), seq + [w]) for score, seq in beams for w, p in P[seq[-1]].items()]\n        grown.sort(key=lambda b: -b[0])\n        beams = []\n        for score, seq in grown[:width]:\n            (finished if seq[-1] == \"</s>\" else beams).append((score, seq))   # finished beams stop growing\n        if not beams:\n            break\n    return max(finished)\n\nfor width in (1, 2, 3):\n    score, seq = beam_search(width)\n    print(f\"width {width}: {' '.join(seq[1:-1]):15} probability {math.exp(score):.3f}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "width 1: the dog         probability 0.240\nwidth 2: a nice house    probability 0.324\nwidth 3: a nice house    probability 0.324"
    },
    {
     "t": "p",
     "text": "Greedy search (width 1) takes \"the\" because 0.6 beats 0.4, and ends with a less probable sentence than width 2 finds."
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "721",
   "q": "Text Generation with Temperature Sampling",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import torch\nimport torch.nn.functional as F\ntorch.manual_seed(0)\n\ndef sample_with_temperature(logits, temperature=1.0, top_k=0, top_p=0.0):\n    logits = logits / temperature\n    \n    # Top-k filtering\n    if top_k > 0:\n        top_values, _ = torch.topk(logits, top_k)\n        logits[logits < top_values[-1]] = float('-inf')\n    \n    # Top-p (nucleus) filtering\n    if top_p > 0:\n        sorted_logits, sorted_indices = torch.sort(logits, descending=True)\n        cumulative_probs = torch.cumsum(F.softmax(sorted_logits, dim=-1), dim=-1)\n        mask = cumulative_probs > top_p\n        mask[..., 1:] = mask[..., :-1].clone()\n        mask[..., 0] = 0\n        logits[sorted_indices[mask]] = float('-inf')\n    \n    probs = F.softmax(logits, dim=-1)\n    return torch.multinomial(probs, 1).item()\n\nlogits = torch.randn(100)\nprint(\"Temperature sampling:\")\nfor temp in [0.1, 0.5, 1.0, 2.0]:\n    tokens = [sample_with_temperature(logits.clone(), temperature=temp) for _ in range(5)]\n    print(f\"  T={temp}: {tokens}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Temperature sampling:\n  T=0.1: [59, 59, 59, 59, 59]\n  T=0.5: [69, 69, 59, 59, 59]\n  T=1.0: [59, 57, 77, 19, 57]\n  T=2.0: [43, 33, 79, 5, 38]"
    }
   ],
   "kind": "program",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "722",
   "q": "Attention Visualisation",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import torch\nimport torch.nn as nn\nimport math\ntorch.manual_seed(0)\n\ndef attention_with_viz(Q, K, V, mask=None):\n    d_k = Q.size(-1)\n    scores = torch.matmul(Q, K.transpose(-2, -1)) / math.sqrt(d_k)\n    if mask is not None:\n        scores = scores.masked_fill(mask == 0, float('-inf'))\n    weights = torch.softmax(scores, dim=-1)\n    output = torch.matmul(weights, V)\n    return output, weights\n\nseq_len, d = 5, 16\nwords = [\"The\", \"cat\", \"sat\", \"on\", \"mat\"]\nQ = K = V = torch.randn(1, seq_len, d)\n_, attn = attention_with_viz(Q, K, V)\n\nprint(\"Attention matrix:\")\nprint(f\"{'':>6}\", end=\"\")\nfor w in words:\n    print(f\"{w:>6}\", end=\"\")\nprint()\nfor i, w in enumerate(words):\n    print(f\"{w:>6}\", end=\"\")\n    for j in range(seq_len):\n        print(f\"{attn[0, i, j]:.3f} \", end=\"\")\n    print()"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Attention matrix:\n         The   cat   sat    on   mat\n   The0.844 0.063 0.034 0.034 0.026\n   cat0.017 0.946 0.030 0.004 0.003\n   sat0.040 0.128 0.784 0.010 0.039\n    on0.002 0.001 0.001 0.995 0.001\n   mat0.006 0.002 0.008 0.006 0.978"
    }
   ],
   "kind": "program",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "723",
   "q": "Masked Language Model (MLM)",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import torch\nimport torch.nn as nn\nimport random\ntorch.manual_seed(0)\n\nclass SimpleMLM(nn.Module):\n    def __init__(self, vocab_size, d_model=64):\n        super().__init__()\n        self.embedding = nn.Embedding(vocab_size, d_model)\n        self.encoder = nn.TransformerEncoderLayer(d_model, nhead=4, batch_first=True)\n        self.head = nn.Linear(d_model, vocab_size)\n    \n    def forward(self, x):\n        emb = self.embedding(x)\n        encoded = self.encoder(emb)\n        return self.head(encoded)\n\ndef mask_tokens(input_ids, mask_prob=0.15, mask_token=0):\n    masked = input_ids.clone()\n    mask_positions = torch.rand(masked.shape) < mask_prob\n    masked[mask_positions] = mask_token\n    return masked, mask_positions\n\nvocab_size = 100\nmodel = SimpleMLM(vocab_size)\ninput_ids = torch.randint(1, vocab_size, (4, 20))\nmasked_input, mask_pos = mask_tokens(input_ids)\nlogits = model(masked_input)\nprint(f\"Input: {input_ids.shape}, Logits: {logits.shape}\")\nprint(f\"Masked positions: {mask_pos.sum().item()}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Input: torch.Size([4, 20]), Logits: torch.Size([4, 20, 100])\nMasked positions: 7"
    }
   ],
   "kind": "program",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "724",
   "q": "Causal (Autoregressive) Attention Mask",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import torch\n\ndef causal_mask(size):\n    mask = torch.triu(torch.ones(size, size), diagonal=1)\n    return mask == 0  # True = attend, False = mask\n\nmask = causal_mask(5)\nprint(\"Causal mask (True = can attend):\")\nwords = [\"I\", \"love\", \"deep\", \"learn\", \"ing\"]\nfor i, w in enumerate(words):\n    attended = [words[j] for j in range(5) if mask[i, j]]\n    print(f\"  '{w}' can see: {attended}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Causal mask (True = can attend):\n  'I' can see: ['I']\n  'love' can see: ['I', 'love']\n  'deep' can see: ['I', 'love', 'deep']\n  'learn' can see: ['I', 'love', 'deep', 'learn']\n  'ing' can see: ['I', 'love', 'deep', 'learn', 'ing']"
    }
   ],
   "kind": "program",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "725",
   "q": "Perplexity Calculation",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "import torch\nimport math\n\ndef perplexity(log_probs):\n    avg_neg_log_prob = -log_probs.mean().item()\n    return math.exp(avg_neg_log_prob)\n\n# Simulate model predictions\ntorch.manual_seed(42)\ngood_model_probs = torch.log(torch.tensor([0.8, 0.7, 0.9, 0.6, 0.85]))\nbad_model_probs = torch.log(torch.tensor([0.1, 0.2, 0.15, 0.05, 0.3]))\n\nprint(f\"Good model perplexity: {perplexity(good_model_probs):.2f}\")\nprint(f\"Bad model perplexity:  {perplexity(bad_model_probs):.2f}\")\nprint(\"Lower perplexity = better model\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "Good model perplexity: 1.31\nBad model perplexity:  7.40\nLower perplexity = better model"
    }
   ],
   "kind": "program",
   "level": "advanced"
  }
 ],
 "takeaways": [],
 "quiz": null,
 "interview": null
});
