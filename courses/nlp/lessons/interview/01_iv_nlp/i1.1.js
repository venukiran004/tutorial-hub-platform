/* ============================================================================
   INTERVIEW I1.1 — Section 1: NLP Fundamentals
   ----------------------------------------------------------------------------
   ========================================================================= */
EC.receiveLesson({
 "id": "i1.1",
 "lede": "**20 questions** from NLP and Transformers Interview Bank. Each has a level, a likely follow-up and a common misconception, and its answer is folded away until you ask for it — attempt it first, because reading an answer feels like learning and is not.",
 "objectives": [
  "Answer each question as you would in the interview, then compare against the worked answer",
  "Lead with the definition and the formula, then the trade-off",
  "Follow up on your own answer with the question an interviewer would ask next",
  "Note which questions you could not answer and return to the lesson that covers them"
 ],
 "prerequisites": [],
 "blocks": [
  {
   "t": "h2",
   "n": "01",
   "text": "Section 1: NLP Fundamentals",
   "id": "set"
  },
  {
   "t": "drill",
   "n": "1",
   "q": "What is the standard NLP pipeline?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "Raw Text → Tokenization → Lowercasing/Normalization → Stop-word Removal\n→ Stemming/Lemmatization → Feature Extraction → Model → Post-processing"
    },
    {
     "t": "p",
     "text": "This is the classical pipeline. Modern pipelines skip many of these steps — Transformer-based models operate on raw subword tokens and learn their own representations end-to-end."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Which of these steps would you drop for a fine-tuned BERT?* Lowercasing (unless the checkpoint is uncased), stop-word removal and stemming. The tokenizer must match the one used in pretraining, and removing words removes context the model uses."
    },
    {
     "t": "p",
     "text": "**Misconception:** *More cleaning is always better.* Removing \"not\" as a stop word reverses the meaning of a review."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "2",
   "q": "Stemming vs Lemmatisation — when do you use which?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "Stemming",
      "Lemmatisation"
     ],
     "rows": [
      [
       "Method",
       "Rule-based suffix stripping",
       "Dictionary/morphological lookup"
      ],
      [
       "Output",
       "May not be a valid word (\"studies\" → \"studi\")",
       "Always a valid lemma (\"studies\" → \"study\")"
      ],
      [
       "Speed",
       "Very fast",
       "Slower (needs POS tag)"
      ],
      [
       "Accuracy",
       "Lower",
       "Higher"
      ],
      [
       "Use case",
       "Search engines, IR",
       "Text classification, chatbots"
      ],
      [
       "Libraries",
       "Porter, Snowball (NLTK)",
       "WordNet (NLTK), spaCy"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why does lemmatisation need the part of speech?* The same form can have different lemmas: \"saw\" is \"see\" as a verb and \"saw\" as a noun. WordNet's lemmatizer assumes a noun unless told otherwise."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Stemming always helps search.* It raises recall but merges unrelated words: Porter maps \"universe\" and \"university\" to the same stem."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "3",
   "q": "What is TF-IDF and why is it better than raw Bag of Words?",
   "body": [
    {
     "t": "p",
     "text": "**TF-IDF** = Term Frequency × Inverse Document Frequency"
    },
    {
     "t": "math",
     "tex": "\\text{TF-IDF}(t, d) = \\text{TF}(t, d) \\times \\log\\frac{N}{\\text{DF}(t)}"
    },
    {
     "t": "ul",
     "items": [
      "**TF(t, d):** How often term \\(t\\) appears in document \\(d\\) (local importance)",
      "**IDF(t):** Penalises common terms that appear in many documents (global importance)",
      "**Why better than BoW:** BoW treats \"the\" and \"quantum\" equally. TF-IDF downweights frequent/common words and highlights discriminative terms."
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What does TF-IDF still not capture?* Word order and similarity between different words: \"car\" and \"automobile\" are orthogonal. N-grams recover some order; embeddings address the second problem."
    },
    {
     "t": "p",
     "text": "**Misconception:** *TF-IDF always beats raw counts.* It usually does for retrieval, but for a linear classifier with enough data the weights can learn to ignore common words."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "4",
   "q": "Explain the difference between Word2Vec CBOW and Skip-gram.",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "CBOW",
      "Skip-gram"
     ],
     "rows": [
      [
       "Input",
       "Context words",
       "Centre word"
      ],
      [
       "Output",
       "Predicts centre word",
       "Predicts context words"
      ],
      [
       "Speed",
       "Faster (one prediction)",
       "Slower (multiple predictions)"
      ],
      [
       "Rare words",
       "Worse",
       "Better (more updates per word)"
      ],
      [
       "Data size",
       "Better for large datasets",
       "Better for small datasets"
      ],
      [
       "Training",
       "Smooths over context",
       "Each context pair is a sample"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What does skip-gram with negative sampling optimise?* It classifies real (word, context) pairs against pairs with sampled noise words. Levy and Goldberg (2014) showed that its optimum factorises a PMI matrix shifted by log k."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Word2Vec is a deep network.* It has one embedding lookup and one dot product, with no hidden non-linearity."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "5",
   "q": "What is the \"distributional hypothesis\" in NLP?",
   "body": [
    {
     "t": "p",
     "text": "\"Words that occur in similar contexts tend to have similar meanings\" (Harris, 1954). This is the theoretical foundation for all embedding methods — Word2Vec, GloVe, FastText, and even contextual embeddings. If \"cat\" and \"dog\" appear near \"pet,\" \"feed,\" \"vet,\" they get similar vector representations."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Where does the hypothesis fail?* Antonyms: \"hot\" and \"cold\" occur in almost the same contexts, so their vectors are close even though their meanings are opposite."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Close vectors mean synonyms.* They mean similar contexts, which covers antonyms, siblings and topic neighbours too."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "6",
   "q": "How does GloVe differ from Word2Vec?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "Word2Vec",
      "GloVe"
     ],
     "rows": [
      [
       "Method",
       "Predictive (neural)",
       "Count-based (matrix factorization)"
      ],
      [
       "Objective",
       "Predict context/center word",
       "Minimise co-occurrence reconstruction error"
      ],
      [
       "Training",
       "Local context windows",
       "Global co-occurrence matrix"
      ],
      [
       "Math",
       "\\(\\max P(w_c \\mid w_t)\\)",
       "\\(\\min \\sum_{ij} f(X_{ij})(w_i^T \\tilde{w}_j + b_i + \\tilde{b}_j - \\log X_{ij})^2\\)"
      ],
      [
       "Analogy task",
       "Good",
       "Similar: with matched settings the differences are small (Levy et al., 2015)"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What does the weighting function f(X) do?* It is zero for pairs that never occur and is capped at 1, so rare noisy counts get little weight and very frequent pairs do not dominate the loss."
    },
    {
     "t": "p",
     "text": "**Misconception:** *They are opposite kinds of method.* Skip-gram with negative sampling also factorises co-occurrence statistics implicitly."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "7",
   "q": "What is subword tokenisation and why is it used?",
   "body": [
    {
     "t": "p",
     "text": "Subword tokenisation (BPE, WordPiece, SentencePiece) splits words into smaller units:"
    },
    {
     "t": "ul",
     "items": [
      "\"unhappiness\" → `un ##ha ##pp ##iness` (BERT) or `un h appiness` (GPT-2): the pieces are frequent strings, not always morphemes",
      "**Why:** Handles OOV (out-of-vocabulary) words, reduces vocabulary size, shares morphological information",
      "**BPE:** Merges most frequent character pairs iteratively",
      "**WordPiece:** Like BPE, but merges the pair with the highest count(ab) / (count(a) × count(b)) (used by BERT)",
      "**SentencePiece:** A library that runs BPE or Unigram directly on raw text, with spaces kept as a symbol (used by T5 and LLaMA 1–2)"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What goes wrong if you use a different tokenizer from the one the model was trained with?* The ids point to other rows of the embedding table. Nothing crashes if the ids are in range, and the output is nonsense."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Subwords are morphemes.* They are frequent character sequences: BERT splits \"unhappiness\" as `un ##ha ##pp ##iness`."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "8",
   "q": "What are the key differences between NER approaches?",
   "body": [
    {
     "t": "table",
     "head": [
      "Approach",
      "Method",
      "Example"
     ],
     "rows": [
      [
       "**Rule-based**",
       "Regex, gazetteers",
       "Custom patterns for dates, phone numbers"
      ],
      [
       "**Statistical (CRF)**",
       "Sequence labelling with features",
       "CRF over word shape, suffixes and neighbouring words"
      ],
      [
       "**Transformer-based**",
       "Fine-tune BERT with token classification head",
       "HuggingFace `AutoModelForTokenClassification`"
      ],
      [
       "**Few-shot/LLM**",
       "Prompt LLM with examples",
       "An LLM with structured output"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**BIO tagging:** B-PER (begin person), I-PER (inside person), O (outside entity)"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why add a CRF on top of a token classifier?* It scores transitions between labels, so it can forbid sequences such as O followed by I-PER. The gain is usually small on top of a strong pretrained encoder."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Token accuracy shows NER quality.* Most tokens are O, so a model that finds no entity still scores high. Report entity-level F1."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "9",
   "q": "What is perplexity and why is it used?",
   "body": [
    {
     "t": "math",
     "tex": "\\text{Perplexity} = 2^{H} = 2^{-\\frac{1}{N}\\sum_{i=1}^{N}\\log_2 p(w_i \\mid w_{<i})}"
    },
    {
     "t": "ul",
     "items": [
      "Measures how \"surprised\" the model is by test data",
      "Lower perplexity = better language model",
      "A perplexity of \\(k\\) means the model is as uncertain as choosing uniformly among \\(k\\) words",
      "**Use:** Comparing language models on the same text and tokenization. The GPT-2 paper reports 18.3 on WikiText-2 for its largest model and 29.4 for its smallest"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Can you compare the perplexity of two models with different tokenizers?* Not directly. Perplexity is per token, and the tokenizers cut the same text into different numbers of tokens. Convert both to bits per character or per byte."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Lower perplexity means a better assistant.* It measures how well the model predicts text, not whether its answers are correct or helpful."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "10",
   "q": "Explain BLEU score for machine translation.",
   "body": [
    {
     "t": "math",
     "tex": "\\text{BLEU} = \\text{BP} \\cdot \\exp\\left(\\sum_{n=1}^{N} w_n \\log p_n\\right)"
    },
    {
     "t": "ul",
     "items": [
      "\\(p_n\\) = modified n-gram precision (clipped to reference count)",
      "BP = brevity penalty (penalises short translations)",
      "Typically BLEU-4 (up to 4-grams) with uniform weights \\(w_n = 1/4\\)",
      "**Limitation:** Only measures precision, not recall; doesn't handle synonyms; poor correlation with human judgement for single sentences"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why use sacreBLEU?* It fixes the tokenization and reports a signature. BLEU scores computed with different tokenization can differ by more than the gap between two systems."
    },
    {
     "t": "p",
     "text": "**Misconception:** *A BLEU of 40 means 40% of the translation is correct.* It has no such reading; compare systems only on the same test set."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "11",
   "q": "What is attention in the context of seq2seq models?",
   "body": [
    {
     "t": "p",
     "text": "In vanilla seq2seq, the encoder compresses the entire input into a single fixed-size vector — information bottleneck. Attention lets the decoder look back at ALL encoder hidden states and compute a weighted sum:"
    },
    {
     "t": "math",
     "tex": "\\alpha_{ij} = \\frac{\\exp(e_{ij})}{\\sum_k \\exp(e_{ik})}, \\quad c_i = \\sum_j \\alpha_{ij} h_j"
    },
    {
     "t": "ul",
     "items": [
      "\\(e_{ij}\\) = alignment score between decoder state \\(i\\) and encoder state \\(j\\)",
      "\\(\\alpha_{ij}\\) = attention weight (softmax normalised)",
      "\\(c_i\\) = context vector (weighted sum of encoder states)"
     ]
    },
    {
     "t": "p",
     "text": "**Types:** Bahdanau (additive), Luong (multiplicative/dot-product)"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why did attention help long sentences most?* The fixed vector had to hold the whole source, so quality fell as sentences grew. Attention gives each output step its own weighted view of all source states."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Attention was invented with the Transformer.* Bahdanau et al. used it with recurrent networks in 2014; the Transformer removed the recurrence."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "12",
   "q": "What are positional encodings and why are they needed?",
   "body": [
    {
     "t": "p",
     "text": "Transformers process all tokens in parallel (no recurrence), so they have no inherent notion of word order. Positional encodings inject position information:"
    },
    {
     "t": "p",
     "text": "**Sinusoidal (original):**"
    },
    {
     "t": "math",
     "tex": "PE_{(pos, 2i)} = \\sin\\left(\\frac{pos}{10000^{2i/d}}\\right), \\quad PE_{(pos, 2i+1)} = \\cos\\left(\\frac{pos}{10000^{2i/d}}\\right)"
    },
    {
     "t": "p",
     "text": "**Modern alternatives:**"
    },
    {
     "t": "table",
     "head": [
      "Method",
      "Key Idea",
      "Used By"
     ],
     "rows": [
      [
       "**RoPE**",
       "Rotary embeddings in complex space",
       "LLaMA, Mistral"
      ],
      [
       "**ALiBi**",
       "Linear bias added to attention scores",
       "BLOOM, MPT"
      ],
      [
       "**Learned**",
       "Trainable embedding per position",
       "GPT-2, BERT"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What happens if you remove positions from an encoder?* It becomes permutation-equivariant: shuffle the input and the outputs are shuffled in the same way, so \"dog bites man\" and \"man bites dog\" contain the same vectors."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Position is always added to the embeddings.* RoPE rotates queries and keys, and ALiBi changes the attention scores."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "13",
   "q": "Why does the scaled dot-product attention divide by \\(\\sqrt{d_k}\\)?",
   "body": [
    {
     "t": "math",
     "tex": "\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V"
    },
    {
     "t": "p",
     "text": "Without scaling, when \\(d_k\\) is large, dot products grow large in magnitude → softmax becomes very peaked (near one-hot) → gradients become tiny (vanishing). Dividing by \\(\\sqrt{d_k}\\) keeps the variance of dot products at ~1, ensuring softmax produces well-distributed attention weights."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Derive the variance.* If the components of q and k are independent with mean 0 and variance 1, the dot product is a sum of d_k terms each with variance 1, so its variance is d_k and its standard deviation is the square root of d_k."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The scaling prevents large outputs.* Its purpose is to stop the softmax from saturating, which would make its gradients very small."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "14",
   "q": "Explain multi-head attention.",
   "body": [
    {
     "t": "p",
     "text": "Instead of one attention function, run \\(h\\) parallel attention heads with different learned projections:"
    },
    {
     "t": "math",
     "tex": "\\text{MultiHead}(Q, K, V) = \\text{Concat}(\\text{head}_1, ..., \\text{head}_h)W^O"
    },
    {
     "t": "math",
     "tex": "\\text{head}_i = \\text{Attention}(QW_i^Q, KW_i^K, VW_i^V)"
    },
    {
     "t": "ul",
     "items": [
      "Each head can attend to different aspects (syntax, semantics, coreference)",
      "\\(d_k = d_{model}/h\\) per head — total compute is about the same as one full-width head",
      "BERT-base: 12 heads × 64 dims = 768. GPT-3: 96 heads × 128 dims = 12288"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What happens if you remove the output projection W^O?* The head outputs are only concatenated, so information from different heads is not mixed until the feed-forward layer."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Each head has a clear linguistic job.* Some heads show readable patterns, but many are redundant and can be pruned with little loss."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "15",
   "q": "What are the types of Transformer models (encoder-only, decoder-only, encoder-decoder)? How does each work and what is each best for?",
   "body": [
    {
     "t": "table",
     "head": [
      "Architecture",
      "Attention Type",
      "Pre-training",
      "Best For",
      "Examples"
     ],
     "rows": [
      [
       "**Encoder-only**",
       "Bidirectional (full)",
       "MLM (masked language model)",
       "Classification, NER, embeddings, retrieval",
       "BERT, RoBERTa, DeBERTa, E5/BGE embedders"
      ],
      [
       "**Decoder-only**",
       "Causal (left-to-right)",
       "Next-token prediction",
       "Text generation, chat, reasoning, code",
       "GPT, LLaMA, Mistral, Qwen"
      ],
      [
       "**Encoder-Decoder**",
       "Enc: bidirectional, Dec: causal + cross-attn",
       "Span corruption / denoising",
       "Translation, summarisation, seq-to-seq",
       "T5, FLAN-T5, BART, mBART"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**How each works (the key difference is the attention mask):**"
    },
    {
     "t": "ul",
     "items": [
      "**Encoder-only — bidirectional, understanding models.** Every token attends to *all* tokens (left and right), so each output embedding is a context-aware representation of the whole input. Trained by **masking ~15% of tokens and predicting them** (MLM) — this requires seeing both sides, which is why it can't generate left-to-right. You read the input *once* in parallel; there's no autoregressive loop. → Best when you need to *understand or score* a fixed input: sentiment/intent classification, NER, sentence embeddings for **semantic search / RAG retrieval**, re-rankers (cross-encoders). Not for free-form generation."
     ]
    },
    {
     "t": "ul",
     "items": [
      "**Decoder-only — causal, generative models.** A **causal mask** lets position \\(i\\) attend only to positions \\(\\leq i\\), so the model never \"sees the future.\" Trained by **next-token prediction**; at inference it generates **autoregressively** (feed output back in, one token at a time). This single objective scales beautifully and gives in-context/few-shot learning, which is why most large language models are decoder-only. → Best for anything *open-ended*: chat, instruction following, reasoning, code generation, agents, summarisation-by-prompting."
     ]
    },
    {
     "t": "ul",
     "items": [
      "**Encoder-decoder — bidirectional read + autoregressive write.** The encoder builds a full bidirectional representation of the *source*; the decoder generates the *target* autoregressively while **cross-attending** to the encoder output. Trained by denoising / span corruption (T5). → Best for **transduction** tasks with a clear input→output mapping where the input should be fully understood before writing: machine translation, summarisation, grammar correction, T5-style \"text-to-text.\""
     ]
    },
    {
     "t": "p",
     "text": "**Which to pick:** understand/classify/embed a fixed text → **encoder-only**; generate/chat/reason → **decoder-only** (the default for general-purpose LLMs); strict source→target transduction → **encoder-decoder**. Deeper mechanics, training objectives, and worked examples: the encoder/decoder family table."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *When would you still choose a small encoder over a large decoder?* For high-volume classification, tagging or retrieval: one parallel forward pass, a fixed label set, low cost, and scores you can calibrate."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Encoder-only models are obsolete.* They remain the standard choice for embedding and reranking."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "16",
   "q": "What is BERT's pre-training objective?",
   "body": [
    {
     "t": "p",
     "text": "BERT uses two objectives:"
    },
    {
     "t": "ol",
     "items": [
      "**MLM (Masked Language Model):** Randomly mask 15% of tokens → predict them. Of the 15%: 80% replaced with [MASK], 10% random token, 10% unchanged.",
      "**NSP (Next Sentence Prediction):** Given sentence A and B, predict if B is the actual next sentence. (Later shown to be less useful — RoBERTa drops it.)"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why are 10% of the selected tokens replaced at random and 10% left unchanged?* If the model only ever made predictions at `[MASK]`, it could ignore the representation of real tokens, and `[MASK]` never appears in real inputs."
    },
    {
     "t": "p",
     "text": "**Misconception:** *BERT predicts every token.* The loss covers only the selected 15%, which is one reason it needs many examples."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "17",
   "q": "How does GPT differ from BERT fundamentally?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "BERT",
      "GPT"
     ],
     "rows": [
      [
       "Architecture",
       "Encoder-only",
       "Decoder-only"
      ],
      [
       "Attention",
       "Bidirectional",
       "Causal (left-to-right only)"
      ],
      [
       "Pre-training",
       "MLM + NSP",
       "Next-token prediction"
      ],
      [
       "Fine-tuning",
       "Add task-specific head",
       "Prompting or few-shot; fine-tuning is also possible"
      ],
      [
       "Strength",
       "Understanding / classification",
       "Generation / reasoning"
      ],
      [
       "Token visibility",
       "Sees all tokens",
       "Only sees past tokens"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Can GPT be fine-tuned for classification?* Yes. Use the hidden state of the **last** real token, because it is the only position that has seen the whole input."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Bidirectional is better than causal.* It is better for understanding a fixed input, but it has no direct way to generate text left to right."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "18",
   "q": "What is the difference between fine-tuning and feature extraction?",
   "body": [
    {
     "t": "ul",
     "items": [
      "**Fine-tuning:** Update ALL (or most) model weights on task-specific data. Higher performance but needs more data and compute. Risk of catastrophic forgetting.",
      "**Feature extraction (frozen):** Freeze pretrained weights, only train a classification head on top. Faster, needs less data, but may underperform on domain-specific tasks.",
      "**Middle ground:** Freeze bottom layers, fine-tune top layers (gradual unfreezing / discriminative learning rates)."
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Which would you try first with 300 labelled examples?* Frozen sentence embeddings with logistic regression. It trains in seconds and gives a baseline that fine-tuning must beat."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Freezing is only a speed trick.* With little data it also reduces overfitting and the variance between seeds."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "19",
   "q": "What is the vanishing gradient problem in RNNs and how do LSTMs solve it?",
   "body": [
    {
     "t": "p",
     "text": "**Problem:** During backpropagation through time (BPTT), gradients are multiplied by the weight matrix at each step. If the repeated factor (weight matrix × activation slope) has norm below 1, gradients shrink exponentially → model can't learn long-range dependencies."
    },
    {
     "t": "p",
     "text": "**LSTM solution:** Cell state \\(C_t\\) acts as a \"conveyor belt\" — information flows through with only element-wise operations (no repeated matrix multiply). Gates (forget, input, output) control what to add/remove:"
    },
    {
     "t": "math",
     "tex": "f_t = \\sigma(W_f[h_{t-1}, x_t] + b_f)"
    },
    {
     "t": "math",
     "tex": "C_t = f_t \\odot C_{t-1} + i_t \\odot \\tilde{C}_t"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Do LSTMs remove the problem completely?* No. The forget gates multiply over time, so a gradient through 200 steps with gates of 0.95 is about 0.95^200, which is roughly 0.00004. Attention gives a direct path instead."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Gradient clipping fixes vanishing gradients.* It only limits exploding ones."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "20",
   "q": "What is beam search and how does it differ from greedy decoding?",
   "body": [
    {
     "t": "table",
     "head": [
      "Method",
      "Strategy",
      "Pros",
      "Cons"
     ],
     "rows": [
      [
       "**Greedy**",
       "Pick highest-prob token at each step",
       "Fast",
       "Misses globally optimal sequence"
      ],
      [
       "**Beam search**",
       "Keep top-\\(k\\) candidates at each step",
       "Better quality",
       "\\(k\\times\\) slower, repetitive text"
      ],
      [
       "**Sampling**",
       "Sample from probability distribution",
       "Diverse, creative",
       "May be incoherent"
      ],
      [
       "**Top-k**",
       "Sample from top-\\(k\\) tokens only",
       "Controlled diversity",
       "\\(k\\) is a hyperparameter"
      ],
      [
       "**Top-p (nucleus)**",
       "Sample from smallest set with cumulative prob ≥ \\(p\\)",
       "Adaptive vocabulary size",
       "Still needs temperature tuning"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why does a wider beam sometimes give worse text?* The most probable sequence is often short or repetitive. Length normalisation helps, and quality usually stops improving after a small beam."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Beam search finds the most probable sequence.* It is a heuristic and can prune the best one early."
    }
   ],
   "kind": "",
   "level": "intermediate"
  }
 ],
 "takeaways": [],
 "quiz": null,
 "interview": null
});
