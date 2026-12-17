/* ============================================================================
   INTERVIEW I1.3 — Section 3: Transformers Deep Dive
   ----------------------------------------------------------------------------
   ========================================================================= */
EC.receiveLesson({
 "id": "i1.3",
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
   "text": "Section 3: Transformers Deep Dive",
   "id": "set"
  },
  {
   "t": "drill",
   "n": "41",
   "q": "How do you calculate the number of parameters in a Transformer?",
   "body": [
    {
     "t": "p",
     "text": "For a standard Transformer with \\(L\\) layers, \\(d\\) model dimension, \\(h\\) heads, vocab size \\(V\\):"
    },
    {
     "t": "code",
     "lang": "text",
     "code": "Embedding:        V × d\nPer layer:\n  - Attention:    4 × d² (Q, K, V projections + output)\n  - FFN:          2 × d × 4d = 8d²\n  - LayerNorm:    2 × 2d (two norms, each with scale+bias)\nTotal per layer:  ≈ 12d²\nAll layers:       12 × L × d²\nOutput head:      d × V (often tied with embedding)\n\nGPT-3 175B: L=96, d=12288, h=96, V=50257\n  Embedding:  50257 × 12288 ≈ 617M\n  Layers:     96 × 12 × 12288² ≈ 174B\n  Total:      ≈ 175B"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How many parameters does BERT-base have, and where?* About 109.5 million: 23.8M in embeddings and 85.1M in 12 layers, plus 0.6M in the pooler."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The number of heads changes the parameter count.* The heads split d, so the projection sizes stay the same."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "42",
   "q": "What is the difference between pre-training, fine-tuning, and prompting?",
   "body": [
    {
     "t": "table",
     "head": [
      "Stage",
      "Data",
      "Parameters Updated",
      "Cost"
     ],
     "rows": [
      [
       "**Pre-training**",
       "Trillions of tokens (web crawl)",
       "All",
       "Highest, by orders of magnitude"
      ],
      [
       "**Fine-tuning**",
       "Task-specific (1K–100K examples)",
       "All or subset (LoRA)",
       "Moderate; low with LoRA"
      ],
      [
       "**Prompting**",
       "Zero/few examples in prompt",
       "None",
       "None up front; paid on every query"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Trend:** As models get larger, prompting becomes more effective → less need for fine-tuning on general tasks."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *When is fine-tuning still better than prompting?* For a stable, narrow task with labelled data and high volume: a small fine-tuned model is cheaper, faster and more consistent."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Fine-tuning is the way to add facts.* It is better at teaching format and behaviour; use retrieval for facts that change."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "43",
   "q": "Explain the Mixture of Experts (MoE) architecture.",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "Input → Router (gating network) → selects top-k experts\n                                          ↓\n    ┌──────────┬──────────┬──────────┬──────────┐\n    │ Expert 1 │ Expert 2 │ Expert 3 │ Expert N │   (each = FFN)\n    └──────────┴──────────┴──────────┴──────────┘\n                      ↓\n              Weighted sum of selected experts' outputs"
    },
    {
     "t": "ul",
     "items": [
      "**Sparse activation:** Only top-\\(k\\) experts (2 in Mixtral, 8 in DeepSeek-V3) are activated per token",
      "**Total params:** several times the active parameters; compute per token follows the active ones",
      "**Examples:** Mixtral 8×7B (46.7B total, 12.9B active), Switch Transformer, DeepSeek-V3 (671B total, 37B active)",
      "**Challenge:** Load balancing — auxiliary loss to prevent all tokens routing to same expert"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why is memory still a problem for MoE?* All experts must be loaded even though only a few run per token. Compute follows the active parameters; memory follows the total."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Each expert is a topic specialist.* Routing is per token and often follows surface patterns rather than subjects."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "44",
   "q": "What is the difference between causal and bidirectional attention masks?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "BIDIRECTIONAL (BERT):           CAUSAL (GPT):\n  T1 T2 T3 T4                    T1 T2 T3 T4\nT1 √  √  √  √                 T1 √  ×  ×  ×\nT2 √  √  √  √                 T2 √  √  ×  ×\nT3 √  √  √  √                 T3 √  √  √  ×\nT4 √  √  √  √                 T4 √  √  √  √\n\nPREFIX-LM (some decoder models): CAUSAL achieves this by setting\n  Bidirectional over the prefix,   masked positions to -∞ before\n  causal after it                  softmax → attention weight = 0"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Which mask do you need for padded batches?* A padding mask in addition to the causal mask. Without it, real tokens attend to padding and the result depends on the batch."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Setting masked weights to 0 after the softmax is equivalent.* The remaining weights no longer sum to 1; set the scores to −∞ before it."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "45",
   "q": "What is the scaling law for LLMs?",
   "body": [
    {
     "t": "p",
     "text": "Kaplan et al. (2020) and Chinchilla (Hoffmann et al., 2022):"
    },
    {
     "t": "math",
     "tex": "L(N) \\propto N^{-0.076} \\ (D \\text{ not limiting}), \\qquad L(D) \\propto D^{-0.095} \\ (N \\text{ not limiting})"
    },
    {
     "t": "ul",
     "items": [
      "\\(N\\) = number of parameters, \\(D\\) = number of training tokens",
      "**Chinchilla-optimal:** \\(D \\approx 20N\\) (train on 20 tokens per parameter)",
      "GPT-3 (175B) trained on 300B tokens → **undertrained** by Chinchilla standards (the rule suggests 3.5T)",
      "LLaMA-2 70B trained on 2T tokens → more than the rule (1.4T), which costs extra training compute but gives a better model at the same serving cost"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How do you use a scaling law in practice?* Train several small models at different sizes and data budgets, fit the curve, and extrapolate one step rather than three."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Chinchilla's ratio is the best choice for every model.* It minimises training compute for a given loss. A model that will serve many requests is worth training longer at a smaller size."
    }
   ],
   "kind": "",
   "level": "expert"
  },
  {
   "t": "drill",
   "n": "46",
   "q": "How does DeBERTa improve over BERT?",
   "body": [
    {
     "t": "ol",
     "items": [
      "**Disentangled attention:** Separate content and position embeddings, compute attention as sum of content-to-content, content-to-position, and position-to-content scores",
      "**Enhanced mask decoder:** Absolute position added only in the final decoding layer (not input)",
      "**Result:** The 1.5B version passed the human baseline on SuperGLUE in 2021, and DeBERTa-v3 remains a strong encoder for classification"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why add absolute positions at the end?* Masked-word prediction sometimes needs them: relative positions alone cannot tell which of two similar slots is being filled."
    },
    {
     "t": "p",
     "text": "**Misconception:** *DeBERTa is slower only because it is larger.* The extra content–position terms also add work at the same size."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "47",
   "q": "What is continuous batching in LLM serving?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "STATIC BATCHING:\n  Request 1: ████████████████████ (done)\n  Request 2: ████████████████████████████ (done)\n  Request 3: ████████████████ (done, but waited for longest)\n  ← All requests wait for longest to finish →\n\nCONTINUOUS BATCHING (vLLM, TGI):\n  Request 1: ████████ (done → slot freed)\n  Request 4: ··········████████ (starts immediately in freed slot)\n  Request 2: ████████████████ (done)\n  Request 3: ████████████ (done)\n  ← New requests start as old ones finish →"
    },
    {
     "t": "ul",
     "items": [
      "**Result:** higher throughput, often several times; the gain grows with the variation in output length",
      "**Implementation:** Iteration-level scheduling, not request-level"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What does it cost a single request?* New prompts must be prefetched between decoding steps, so a long prefill can delay tokens for others. Chunked prefill limits this."
    },
    {
     "t": "p",
     "text": "**Misconception:** *It is the same as dynamic batching.* Dynamic batching groups requests at arrival; continuous batching changes the batch after every token."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "48",
   "q": "What is prefix caching / prompt caching?",
   "body": [
    {
     "t": "p",
     "text": "If multiple requests share the same system prompt or prefix:"
    },
    {
     "t": "code",
     "lang": "text",
     "code": "Request 1: [System prompt] + \"What is Python?\"    → cache system prompt KV\nRequest 2: [System prompt] + \"What is Java?\"      → reuse cached KV, only compute new tokens\nRequest 3: [System prompt] + \"What is Rust?\"      → reuse cached KV"
    },
    {
     "t": "ul",
     "items": [
      "Saves redundant computation for shared prefixes",
      "Implemented in vLLM (automatic prefix caching), SGLang (RadixAttention)",
      "**Benefit:** the shared prefix is not recomputed, so time to first token falls roughly in proportion to its share of the prompt"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How do you arrange a prompt to benefit?* Put the fixed part first (instructions, tools, examples) and the changing part last. One different token at the start invalidates everything after it."
    },
    {
     "t": "p",
     "text": "**Misconception:** *It caches answers.* It reuses keys and values; the answer is still generated each time."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "49",
   "q": "What is RMSNorm and why is it used instead of LayerNorm?",
   "body": [
    {
     "t": "math",
     "tex": "\\text{RMSNorm}(x) = \\frac{x}{\\text{RMS}(x)} \\cdot \\gamma, \\quad \\text{RMS}(x) = \\sqrt{\\frac{1}{n}\\sum_{i=1}^n x_i^2}"
    },
    {
     "t": "ul",
     "items": [
      "Removes the mean-centring step from LayerNorm (only re-scales, no re-centring)",
      "Fewer operations than LayerNorm, with equivalent quality in published comparisons",
      "Used in: LLaMA, Mistral, Qwen, Gemma"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why does removing the mean not hurt?* The learned projections and gain can compensate, and in practice models train equally well. The evidence is empirical."
    },
    {
     "t": "p",
     "text": "**Misconception:** *RMSNorm is always faster.* It needs fewer operations, but speed depends on the kernel: Lesson 4.6 measured PyTorch's RMSNorm about three times **slower** than its fused LayerNorm on a CPU."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "50",
   "q": "What is the difference between BERT's [CLS] token and mean pooling for embeddings?",
   "body": [
    {
     "t": "table",
     "head": [
      "Method",
      "Description",
      "When Better"
     ],
     "rows": [
      [
       "**[CLS] token**",
       "Use the output of the [CLS] position",
       "After fine-tuning on sentence tasks"
      ],
      [
       "**Mean pooling**",
       "Average all token embeddings",
       "Out-of-the-box BERT (no fine-tuning)"
      ],
      [
       "**Max pooling**",
       "Element-wise max across tokens",
       "Rare, less common"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Best practice:** For semantic similarity, use a model fine-tuned with contrastive loss (Sentence-BERT / E5 / BGE) and use the pooling it was trained with (mean for most Sentence-BERT and E5 models, `[CLS]` for BGE)."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What is the most common bug in mean pooling?* Averaging padding positions too. Multiply by the attention mask and divide by the number of real tokens."
    },
    {
     "t": "p",
     "text": "**Misconception:** *`[CLS]` is a ready-made sentence vector.* Without fine-tuning it was trained only for next-sentence prediction."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "51",
   "q": "What is the Mamba / State Space Model (SSM) architecture?",
   "body": [
    {
     "t": "p",
     "text": "Alternative to Transformers that processes sequences in \\(O(n)\\) instead of \\(O(n^2)\\):"
    },
    {
     "t": "ul",
     "items": [
      "**Core idea:** Model sequence as a continuous-time dynamical system discretised for computation",
      "**Selection mechanism:** Input-dependent parameters (unlike fixed convolution kernels)",
      "**Advantages:** Linear time and memory, suited to very long sequences",
      "**Disadvantages:** No random-access attention (can't \"look up\" specific tokens), slightly worse on retrieval tasks",
      "**Hybrid approaches:** Jamba (Mamba + Attention layers interleaved)"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why are hybrids popular?* A few attention layers restore exact lookup of earlier tokens, while the state-space layers keep the cost linear."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Linear time means faster at any length.* At short lengths an optimised Transformer is often as fast."
    }
   ],
   "kind": "",
   "level": "expert"
  },
  {
   "t": "drill",
   "n": "52",
   "q": "What is instruction tuning?",
   "body": [
    {
     "t": "p",
     "text": "Fine-tuning a pre-trained LLM on (instruction, response) pairs to make it follow human instructions:"
    },
    {
     "t": "ul",
     "items": [
      "**Data:** \"Summarise this article: ...\" → \"summary\", \"Write a Python function that...\" → \"code\"",
      "**Scale:** FLAN (1.8K tasks, 473 datasets), Alpaca (52K GPT-generated), Open-Orca",
      "**Effect:** Transforms a next-word predictor into a helpful assistant",
      "**Self-Instruct:** Use the model itself to generate instruction-response pairs"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Which tokens should count in the loss?* Usually only the response tokens. The prompt tokens are masked with label −100."
    },
    {
     "t": "p",
     "text": "**Misconception:** *It teaches new knowledge.* It mostly teaches the model to use what it learned in pretraining in the requested form."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "53",
   "q": "What is RLHF and how does it work?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "Step 1: SFT (Supervised Fine-Tuning)\n  Pre-trained LLM → fine-tune on (prompt, good_response) pairs\n\nStep 2: Reward Model Training\n  Human ranks multiple responses → train reward model to predict ranking\n\nStep 3: PPO (Proximal Policy Optimization)\n  RL optimizes: maximize reward while staying close to SFT policy (KL penalty)\n  \n  Objective (maximise) = E[reward(response)] - β × KL(π_RL || π_SFT)"
    },
    {
     "t": "ul",
     "items": [
      "**Alternatives:** DPO (Direct Preference Optimisation) — no reward model needed, simpler",
      "**ORPO:** Odds Ratio Preference Optimisation — single-stage, even simpler"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What is reward hacking?* The policy finds outputs that score well with the reward model but are not better for people, such as longer answers. The KL penalty and fresh human evaluation limit it."
    },
    {
     "t": "p",
     "text": "**Misconception:** *DPO needs no preference data.* It needs the same ranked pairs; it removes the separate reward model and the RL loop."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "54",
   "q": "What is LoRA and how does it reduce fine-tuning cost?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "Original weight: W (d × d, frozen)\nLoRA adapters:   A (r × d) and B (d × r), where r << d\n\nForward pass:    y = Wx + (α/r) · BAx\n\nTrainable params: 2 × d × r  (vs d² for full fine-tuning)\nExample: d=4096, r=16 → 131K vs 16.7M parameters (128× reduction)"
    },
    {
     "t": "ul",
     "items": [
      "**QLoRA:** Quantise base model to 4-bit + LoRA → fine-tune 70B model on single 48GB GPU",
      "**Rank \\(r\\):** Typically 8-64. Higher = more capacity but more memory",
      "**Alpha (\\(\\alpha\\)):** Scaling factor; the update is multiplied by \\(\\alpha / r\\). Common settings are \\(\\alpha = r\\) or \\(2r\\)"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why is B initialised to zero?* The adapted model then equals the pretrained model at step 0, and training starts from known behaviour. Both matrices at zero would give no gradient."
    },
    {
     "t": "p",
     "text": "**Misconception:** *LoRA reduces inference cost.* After merging, it costs the same as the original model."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "55",
   "q": "What are the key differences between ROUGE variants?",
   "body": [
    {
     "t": "table",
     "head": [
      "Metric",
      "Measures",
      "Formula"
     ],
     "rows": [
      [
       "**ROUGE-1**",
       "Unigram overlap",
       "Recall \\(= \\frac{\\text{clipped matches}}{|unigrams_{ref}|}\\), precision divides by \\(|unigrams_{pred}|\\); report F1"
      ],
      [
       "**ROUGE-2**",
       "Bigram overlap",
       "Same, with bigrams"
      ],
      [
       "**ROUGE-L**",
       "Longest Common Subsequence",
       "LCS-based F-measure"
      ],
      [
       "**ROUGE-Lsum**",
       "ROUGE-L with the summary split into sentences: union of each reference sentence's LCS matches",
       "Better for multi-sentence"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why report F1 rather than recall?* Recall alone rewards copying the whole document. Either fix the summary length or use F1."
    },
    {
     "t": "p",
     "text": "**Misconception:** *ROUGE measures factual accuracy.* It measures word overlap with one or more references."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "56",
   "q": "How does Sentence-BERT create sentence embeddings?",
   "body": [
    {
     "t": "p",
     "text": "With a cross-encoder, comparing all pairs of \\(n\\) sentences needs \\(n(n-1)/2\\) forward passes: 10,000 sentences need about 50 million. Sentence-BERT:"
    },
    {
     "t": "ol",
     "items": [
      "Encode each sentence independently through BERT",
      "Apply mean pooling over token outputs",
      "Train a siamese network on sentence pairs. The original used a softmax over \\((u, v, |u-v|)\\) on NLI data or a cosine regression loss; current models mostly use a contrastive loss with in-batch negatives",
      "At inference: \\(n\\) forward passes, then cheap cosine comparisons"
     ]
    },
    {
     "t": "p",
     "text": "**Applications:** Semantic search, clustering, duplicate detection, RAG retrieval"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why not use the bi-encoder for the final ranking?* It compresses each text to one vector before seeing the other text, so it misses word-level interactions. Rerank the top results with a cross-encoder."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Any BERT gives good sentence vectors.* It needs training for similarity first."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "57",
   "q": "What is Retrieval-Augmented Generation (RAG)?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "Query → Embed query → Search vector DB → Retrieve top-k chunks\n                                               ↓\n                                    Augment prompt with retrieved context\n                                               ↓\n                                    LLM generates grounded response"
    },
    {
     "t": "ul",
     "items": [
      "**Why:** LLMs have knowledge cutoffs and hallucinate. RAG supplies current text that the answer can cite.",
      "**Components:** Document chunking, embedding model, vector store (Pinecone, ChromaDB), retriever, reranker",
      "**Advanced:** HyDE (hypothetical document embedding), multi-query retrieval, graph RAG"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How do you tell whether retrieval or generation failed?* Check whether the correct passage is in the retrieved set (recall@k). If it is and the answer is wrong, the generator failed."
    },
    {
     "t": "p",
     "text": "**Misconception:** *RAG removes hallucination.* The model can still ignore or misread the passage."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "58",
   "q": "What is the difference between sparse and dense retrieval?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "Sparse (BM25/TF-IDF)",
      "Dense (Embedding)"
     ],
     "rows": [
      [
       "Representation",
       "Sparse term-frequency vector",
       "Dense neural embedding"
      ],
      [
       "Matching",
       "Exact keyword match",
       "Semantic similarity"
      ],
      [
       "Synonyms",
       "Missed unless the words overlap",
       "Usually matched"
      ],
      [
       "Efficiency",
       "Inverted index, very fast",
       "ANN index (HNSW, IVF)"
      ],
      [
       "Training",
       "No training needed",
       "Needs contrastive training"
      ],
      [
       "Best for",
       "Exact term queries, legal",
       "Semantic queries, QA"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Hybrid:** Combine BM25 + dense retrieval with Reciprocal Rank Fusion (RRF)."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why does RRF use ranks, not scores?* BM25 scores and cosines are on different scales. The sum of 1/(k + rank) needs no calibration."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Dense retrieval replaces BM25.* Dense models often miss rare identifiers such as part numbers, which BM25 finds."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "59",
   "q": "Explain the Transformer training instabilities and how to fix them.",
   "body": [
    {
     "t": "table",
     "head": [
      "Issue",
      "Cause",
      "Fix"
     ],
     "rows": [
      [
       "**Loss spikes**",
       "Learning rate too high, bad data batch",
       "LR warmup, gradient clipping, data filtering"
      ],
      [
       "**NaN loss**",
       "Overflow in FP16 attention logits",
       "Mixed precision (BF16), loss scaling"
      ],
      [
       "**Slow convergence**",
       "Poor initialisation",
       "GPT-style init (scale residual by \\(1/\\sqrt{2N}\\))"
      ],
      [
       "**Training collapse**",
       "MoE load imbalance",
       "Auxiliary load-balancing loss"
      ],
      [
       "**Forgetting**",
       "Catastrophic forgetting in fine-tuning",
       "Low LR, EWC, LoRA, replay buffer"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What do you log to diagnose a loss spike?* Gradient norm, learning rate, loss scale, and the ids of the batch, so the same batch can be replayed."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Clipping repairs NaN.* A NaN gradient stays NaN; skip the step and find the cause."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "60",
   "q": "How do you evaluate an LLM beyond perplexity?",
   "body": [
    {
     "t": "table",
     "head": [
      "Benchmark",
      "What It Tests",
      "Format"
     ],
     "rows": [
      [
       "**MMLU**",
       "World knowledge (57 subjects)",
       "Multiple choice"
      ],
      [
       "**HumanEval**",
       "Code generation",
       "Pass@k"
      ],
      [
       "**GSM8K**",
       "Math reasoning (grade school)",
       "CoT + answer"
      ],
      [
       "**TruthfulQA**",
       "Truthfulness (avoids common misconceptions)",
       "MC + generation"
      ],
      [
       "**MT-Bench**",
       "Multi-turn conversation quality",
       "LLM-as-judge (GPT-4)"
      ],
      [
       "**HELM**",
       "Holistic evaluation (42 scenarios)",
       "Multiple metrics"
      ],
      [
       "**Arena ELO**",
       "Human preference (Chatbot Arena)",
       "Pairwise comparison"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why can a high benchmark score mislead?* Test questions may have leaked into the training data, and prompt format and answer parsing change scores. Keep a private test set for your own task."
    },
    {
     "t": "p",
     "text": "**Misconception:** *A leaderboard picks the best model for your product.* It ranks averages over tasks that are not yours."
    }
   ],
   "kind": "",
   "level": "advanced"
  }
 ],
 "takeaways": [],
 "quiz": null,
 "interview": null
});
