/* ============================================================================
   NLP AND TRANSFORMERS — CURRICULUM
   ----------------------------------------------------------------------------
   Where a program could not run here — a missing model download, a service
   that is not local — the lesson says so.
   ========================================================================= */
(function () {
  EC.defineCourse({
    id: "nlp",
    title: "NLP and Transformers",
    short: "NLP",
    blurb: "Language from code points to a monitored service: classical NLP and its tasks, recurrent networks, the Transformer derived from the dot product and traced on real numbers, the modern stack, pretraining, fine-tuning and LoRA run on a CPU, sentence embeddings, multimodal models and fuzzy matching — then eight projects, the programs, and 120 interview questions.",

    trackLabels: { learn: "NLP and Transformers", practice: "Practice", interview: "Interview" },
    trackBlurbs: {
      learn: "The usual treatment, section by section — every matrix worked on a number, every program run.",
      practice: "The NLP programs with their output, answers folded away.",
      interview: "120 questions across NLP, Transformers, training, applications and operations, marked by level, with answers hidden until you ask."
    },

    published: ["0.1", "0.2", "0.3", "1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10", "1.11", "2.1", "2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "2.8", "2.9", "2.10", "3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "3.9", "3.10", "4.1", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "4.8", "4.9", "4.10", "5.1", "5.2", "5.3", "5.4", "5.5", "5.6", "5.7", "5.8", "5.9", "5.10", "5.11", "5.12", "6.1", "6.2", "6.3", "6.4", "6.5", "6.6", "6.7", "7.1", "7.2", "7.3", "7.4", "7.5", "7.6", "7.7", "7.8", "8.1", "8.2", "8.3", "8.4", "8.5", "8.6", "9.1", "9.2", "9.3", "9.4", "9.5", "10.1", "10.2", "10.3", "10.4", "10.5", "10.6", "10.7", "10.8", "i1.1", "i1.2", "i1.3", "i1.4", "i1.5", "i1.6", "p1.1", "p1.2"],

    modules: [

      /* ================================================================
  M0
         ================================================================ */
      {
        id: "start",
        short: "M0",
        numFrom: 0,
        dir: "00_start",
        phase: "Phase 0 · Start here",
        title: "Language as Data",
        blurb: "What makes language hard for a computer, how text is stored and cleaned in Python, and how to look at a corpus before modelling it. Start here if you are new to NLP; skip it if you already clean and explore text every week.",
        outcome: "You can load, clean and describe a text collection, and name the levels at which a sentence can be analysed.",
        lessons: [
          { id: "0.1", title: "What NLP Is, and Why Language Is Hard", difficulty: "foundation", minutes: 25, tier: "must",
            summary: "Understanding against generation, the levels of language from sounds to intentions, five kinds of ambiguity run through real tools, and the four ways NLP systems have been built.",
            keywords: ["nlp", "ambiguity", "syntax", "semantics", "pragmatics", "nlu", "nlg"] },
          { id: "0.2", title: "Text in Python: Unicode, Strings and Regular Expressions", difficulty: "foundation", minutes: 30, tier: "must",
            summary: "Code points, bytes and normal forms, the two strings that look equal and are not, regular expressions that hold up on real text, and a cleaning function with tests.",
            keywords: ["unicode", "utf-8", "normalization", "nfkc", "regex", "cleaning", "emoji"] },
          { id: "0.3", title: "Looking at a Corpus Before You Model It", difficulty: "foundation", minutes: 28, tier: "must",
            summary: "Word counts and Zipf's law, lengths, duplicates and leakage, and measuring whether two people agree on the labels.",
            keywords: ["corpus", "zipf", "exploratory analysis", "duplicates", "leakage", "annotation", "cohen kappa"] }
        ]
      },

      /* ================================================================
  M1 ·  §1–8
         ================================================================ */
      {
        id: "foundations",
        short: "M1",
        numFrom: 1,
        dir: "01_foundations",
        phase: "Phase 1 · Classical NLP",
        title: "Text, Tokens and Vectors",
        blurb: "The NLP pipeline and what each stage costs, preprocessing decisions that change the answer, tokenisation from whitespace to BPE with the merges computed by hand, bag of words and TF-IDF worked on a corpus you can check, n-gram language models with their smoothing, word embeddings and the geometry that makes them useful, named entity recognition and the tagging schemes, then part-of-speech tags and dependency parses.",
        outcome: "You can turn raw text into a representation a model can use, and say what every step threw away.",
        lessons: [
          { id: "1.1", title: "The NLP Pipeline", difficulty: "foundation", minutes: 28, tier: "must",
            summary: "What natural language processing is, the stages from raw text to a decision, where each stage can fail, and why modern pipelines skip most of the classical steps.",
            keywords: ["nlp", "pipeline", "corpus", "document", "token", "vocabulary", "ambiguity"] },
          { id: "1.2", title: "Text Preprocessing", difficulty: "foundation", minutes: 32, tier: "must",
            summary: "Lowercasing, punctuation, stop words, stemming and lemmatisation — each with what it gains and what it destroys, and the tasks where each is wrong.",
            keywords: ["preprocessing", "lowercase", "stopwords", "stemming", "lemmatization", "normalization", "regex"] },
          { id: "1.3", title: "Tokenisation In Depth", difficulty: "core", minutes: 36, tier: "must",
            summary: "Word, character and subword tokenisation; BPE merges computed by hand on a small corpus; WordPiece and SentencePiece; and why the vocabulary size is the decision that matters.",
            keywords: ["tokenization", "bpe", "wordpiece", "sentencepiece", "subword", "vocabulary", "oov"] },
          { id: "1.4", title: "Bag of Words and TF-IDF", difficulty: "foundation", minutes: 32, tier: "must",
            summary: "The document-term matrix, why raw counts mislead, and TF-IDF derived and computed on a corpus small enough to verify every number.",
            keywords: ["bag of words", "tf-idf", "document term matrix", "sparse", "idf", "count vectorizer"] },
          { id: "1.5", title: "N-grams and Classical Language Models", difficulty: "core", minutes: 32, tier: "must",
            summary: "The Markov assumption, maximum-likelihood n-gram probabilities, why unseen n-grams break everything, and the smoothing that fixes it — with perplexity as the judge.",
            keywords: ["n-gram", "markov", "language model", "smoothing", "laplace", "backoff", "perplexity"] },
          { id: "1.6", title: "Word Embeddings", difficulty: "core", minutes: 36, tier: "must",
            summary: "Word2Vec's CBOW and skip-gram objectives, negative sampling, GloVe's co-occurrence factorisation and FastText's subwords — and the geometry that makes the analogy work.",
            keywords: ["word2vec", "cbow", "skip-gram", "glove", "fasttext", "negative sampling", "analogy", "cosine"] },
          { id: "1.7", title: "Named Entity Recognition", difficulty: "core", minutes: 32, tier: "must",
            summary: "The entity types, BIO and BIOES tagging schemes, the rule-based, CRF and neural approaches, and the span-level evaluation that a token-level score hides.",
            keywords: ["ner", "bio", "bioes", "entity", "crf", "span", "gazetteer"] },
          { id: "1.8", title: "POS Tagging and Dependency Parsing", difficulty: "core", minutes: 30, tier: "should",
            summary: "The universal tag set, why tagging is ambiguous, dependency relations and the parse tree, and what a parse buys you that a bag of words cannot.",
            keywords: ["pos tagging", "dependency parsing", "universal tags", "head", "arc", "treebank", "constituency"] },
          { id: "1.9", title: "Morphology, Chunking and Constituency Parsing", difficulty: "core", minutes: 32, tier: "should",
            summary: "How words are built from parts, finding phrases with a chunk grammar and a trained chunker, and a probabilistic CKY parser written and checked by hand.",
            keywords: ["morphology", "morpheme", "chunking", "constituency", "cky", "pcfg", "parse tree"] },
          { id: "1.10", title: "Word Senses, Semantic Roles and Pragmatics", difficulty: "core", minutes: 30, tier: "should",
            summary: "WordNet and the first-sense baseline, Lesk and contextual vectors for sense disambiguation, who did what to whom, and the meaning that is not in the words.",
            keywords: ["word sense disambiguation", "wordnet", "lesk", "semantic role labeling", "propbank", "pragmatics"] },
          { id: "1.11", title: "Training Word Vectors: CBOW, Skip-gram, Hierarchical Softmax and GloVe", difficulty: "advanced", minutes: 38, tier: "should",
            summary: "A Huffman tree and its probabilities, skip-gram, GloVe and PPMI with SVD trained on the same 4.6 million words, and a fair comparison of the results.",
            keywords: ["cbow", "skip-gram", "hierarchical softmax", "huffman", "glove", "ppmi", "fasttext", "analogy"] }
        ]
      },

      /* ================================================================
  M2 ·  §9–16
         ================================================================ */
      {
        id: "tasks",
        short: "M2",
        numFrom: 2,
        dir: "02_tasks",
        phase: "Phase 1 · Classical NLP",
        title: "The Task Catalogue",
        blurb: "The tasks the classical field is built around — classification and the sentiment special case, topic models and what they actually find, similarity and semantic search, sequence labelling, the two kinds of summarisation, machine translation before and after neural models, and question answering — each with the metric that judges it and the baseline it must beat.",
        outcome: "You can pick the right formulation for a language problem, and name the metric and baseline before you build anything.",
        lessons: [
          { id: "2.1", title: "Text Classification", difficulty: "core", minutes: 32, tier: "must",
            summary: "The formulation, Naive Bayes worked by hand, linear models on TF-IDF, and the neural approaches — with the class imbalance that decides which metric you can trust.",
            keywords: ["classification", "naive bayes", "logistic regression", "tf-idf", "imbalance", "macro f1"] },
          { id: "2.2", title: "Sentiment Analysis", difficulty: "core", minutes: 28, tier: "must",
            summary: "Lexicon methods and where they fail, aspect-based sentiment, and the hard cases — negation, sarcasm, comparatives — that every approach still gets wrong.",
            keywords: ["sentiment", "polarity", "lexicon", "vader", "aspect based", "negation", "sarcasm"] },
          { id: "2.3", title: "Topic Modelling", difficulty: "core", minutes: 32, tier: "should",
            summary: "LDA's generative story, what a topic actually is, how to choose the number of topics, coherence as an evaluation, and NMF as the simpler alternative.",
            keywords: ["topic modeling", "lda", "dirichlet", "nmf", "coherence", "perplexity", "unsupervised"] },
          { id: "2.4", title: "Text Similarity and Semantic Search", difficulty: "core", minutes: 32, tier: "must",
            summary: "Lexical against semantic similarity, sentence embeddings, cosine as the default and its assumptions, and the vector index that makes search over millions feasible.",
            keywords: ["similarity", "cosine", "sentence embeddings", "semantic search", "faiss", "ann", "bi-encoder"] },
          { id: "2.5", title: "Sequence Labelling", difficulty: "core", minutes: 28, tier: "should",
            summary: "The tasks that assign a label per token, the CRF that models transitions between them, and Viterbi decoding — with the constraints a CRF enforces that a softmax cannot.",
            keywords: ["sequence labeling", "crf", "viterbi", "transition", "chunking", "bio", "token classification"] },
          { id: "2.6", title: "Text Summarisation", difficulty: "core", minutes: 30, tier: "should",
            summary: "Extractive scoring and selection against abstractive generation, the ROUGE family and what it misses, and the factuality problem that abstractive methods introduced.",
            keywords: ["summarization", "extractive", "abstractive", "rouge", "textrank", "factuality", "hallucination"] },
          { id: "2.7", title: "Machine Translation", difficulty: "core", minutes: 30, tier: "should",
            summary: "Rule-based, statistical and neural translation; the alignment problem that attention solved; BLEU and its well-known limits; and why translation drove the transformer.",
            keywords: ["machine translation", "smt", "nmt", "alignment", "bleu", "seq2seq", "parallel corpus"] },
          { id: "2.8", title: "Question Answering", difficulty: "core", minutes: 30, tier: "should",
            summary: "Extractive QA as span prediction, open-domain QA as retrieve-then-read, generative QA, and the exact-match and F1 metrics that judge them.",
            keywords: ["question answering", "squad", "span", "extractive", "open domain", "retriever", "reader", "exact match"] },
          { id: "2.9", title: "Distance and Similarity: The Whole Family", difficulty: "core", minutes: 34, tier: "should",
            summary: "The Lp family at three values of p and the shape of each unit ball; why cosine, dot product and Euclidean rank identically on normalised vectors and why no index offers cosine; Mahalanobis and whitening on correlated features; KL against Jensen-Shannon against Wasserstein for drift; Canberra, Bray-Curtis, Haversine and Gower for counts, compositions, coordinates and mixed records; and distance concentration measured from 2 to 1,000 dimensions.",
            keywords: ["distance", "metric", "minkowski", "manhattan", "chebyshev", "cosine", "mips", "mahalanobis", "whitening", "kl divergence", "jensen-shannon", "wasserstein", "canberra", "bray-curtis", "haversine", "gower", "curse of dimensionality"] },
          { id: "2.10", title: "Classical Text Classifiers Compared", difficulty: "core", minutes: 32, tier: "must",
            summary: "Naive Bayes, logistic regression, a linear SVM, a tree and a random forest on the same news items: features, learning curves, cross-validation, and an honest significance check.",
            keywords: ["naive bayes", "svm", "random forest", "cross-validation", "grid search", "n-grams", "bootstrap"] }
        ]
      },

      /* ================================================================
  M3 ·  §17–26
         ================================================================ */
      {
        id: "tooling",
        short: "M3",
        numFrom: 3,
        dir: "03_tooling",
        phase: "Phase 1 · Classical NLP",
        title: "Tooling, Evaluation and Neural Sequence Models",
        blurb: "The libraries the field actually uses — spaCy's pipeline model, NLTK's teaching toolkit, HuggingFace's abstractions — then the metrics that judge every task, the shape of a production pipeline, contextual embeddings as the bridge to transformers, and the four tasks this module closes on: coreference, relation extraction, inference and augmentation. Two lessons on recurrent networks and sequence-to-sequence models lead into the Transformer.",
        outcome: "You can build an NLP pipeline that ships, and defend every metric on its dashboard.",
        lessons: [
          { id: "3.1", title: "NLP with spaCy", difficulty: "core", minutes: 30, tier: "must",
            summary: "The Doc, Token and Span objects, the pipeline components and how to add one, the matcher, and why spaCy is the production default.",
            keywords: ["spacy", "doc", "token", "span", "pipeline", "matcher", "nlp object"] },
          { id: "3.2", title: "NLP with NLTK", difficulty: "foundation", minutes: 26, tier: "should",
            summary: "Corpora, tokenisers, stemmers and the WordNet interface — what NLTK is good for, and the boundary where you should reach for something else.",
            keywords: ["nltk", "corpus", "wordnet", "punkt", "stemmer", "concordance", "collocations"] },
          { id: "3.3", title: "HuggingFace Transformers for NLP", difficulty: "core", minutes: 34, tier: "must",
            summary: "The pipeline abstraction, AutoTokenizer and AutoModel, what the tokeniser returns and why, fine-tuning with the Trainer, and the datasets library.",
            keywords: ["huggingface", "transformers", "pipeline", "autotokenizer", "automodel", "trainer", "datasets"] },
          { id: "3.4", title: "NLP Evaluation Metrics", difficulty: "core", minutes: 32, tier: "must",
            summary: "Accuracy, precision, recall and F1 with their averaging choices; BLEU, ROUGE and METEOR; perplexity; BERTScore — each computed, with what it cannot see.",
            keywords: ["metrics", "f1", "macro", "micro", "bleu", "rouge", "meteor", "perplexity", "bertscore"] },
          { id: "3.5", title: "Production NLP Pipelines", difficulty: "advanced", minutes: 32, tier: "should",
            summary: "Batching and caching, model serving, latency budgets, monitoring for drift in text distributions, and the preprocessing that must match between training and serving.",
            keywords: ["production", "serving", "batching", "caching", "latency", "drift", "skew", "monitoring"] },
          { id: "3.6", title: "Contextual Embeddings and ELMo", difficulty: "core", minutes: 28, tier: "should",
            summary: "Why one vector per word type is wrong, ELMo's bidirectional language model, and the shift from static to contextual representations that made transformers inevitable.",
            keywords: ["contextual embeddings", "elmo", "polysemy", "bilm", "static embeddings", "context"] },
          { id: "3.7", title: "Coreference Resolution and Relation Extraction", difficulty: "advanced", minutes: 30, tier: "should",
            summary: "Mentions, clusters and the mention-pair model; relation extraction as classification over entity pairs; distant supervision and the noise it introduces.",
            keywords: ["coreference", "mention", "cluster", "anaphora", "relation extraction", "distant supervision", "triple"] },
          { id: "3.8", title: "Natural Language Inference and Text Augmentation", difficulty: "advanced", minutes: 30, tier: "should",
            summary: "Entailment, contradiction and neutral as a task and as a tool; then the augmentation methods — synonym replacement, back-translation, EDA — and when each is safe.",
            keywords: ["nli", "entailment", "contradiction", "snli", "augmentation", "back translation", "eda", "synonym"] },
          { id: "3.9", title: "Recurrent Networks for Text: RNN, LSTM, GRU and BiLSTM", difficulty: "core", minutes: 36, tier: "must",
            summary: "One recurrent step by hand, padding and packing, vanishing gradients measured, sentence classification against a simple baseline, and tagging in both directions.",
            keywords: ["rnn", "lstm", "gru", "bilstm", "vanishing gradient", "padding", "sequence labeling", "attention pooling"] },
          { id: "3.10", title: "Sequence to Sequence: Teacher Forcing, Attention and Beam Search", difficulty: "core", minutes: 38, tier: "must",
            summary: "An encoder-decoder that rewrites dates, with and without attention; what teacher forcing hides; and beam search on a toy table and a real translation model.",
            keywords: ["seq2seq", "encoder-decoder", "teacher forcing", "exposure bias", "attention", "beam search", "length penalty"] }
        ]
      },

      /* ================================================================
  M4 ·  §1–11
         ================================================================ */
      {
        id: "transformer",
        short: "M4",
        numFrom: 4,
        dir: "04_transformer",
        phase: "Phase 2 · The transformer",
        title: "The Transformer, Derived",
        blurb: "The architecture built from the bottom: why recurrence had to go, embeddings and position, scaled dot-product attention derived from the dot product with every shape named, multi-head as a partition rather than an addition, the masks that make a decoder causal and a cross-attention possible, the feed-forward network that does most of the computing, the blocks assembled, tokenisation and position in depth, and the parameter count computed exactly.",
        outcome: "You can derive attention from scratch, draw every shape in a transformer block, and compute its parameter count without looking anything up.",
        lessons: [
          { id: "4.1", title: "Why Transformers, and the Shape of One", difficulty: "core", minutes: 28, tier: "must",
            summary: "The three costs of recurrence, which of them attention alone solved, and the encoder-decoder diagram with every component named before any of it is derived.",
            keywords: ["transformer", "recurrence", "parallel", "encoder", "decoder", "attention is all you need"] },
          { id: "4.2", title: "Input Embeddings and Positional Encoding", difficulty: "core", minutes: 30, tier: "must",
            summary: "Token embeddings, the √d_model scaling and why it is there, and sinusoidal positional encoding computed on real positions — plus the permutation argument that makes it necessary.",
            keywords: ["embedding", "positional encoding", "sinusoidal", "scaling", "permutation", "d_model"] },
          { id: "4.3", title: "Self-Attention, Derived in Full", difficulty: "core", minutes: 38, tier: "must",
            summary: "Query, key and value as projections, the dot product as similarity, why the √d_k division is not optional, the softmax, and the weighted sum — every shape at every step.",
            keywords: ["self-attention", "query", "key", "value", "scaled dot product", "softmax", "sqrt dk"] },
          { id: "4.4", title: "Multi-Head Attention", difficulty: "core", minutes: 30, tier: "must",
            summary: "Several attentions in parallel on partitioned projections, the concatenation and output projection, and why the parameter count does not change with head count.",
            keywords: ["multi-head", "heads", "d_k", "concat", "w_o", "partition", "subspace"] },
          { id: "4.5", title: "Masked and Cross-Attention", difficulty: "core", minutes: 32, tier: "must",
            summary: "The causal mask as −inf before the softmax, padding masks and why they differ, and cross-attention with queries from the decoder and keys and values from the encoder.",
            keywords: ["causal mask", "look-ahead", "padding mask", "cross-attention", "encoder-decoder attention", "triu"] },
          { id: "4.6", title: "The Feed-Forward Network, Residuals and Norm", difficulty: "core", minutes: 30, tier: "must",
            summary: "The position-wise FFN with its 4× expansion, GELU and SwiGLU, the residual connection, and LayerNorm against RMSNorm with pre-norm and post-norm placement.",
            keywords: ["ffn", "position-wise", "gelu", "swiglu", "residual", "layernorm", "rmsnorm", "pre-norm"] },
          { id: "4.7", title: "Encoder and Decoder Blocks", difficulty: "core", minutes: 28, tier: "must",
            summary: "The two sub-layers of an encoder block and the three of a decoder block, assembled and stacked, with the shapes that let them repeat.",
            keywords: ["encoder block", "decoder block", "sublayer", "stack", "residual stream", "n layers"] },
          { id: "4.8", title: "Tokenisation Deep Dive", difficulty: "core", minutes: 32, tier: "must",
            summary: "BPE, WordPiece and SentencePiece compared on the same text, special tokens, the vocabulary-size trade-off, and the tokeniser decisions that surface as model behaviour.",
            keywords: ["bpe", "wordpiece", "sentencepiece", "unigram", "special tokens", "vocabulary size", "fertility"] },
          { id: "4.9", title: "Positional Encoding Deep Dive", difficulty: "advanced", minutes: 34, tier: "must",
            summary: "Sinusoidal, learned, relative, RoPE and ALiBi — what each encodes, how each extrapolates beyond the training length, and why RoPE became the default.",
            keywords: ["rope", "alibi", "relative position", "learned position", "extrapolation", "rotation", "interpolation"] },
          { id: "4.10", title: "Parameter Count", difficulty: "core", minutes: 26, tier: "must",
            summary: "Every weight in a transformer counted — embeddings, attention projections, the FFN, norms — with the formula checked against a real model's reported size.",
            keywords: ["parameter count", "formula", "embedding", "projection", "ffn", "tied weights", "model size"] }
        ]
      },

      /* ================================================================
  M5 ·  §12–25
         ================================================================ */
      {
        id: "modern",
        short: "M5",
        numFrom: 5,
        dir: "05_modern",
        phase: "Phase 2 · The transformer",
        title: "The Modern Stack",
        blurb: "What the field did to the 2017 design: the three families and their objectives, the attention optimisations from Flash to GQA, the inference tricks that make serving affordable, scaling laws and what emerges, the whole thing built in PyTorch, HuggingFace in practice, vision transformers, a prompt traced from text to response, multimodal transformers, mixture of experts, state space models, and the long-context and distributed-training techniques.",
        outcome: "You can explain any component of a current large model — why it exists, what it costs, and what it replaced.",
        lessons: [
          { id: "5.1", title: "BERT, GPT and T5", difficulty: "core", minutes: 34, tier: "must",
            summary: "Encoder-only, decoder-only and encoder-decoder — the masking, the pretraining objective and the tasks each suits, and why decoder-only won at scale.",
            keywords: ["bert", "gpt", "t5", "mlm", "causal lm", "span corruption", "encoder-only", "decoder-only"] },
          { id: "5.2", title: "Attention Optimisations", difficulty: "advanced", minutes: 34, tier: "must",
            summary: "Flash Attention's tiling and why it is exact rather than an approximation, sparse and linear attention, and MQA, GQA and MLA with the KV-cache arithmetic.",
            keywords: ["flash attention", "tiling", "sparse attention", "linear attention", "mqa", "gqa", "mla", "kv cache"] },
          { id: "5.3", title: "Inference Optimisations", difficulty: "advanced", minutes: 32, tier: "must",
            summary: "The KV cache and its memory cost, speculative decoding, continuous batching and PagedAttention, quantisation for serving, and why generation is memory-bound.",
            keywords: ["kv cache", "speculative decoding", "vllm", "paged attention", "continuous batching", "quantization", "memory bound"] },
          { id: "5.4", title: "Scaling Laws and Emergent Abilities", difficulty: "advanced", minutes: 28, tier: "should",
            summary: "The power-law relationship between loss, parameters and data, Chinchilla's correction to the compute allocation, and what is and is not meant by emergence.",
            keywords: ["scaling laws", "chinchilla", "compute optimal", "power law", "emergence", "tokens per parameter"] },
          { id: "5.5", title: "A Transformer from Scratch in PyTorch", difficulty: "advanced", minutes: 38, tier: "must",
            summary: "The implementation assembled and run — attention, the block, the stack, the masks and the training step — with the output it printed.",
            keywords: ["pytorch", "from scratch", "nn.module", "implementation", "forward", "mask", "training loop"] },
          { id: "5.6", title: "HuggingFace in Practice", difficulty: "core", minutes: 30, tier: "must",
            summary: "Loading a model and tokeniser, what the tokeniser's output dictionary contains, generation parameters, and fine-tuning with the Trainer API.",
            keywords: ["huggingface", "from_pretrained", "generate", "attention_mask", "trainer", "peft", "fine-tuning"] },
          { id: "5.7", title: "Vision Transformers", difficulty: "core", minutes: 28, tier: "should",
            summary: "Patches as tokens, the class token and position embeddings, the data requirement that made ViT lose to CNNs at small scale, and what changed with more data.",
            keywords: ["vit", "patch embedding", "class token", "image classification", "inductive bias", "data hungry"] },
          { id: "5.8", title: "A Prompt, Traced End to End", difficulty: "advanced", minutes: 36, tier: "must",
            summary: "Everything between the text you type and the text that comes back — tokenisation, the forward pass, the logits, sampling, the KV cache and the loop that repeats it.",
            keywords: ["prompt", "generation", "logits", "sampling", "temperature", "top-p", "kv cache", "autoregressive"] },
          { id: "5.9", title: "Multimodal Transformers", difficulty: "advanced", minutes: 26, tier: "should",
            summary: "How images, audio and text become one token sequence, the fusion strategies, and the projection layer that joins a vision encoder to a language model.",
            keywords: ["multimodal", "fusion", "projection", "vision encoder", "cross-attention", "token sequence"] },
          { id: "5.10", title: "Mixture of Experts", difficulty: "advanced", minutes: 32, tier: "should",
            summary: "Replacing the FFN with routed experts, the gating network, why total and active parameters diverge, and the load-balancing loss that stops a router collapsing.",
            keywords: ["moe", "expert", "router", "gating", "top-k", "load balancing", "sparse", "active parameters"] },
          { id: "5.11", title: "State Space Models: Mamba and S4", difficulty: "advanced", minutes: 32, tier: "should",
            summary: "The recurrence that is also a convolution, selective state spaces, linear scaling in sequence length, and the trade against attention's content-based retrieval.",
            keywords: ["mamba", "s4", "state space", "ssm", "selective", "linear scaling", "recurrence", "convolution"] },
          { id: "5.12", title: "Long Context and Training at Scale", difficulty: "advanced", minutes: 34, tier: "should",
            summary: "Ring attention, Infini-Attention and position interpolation; then the training recipe — AdamW, warmup, data and tensor parallelism, ZeRO and the checkpointing that must survive it.",
            keywords: ["long context", "ring attention", "infini-attention", "interpolation", "zero", "fsdp", "tensor parallel", "adamw"] }
        ]
      },

      /* ================================================================
         M6 · 02a + 02b + 02c
         ================================================================ */
      {
        id: "worked",
        short: "M6",
        numFrom: 6,
        dir: "06_worked",
        phase: "Phase 3 · Worked end to end",
        title: "Every Number, Twice",
        blurb: "The three worked examples, reproduced. A decoder-only forward pass where a four-dimensional toy model is carried from tokens to a next-word probability with every matrix printed; the cheatsheet that explains each component as what, when-and-why, and how; then the full encoder-decoder traced on one translation — sinusoidal position by hand, encoder self-attention, causal masking, cross-attention, teacher forcing and the loss.",
        outcome: "You have seen every matrix in a transformer with real numbers in it, and can reproduce them in NumPy.",
        lessons: [
          { id: "6.1", title: "The Toy Model: Tokenise, Embed, Position", difficulty: "core", minutes: 30, tier: "must",
            summary: "A four-dimensional model small enough to print: the vocabulary, the embedding lookup, and sinusoidal position added — with every number the common form gives, checked.",
            keywords: ["toy model", "d_model", "embedding lookup", "positional encoding", "worked example", "numpy"] },
          { id: "6.2", title: "Self-Attention on Real Numbers", difficulty: "core", minutes: 38, tier: "must",
            summary: "Q, K and V computed from the actual weight matrices, the score matrix, the scaling, the softmax and the weighted sum — plus where the projections come from and what they are for.",
            keywords: ["attention", "q k v", "score matrix", "softmax", "weighted sum", "projection", "worked"] },
          { id: "6.3", title: "Residual, Norm, FFN and the LM Head", difficulty: "core", minutes: 34, tier: "must",
            summary: "The rest of the block on the same numbers — both residual-and-norm steps, the feed-forward network, the language-model head, the softmax over the vocabulary, and the autoregressive loop.",
            keywords: ["residual", "layernorm", "ffn", "lm head", "logits", "softmax", "autoregression", "greedy"] },
          { id: "6.4", title: "The Whole Stack: What, When-Why, How", difficulty: "core", minutes: 36, tier: "should",
            summary: "The cheatsheet in one lesson — every component from tokenisation to interpretability given a plain-words purpose, the situation that calls for it, and its mechanism.",
            keywords: ["cheatsheet", "overview", "swiglu", "rmsnorm", "rope", "moe", "interpretability", "recap"] },
          { id: "6.5", title: "The Encoder, Traced", difficulty: "advanced", minutes: 34, tier: "must",
            summary: "Reading 'I love AI' — the embeddings, sinusoidal position computed by hand, encoder self-attention with every matrix printed, and the encoder output the decoder will attend to.",
            keywords: ["encoder", "trace", "translation", "self-attention", "sinusoidal", "memory", "worked"] },
          { id: "6.6", title: "The Decoder, Cross-Attention and the Loss", difficulty: "advanced", minutes: 36, tier: "must",
            summary: "Writing the German — causal masking on the decoder's self-attention, cross-attention with Q from the decoder and K and V from the encoder, teacher forcing, and the cross-entropy that training minimises.",
            keywords: ["decoder", "causal mask", "cross-attention", "teacher forcing", "cross-entropy", "loss", "trace"] },
          { id: "6.7", title: "Inference, and the Complete Trace", difficulty: "advanced", minutes: 34, tier: "must",
            summary: "The greedy decoding loop with no teacher, the runnable NumPy that reproduces every matrix in the lesson, and the whole pipeline laid out in one table.",
            keywords: ["inference", "greedy decoding", "numpy", "reproduce", "complete trace", "pipeline", "recap"] }
        ]
      },

      /* ================================================================
  M7 ·
         ================================================================ */
      {
        id: "multimodal",
        short: "M7",
        numFrom: 7,
        dir: "07_multimodal",
        phase: "Phase 4 · Beyond text",
        title: "Multimodal AI",
        blurb: "What happens when the token sequence is not only text: the fusion strategies, CLIP's contrastive objective and the shared embedding space it produces, vision-language models and how a vision encoder is joined to a language model, image generation, audio and video, multimodal retrieval, document understanding, and the metrics that judge any of it.",
        outcome: "You can explain how an image becomes something a language model can attend to, and evaluate a multimodal system honestly.",
        lessons: [
          { id: "7.1", title: "Multimodal Fundamentals", difficulty: "core", minutes: 26, tier: "must",
            summary: "What a modality is, early, late and intermediate fusion, the alignment problem, and why a shared representation space is the thing everything else is built on.",
            keywords: ["multimodal", "modality", "fusion", "early fusion", "late fusion", "alignment", "shared space"] },
          { id: "7.2", title: "CLIP and Contrastive Learning", difficulty: "core", minutes: 34, tier: "must",
            summary: "The contrastive objective over image-text pairs, the temperature, the symmetric loss, and zero-shot classification as a consequence rather than a feature.",
            keywords: ["clip", "contrastive", "infonce", "temperature", "image encoder", "text encoder", "zero-shot"] },
          { id: "7.3", title: "Vision-Language Models", difficulty: "advanced", minutes: 32, tier: "must",
            summary: "Joining a frozen vision encoder to a language model — the projection, cross-attention and Q-Former approaches — and what each architecture makes easy.",
            keywords: ["vlm", "llava", "blip", "q-former", "projection", "frozen encoder", "visual instruction"] },
          { id: "7.4", title: "Image Generation", difficulty: "core", minutes: 30, tier: "should",
            summary: "Diffusion's forward and reverse processes, latent diffusion, how text conditions generation through cross-attention, and classifier-free guidance.",
            keywords: ["diffusion", "latent diffusion", "denoising", "unet", "cross-attention", "cfg", "stable diffusion"] },
          { id: "7.5", title: "Audio, Speech and Video", difficulty: "core", minutes: 30, tier: "should",
            summary: "Audio as a spectrogram or as discrete codec tokens, speech models in the multimodal frame, and the temporal sampling that makes video tractable at all.",
            keywords: ["audio", "spectrogram", "codec tokens", "whisper", "video", "temporal sampling", "frames"] },
          { id: "7.6", title: "Multimodal Embeddings and RAG", difficulty: "advanced", minutes: 30, tier: "should",
            summary: "One index over several modalities, cross-modal retrieval, and the multimodal RAG pipeline with the failure modes that text-only RAG does not have.",
            keywords: ["multimodal embeddings", "cross-modal retrieval", "rag", "vector index", "reranking", "grounding"] },
          { id: "7.7", title: "Document Understanding", difficulty: "advanced", minutes: 28, tier: "should",
            summary: "Layout as a modality, OCR against layout-aware models, table and form extraction, and the practical pipeline for a page that is part text and part picture.",
            keywords: ["document understanding", "layoutlm", "ocr", "donut", "table extraction", "bounding box", "form"] },
          { id: "7.8", title: "Multimodal Evaluation", difficulty: "advanced", minutes: 26, tier: "should",
            summary: "Retrieval recall at k, captioning metrics and what they miss, FID and CLIPScore for generation, hallucination measurement, and the human evaluation none of them replaces.",
            keywords: ["evaluation", "recall at k", "cider", "fid", "clipscore", "hallucination", "human eval"] }
        ]
      },

      /* ================================================================
  M8 ·
         ================================================================ */
      {
        id: "fuzzy",
        short: "M8",
        numFrom: 8,
        dir: "08_fuzzy",
        phase: "Phase 4 · Beyond text",
        title: "Fuzzy Matching and Entity Resolution",
        blurb: "The methods that answer one question — are these two strings the same thing? — computed by hand and then at scale. Edit distance and its transposition-aware variant, Jaro-Winkler's prefix weighting, set and vector similarity, TF-IDF for matching, the libraries that make it fast, and the blocking that makes entity resolution possible on millions of records.",
        outcome: "You can choose a string-similarity measure from the shape of your data and defend it, and build a resolution pipeline that scales.",
        lessons: [
          { id: "8.1", title: "Levenshtein and Damerau-Levenshtein", difficulty: "core", minutes: 32, tier: "must",
            summary: "The edit-distance dynamic program filled in by hand, the three operations, the normalised ratio, and the transposition that Damerau adds for typed text.",
            keywords: ["levenshtein", "edit distance", "dynamic programming", "damerau", "transposition", "normalized"] },
          { id: "8.2", title: "Jaro-Winkler Similarity", difficulty: "core", minutes: 28, tier: "should",
            summary: "The matching window, transpositions and the Jaro formula computed step by step, then Winkler's prefix bonus and why it suits names specifically.",
            keywords: ["jaro", "winkler", "prefix", "matching window", "transposition", "names", "record linkage"] },
          { id: "8.3", title: "Jaccard and Cosine Similarity", difficulty: "core", minutes: 28, tier: "must",
            summary: "Set overlap on character n-grams and shingles, cosine on vectors, the difference between them, and which shape of data each suits.",
            keywords: ["jaccard", "cosine", "shingles", "n-gram", "set similarity", "minhash", "vector"] },
          { id: "8.4", title: "TF-IDF for Matching", difficulty: "core", minutes: 28, tier: "should",
            summary: "Character n-gram TF-IDF for fuzzy matching at scale, why it beats edit distance on large candidate sets, and the sparse matrix product that does the work.",
            keywords: ["tf-idf", "character ngram", "sparse", "matrix product", "candidate generation", "scale"] },
          { id: "8.5", title: "RapidFuzz and Entity Resolution", difficulty: "advanced", minutes: 32, tier: "should",
            summary: "The library's scorers and when each applies, then the full resolution pipeline — normalisation, blocking, scoring, clustering — and the threshold that decides precision against recall.",
            keywords: ["rapidfuzz", "fuzzywuzzy", "entity resolution", "blocking", "deduplication", "clustering", "threshold"] },
          { id: "8.6", title: "Record Linkage: Fellegi-Sunter, Blocking and Survivorship", difficulty: "advanced", minutes: 36, tier: "should",
            summary: "The probabilistic model behind production linkage: m and u probabilities, match weights in bits, and why a low-cardinality field is weak evidence for a match and strong evidence against one. Then blocking and its recall ceiling, multi-pass keys, sorted neighbourhood, the two thresholds with a human in the middle, and survivorship rules with per-field lineage.",
            keywords: ["record linkage", "fellegi-sunter", "match weight", "m probability", "u probability", "blocking", "sorted neighbourhood", "threshold", "clerical review", "survivorship", "golden record", "lineage"] }
        ]
      },

      /* ================================================================
  M9
         ================================================================ */
      {
        id: "training",
        short: "M9",
        numFrom: 9,
        dir: "09_training",
        phase: "Phase 5 · Train, adapt and serve",
        title: "Pretraining, Fine-Tuning and Serving",
        blurb: "The life of a Transformer model, done on a laptop CPU: pretrain a small BERT from nothing, fine-tune with a loop you wrote and with the Trainer, adapt with LoRA and a 4-bit body, train a sentence encoder, and serve a classifier behind an API with quantisation, batching and drift checks.",
        outcome: "You can take a model from raw text to a monitored service, and explain every choice on the way.",
        lessons: [
          { id: "9.1", title: "Pretraining: Objectives, Data and What It Buys", difficulty: "advanced", minutes: 40, tier: "must",
            summary: "Masked, causal and span-corruption objectives, BERT's masking rule tested in code, the loss to expect at the first step, the filters that data needs, and a complete pretraining program to run yourself.",
            keywords: ["pretraining", "masked language model", "causal language model", "span corruption", "mlm", "tokenizer training"] },
          { id: "9.2", title: "Fine-Tuning an Encoder", difficulty: "core", minutes: 40, tier: "must",
            summary: "A training loop you can read, feature extraction against full fine-tuning, the learning rate that breaks the model, how many labels are enough, the four task heads, and the same run with the Trainer.",
            keywords: ["fine-tuning", "trainer", "training loop", "learning rate", "warmup", "feature extraction", "layer-wise decay"] },
          { id: "9.3", title: "LoRA and QLoRA in Practice", difficulty: "advanced", minutes: 38, tier: "must",
            summary: "A LoRA layer written by hand and checked against the PEFT library, the choice of rank, saving and merging adapters, 4-bit storage, and the memory arithmetic for a 7-billion-parameter model.",
            keywords: ["lora", "qlora", "peft", "adapter", "rank", "nf4", "quantization", "memory"] },
          { id: "9.4", title: "Sentence Embeddings: Bi-Encoders and Cross-Encoders", difficulty: "advanced", minutes: 38, tier: "must",
            summary: "Why raw BERT is a poor sentence encoder, training one with in-batch negatives, the cost of cross-encoders, and retrieval followed by reranking on real questions.",
            keywords: ["sentence embeddings", "bi-encoder", "cross-encoder", "contrastive", "infonce", "reranking", "bm25", "semantic search"] },
          { id: "9.5", title: "Serving an NLP Model", difficulty: "advanced", minutes: 38, tier: "must",
            summary: "A model folder that holds everything, a FastAPI service with validation, 8-bit weights, batching, a Dockerfile, and checks on the input when no labels arrive.",
            keywords: ["fastapi", "docker", "onnx", "quantization", "batching", "latency", "drift", "monitoring"] }
        ]
      },

      /* ================================================================
  M10
         ================================================================ */
      {
        id: "projects",
        short: "M10",
        numFrom: 10,
        dir: "10_projects",
        phase: "Phase 6 · Projects",
        title: "Eight Projects",
        blurb: "Eight complete projects. Each one starts from real data and a simple baseline, measures what the Transformer adds, reads the mistakes, and ends with the questions an interviewer would ask about it.",
        outcome: "You have eight projects you can defend: the data, the baseline, the metric, the errors and the cost.",
        lessons: [
          { id: "10.1", title: "Project: Sentiment Analysis, from TF-IDF to BERT", difficulty: "core", minutes: 60, tier: "must",
            summary: "A lexicon, a linear model and two sizes of BERT on the same reviews, what the extra cost fixes, and a cascade that pays for BERT only when it helps.",
            keywords: ["sentiment", "bert", "tf-idf", "cascade", "error analysis"] },
          { id: "10.2", title: "Project: Named Entity Recognition", difficulty: "advanced", minutes: 60, tier: "must",
            summary: "CoNLL-2003 with whole-entity scoring, a memory baseline, hand-made features, label alignment for subword pieces, and a fine-tuned tagger with its errors sorted by kind.",
            keywords: ["ner", "conll", "bio", "token classification", "entity f1"] },
          { id: "10.3", title: "Project: Dialogue Summarisation with T5", difficulty: "advanced", minutes: 60, tier: "must",
            summary: "ROUGE written and checked, T5 before and after fine-tuning on chats, a lead baseline, and a test for statements that are not in the source.",
            keywords: ["summarization", "t5", "rouge", "faithfulness", "bart"] },
          { id: "10.4", title: "Project: Finding Duplicate Questions", difficulty: "advanced", minutes: 60, tier: "must",
            summary: "Question pairs split without leakage, a bi-encoder and a cross-encoder, a search over 50,000 questions, and a threshold chosen from the cost of a mistake.",
            keywords: ["duplicate detection", "semantic similarity", "bi-encoder", "cross-encoder", "threshold"] },
          { id: "10.5", title: "Project: Classifying Long Documents, and Explaining the Answer", difficulty: "advanced", minutes: 60, tier: "should",
            summary: "Four ways to handle posts longer than the model, three ways to ask which words mattered, and a test of whether the explanation is true.",
            keywords: ["long documents", "chunking", "interpretability", "occlusion", "integrated gradients", "shortcuts"] },
          { id: "10.6", title: "Project: Question Answering over a Document Collection", difficulty: "advanced", minutes: 60, tier: "must",
            summary: "SQuAD 2.0 with its unanswerable questions: find the paragraph, extract the answer or decline, and decide which part of the system is to blame for an error.",
            keywords: ["question answering", "squad", "retrieval", "extractive qa", "abstention"] },
          { id: "10.7", title: "Project: A Transformer from Scratch, with Tests", difficulty: "advanced", minutes: 60, tier: "must",
            summary: "An encoder-decoder in plain PyTorch with tests that catch the usual mask and shape bugs before training, then ablations that remove one part at a time.",
            keywords: ["transformer from scratch", "multi-head attention", "masks", "unit tests", "ablation"] },
          { id: "10.8", title: "Project: A Production NLP Service", difficulty: "advanced", minutes: 60, tier: "must",
            summary: "Intent routing for a bank: redact personal details, train against a baseline, refuse messages out of scope, test before a release, and watch a week in which a new product appears.",
            keywords: ["production", "intent classification", "pii", "out of scope", "release tests", "monitoring"] }
        ]
      },

      {
        id: "nlp_programs", short: "P1", dir: "01_nlp_programs", track: "practice", numPrefix: "P",
        phase: "Practice \u00b7 Programs and scenarios",
        title: "NLP and Text Processing Programs",
        blurb: "The NLP programs — preprocessing, TF-IDF and BPE from scratch, BLEU and ROUGE, RoPE, a KV cache, beam search and the retrieval patterns — each run, with what it printed.",
        outcome: "You can write the code for any standard NLP operation from memory, and you have seen what it prints.",
        lessons: [
          { id: "p1.1", title: "NLP and Text Processing Programs · 1", difficulty: "core", minutes: 50, tier: "should",
            summary: "25 programs with hidden answers.",
            keywords: ["text", "processing", "programs"] },
          { id: "p1.2", title: "NLP and Text Processing Programs · 2", difficulty: "core", minutes: 30, tier: "should",
            summary: "15 programs with hidden answers.",
            keywords: ["text", "processing", "programs"] }
        ]
      },
      {
        id: "iv_nlp", short: "I1", dir: "01_iv_nlp", track: "interview", numPrefix: "I",
        phase: "Interview \u00b7 Question banks",
        title: "NLP and Transformers Interview Bank",
        blurb: "120 questions, marked beginner to expert: NLP fundamentals, Transformer internals, applications and production, Hugging Face in practice, and training, evaluation and operations. Each has a likely follow-up and a common misconception.",
        outcome: "You can answer an NLP or transformer interview question with the formula, the shape and the reason.",
        lessons: [
          { id: "i1.1", title: "Section 1: NLP Fundamentals", difficulty: "advanced", minutes: 40, tier: "should",
            summary: "20 questions, each with a level, a hidden answer, a follow-up and a common misconception.",
            keywords: ["transformers", "interview", "bank"] },
          { id: "i1.2", title: "Section 2: Advanced NLP & Transformers", difficulty: "advanced", minutes: 40, tier: "should",
            summary: "20 questions, each with a level, a hidden answer, a follow-up and a common misconception.",
            keywords: ["transformers", "interview", "bank"] },
          { id: "i1.3", title: "Section 3: Transformers Deep Dive", difficulty: "advanced", minutes: 40, tier: "should",
            summary: "20 questions, each with a level, a hidden answer, a follow-up and a common misconception.",
            keywords: ["transformers", "interview", "bank"] },
          { id: "i1.4", title: "Section 4: NLP Applications & Production", difficulty: "advanced", minutes: 40, tier: "should",
            summary: "20 questions, each with a level, a hidden answer, a follow-up and a common misconception.",
            keywords: ["transformers", "interview", "bank"] },
          { id: "i1.5", title: "Section 5: HuggingFace & Practical", difficulty: "advanced", minutes: 40, tier: "should",
            summary: "20 questions, each with a level, a hidden answer, a follow-up and a common misconception.",
            keywords: ["transformers", "interview", "bank"] },
          { id: "i1.6", title: "Section 6: Linguistics, Training, Evaluation and Operations", difficulty: "advanced", minutes: 45, tier: "should",
            summary: "20 questions with hidden answers on parsing, word-vector training, fine-tuning, evaluation and operations.",
            keywords: ["parsing", "calibration", "qlora", "significance", "drift", "interview"] }
        ]
      }
    ]
  });
})();
