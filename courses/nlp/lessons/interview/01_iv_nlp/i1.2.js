/* ============================================================================
   INTERVIEW I1.2 — Section 2: Advanced NLP & Transformers
   ----------------------------------------------------------------------------
   ========================================================================= */
EC.receiveLesson({
 "id": "i1.2",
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
   "text": "Section 2: Advanced NLP & Transformers",
   "id": "set"
  },
  {
   "t": "drill",
   "n": "21",
   "q": "What is the KV-cache in Transformer inference?",
   "body": [
    {
     "t": "p",
     "text": "During autoregressive generation, at step \\(t\\), the keys and values for tokens \\(1\\) to \\(t-1\\) don't change. The KV-cache stores previously computed K and V matrices so they're not recomputed:"
    },
    {
     "t": "ul",
     "items": [
      "**Without cache:** each step recomputes attention for all \\(t\\) tokens, \\(O(t^2)\\) → \\(O(n^3)\\) total for \\(n\\) tokens",
      "**With cache:** \\(O(t)\\) per token → \\(O(n^2)\\) total",
      "**Memory cost:** 2 × layers × KV heads × head size × seq_len × batch × bytes per number. With full multi-head attention, KV heads × head size = \\(d_{model}\\)",
      "LLaMA 2 70B (80 layers, 8 KV heads of size 128, 16-bit) at 4,096 tokens: 2 × 80 × 8 × 128 × 4,096 × 2 bytes ≈ **1.3 GB** per request. Without grouped KV heads it would be 8 times that"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What limits batch size at inference?* Often the cache rather than the weights: it grows with batch size, layers, key/value heads and length. Grouped-query attention and quantised caches reduce it."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The cache makes generation constant time per token.* Each new token still attends to all earlier ones, so the cost per token grows with length."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "22",
   "q": "Explain Flash Attention.",
   "body": [
    {
     "t": "p",
     "text": "Standard attention: compute full \\(N \\times N\\) attention matrix in HBM (slow GPU memory). Flash Attention tiles the computation — loads blocks of Q, K, V into SRAM (fast on-chip memory), computes local attention, and accumulates results:"
    },
    {
     "t": "ul",
     "items": [
      "**IO complexity:** \\(O(N^2 d^2 / M)\\) HBM accesses vs \\(O(Nd + N^2)\\) (where \\(M\\) = SRAM size)",
      "**Result:** 2-4× faster in the paper's GPU tests, exact (not approximate), enables longer sequences",
      "**Flash Attention 2:** Better parallelism across sequence length dimension",
      "**Flash Attention 3:** FP8 support, async prefetching"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Does Flash Attention change the results?* Only by floating-point rounding. It computes the same function, so a trained model can use it without retraining. In PyTorch, `scaled_dot_product_attention` selects it when the hardware allows."
    },
    {
     "t": "p",
     "text": "**Misconception:** *It makes attention linear.* The arithmetic is still quadratic in length; it reduces memory traffic and no longer stores the N×N matrix."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "23",
   "q": "What are GQA, MQA, and MHA?",
   "body": [
    {
     "t": "table",
     "head": [
      "Method",
      "Keys/Values per head",
      "Models",
      "Memory"
     ],
     "rows": [
      [
       "**MHA** (Multi-Head)",
       "Each head has its own K, V",
       "BERT, GPT-3",
       "Highest"
      ],
      [
       "**MQA** (Multi-Query)",
       "All heads share ONE K, V",
       "PaLM, Falcon",
       "Lowest (~1/h of MHA)"
      ],
      [
       "**GQA** (Grouped-Query)",
       "Groups of heads share K, V",
       "LLaMA 2 70B, Mistral",
       "Middle ground"
      ]
     ]
    },
    {
     "t": "p",
     "text": "GQA with \\(g\\) groups: \\(g=1\\) is MQA, \\(g=h\\) is MHA. LLaMA 2 70B uses \\(g=8\\) for 64 heads."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why share keys and values rather than queries?* Only keys and values are stored in the cache. Sharing them reduces memory and the bandwidth needed at every decoding step."
    },
    {
     "t": "p",
     "text": "**Misconception:** *GQA makes training much cheaper.* Its main benefit is at inference."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "24",
   "q": "What is speculative decoding?",
   "body": [
    {
     "t": "p",
     "text": "Use a small \"draft\" model to generate \\(k\\) tokens quickly, then verify all \\(k\\) in parallel with the large model. Draft tokens are accepted from left to right until the first rejection:"
    },
    {
     "t": "ul",
     "items": [
      "**Speedup:** the papers report about 2-3×; the output has the same distribution as sampling from the large model",
      "**Rejection:** If draft token \\(i\\) is rejected, resample from adjusted distribution and discard tokens \\(i+1\\) to \\(k\\)",
      "**Requirement:** Draft model must be much faster (e.g., 7B draft for 70B target)"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *When does it make generation slower?* When the draft model is rarely right, when the draft is not much faster, or when the server already fills the hardware with a large batch."
    },
    {
     "t": "p",
     "text": "**Misconception:** *It trades quality for speed.* With the correct acceptance rule the output distribution is exactly that of the large model."
    }
   ],
   "kind": "",
   "level": "expert"
  },
  {
   "t": "drill",
   "n": "25",
   "q": "What is PagedAttention (vLLM)?",
   "body": [
    {
     "t": "p",
     "text": "KV-cache memory is wasted due to fragmentation (pre-allocated for max_seq_len). PagedAttention borrows OS virtual memory concepts:"
    },
    {
     "t": "ul",
     "items": [
      "Divide KV-cache into fixed-size \"pages\" (blocks)",
      "Allocate pages on demand as sequence grows",
      "Non-contiguous physical memory mapped via page table",
      "**Result:** Near-zero waste, 2-4× higher throughput in the paper's tests, enables continuous batching"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What is the cost of paging the cache?* An extra lookup from logical to physical blocks, and attention kernels that handle non-contiguous memory."
    },
    {
     "t": "p",
     "text": "**Misconception:** *It makes one request faster.* It mainly raises throughput by fitting more requests in memory at once."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "26",
   "q": "Explain RoPE (Rotary Position Embedding).",
   "body": [
    {
     "t": "p",
     "text": "RoPE encodes position by rotating the query and key vectors in 2D subspaces:"
    },
    {
     "t": "math",
     "tex": "f(x, m) = x \\cdot e^{im\\theta}"
    },
    {
     "t": "ul",
     "items": [
      "Position \\(m\\) rotates each pair of dimensions by angle \\(m\\theta_i\\)",
      "The dot product \\(q \\cdot k\\) naturally depends on relative position \\(m - n\\)",
      "**Advantages:** Relative position awareness, can be extended to longer sequences by rescaling the frequencies (NTK-aware scaling, YaRN), no separate positional embedding to add",
      "**Used by:** LLaMA, Mistral, Qwen, Gemma"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Prove in one line that the score depends only on relative position.* In each 2D pair the dot product of a vector rotated by mθ and one rotated by nθ equals the dot product of the first rotated by (m − n)θ with the unrotated second, because rotations preserve inner products."
    },
    {
     "t": "p",
     "text": "**Misconception:** *RoPE works at any length.* Quality falls beyond the training length unless the frequencies are rescaled and the model is adapted."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "27",
   "q": "What is BPE tokenisation and how does it work step by step?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "Corpus counts: low ×5, lower ×2, newest ×6, widest ×3\n\nStep 1: Start from characters plus an end-of-word symbol\n        \"low\" → l o w </w>\n\nStep 2: Count all adjacent pairs, weighted by word count\n        (e, s): 9   (s, t): 9   (t, </w>): 9   (l, o): 7 ...\n\nStep 3: Merge the most frequent pair everywhere (ties: first seen)\n        (e, s) → \"es\"\n\nStep 4: Repeat until the vocabulary has the size you want\n        next merges:  es+t → \"est\",  est+</w> → \"est</w>\",  l+o → \"lo\",  lo+w → \"low\"\n\nAfter 6 merges:  low → low </w>     lower  → low e r </w>\n                 newest → ne w est</w>     widest → w i d est</w>"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why does GPT-2 use byte-level BPE?* The base alphabet is the 256 bytes, so any text can be encoded and no unknown token is needed."
    },
    {
     "t": "p",
     "text": "**Misconception:** *BPE re-counts pairs when it encodes new text.* At encoding time it only replays the learned merges, in the order they were learned."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "28",
   "q": "How do you handle class imbalance in text classification?",
   "body": [
    {
     "t": "table",
     "head": [
      "Strategy",
      "Method"
     ],
     "rows": [
      [
       "**Data-level**",
       "Oversampling minority (back-translation, paraphrasing), undersampling majority"
      ],
      [
       "**Loss-level**",
       "Weighted cross-entropy, focal loss (\\(\\gamma\\)=2), class-balanced loss"
      ],
      [
       "**Architecture**",
       "Ensemble of models trained on balanced subsets"
      ],
      [
       "**Threshold**",
       "Adjust decision threshold using precision-recall curve"
      ],
      [
       "**Augmentation**",
       "Synonym replacement, random insertion/swap/deletion, LLM-generated examples"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Which metric do you report?* Macro-F1 or the precision–recall curve of the rare class. Accuracy can be 99% for a model that never predicts it."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Resample first, then split.* Duplicates then land in both training and test sets and inflate the score. Split first."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "29",
   "q": "What is the difference between static and contextual embeddings?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "Static (Word2Vec, GloVe)",
      "Contextual (BERT, GPT)"
     ],
     "rows": [
      [
       "Representation",
       "One vector per word",
       "Different vector per context"
      ],
      [
       "Polysemy",
       "Can't handle (\"bank\" = one vector)",
       "Handles naturally (\"river bank\" ≠ \"bank account\")"
      ],
      [
       "Training",
       "Unsupervised co-occurrence",
       "Self-supervised (MLM or LM)"
      ],
      [
       "Dimension",
       "100-300",
       "768-4096+"
      ],
      [
       "Compute",
       "Lookup table",
       "Full forward pass"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Can you get a static vector from BERT?* Yes: average a word's contextual vectors over many sentences. It works for similarity lists but discards the benefit of context."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Contextual embeddings are always better.* For sentence similarity, raw BERT averages can be worse than averaged GloVe vectors unless the model is fine-tuned for that task."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "30",
   "q": "How does BERT handle multiple sentences / sentence pairs?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "Input: [CLS] Sentence A [SEP] Sentence B [SEP]\n\nToken embeddings:      E_[CLS]  E_w1  E_w2  E_[SEP]  E_w3  E_w4  E_[SEP]\nSegment embeddings:    E_A      E_A   E_A   E_A      E_B   E_B   E_B\nPosition embeddings:   E_0      E_1   E_2   E_3      E_4   E_5   E_6\n\nFinal input = Token + Segment + Position (element-wise sum)"
    },
    {
     "t": "p",
     "text": "Tasks using sentence pairs: NLI, paraphrase detection, question answering, semantic similarity"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Do all BERT-like models use segment ids?* No. RoBERTa ignores them, and DistilBERT has no segment embedding at all. The separator tokens carry the boundary."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Order does not matter for pairs.* NLI is directional: swapping premise and hypothesis changes the correct answer."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "31",
   "q": "What is knowledge distillation for NLP models?",
   "body": [
    {
     "t": "p",
     "text": "Train a smaller \"student\" model to mimic a larger \"teacher\" model:"
    },
    {
     "t": "math",
     "tex": "\\mathcal{L} = \\alpha \\cdot \\mathcal{L}_{CE}(y, \\hat{y}_{student}) + (1-\\alpha) \\cdot T^2 \\cdot \\text{KL}(\\sigma(\\frac{z_t}{T}) \\| \\sigma(\\frac{z_s}{T}))"
    },
    {
     "t": "ul",
     "items": [
      "\\(T\\) = temperature (typically 2-10, softens probabilities)",
      "**DistilBERT:** 6 layers (vs BERT's 12), 97% of BERT's GLUE performance, 60% faster, 40% smaller (the authors' figures)",
      "**TinyBERT:** Also distills attention matrices and hidden states",
      "**Use case:** Production deployment where latency matters"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why multiply the soft loss by T²?* The gradients of the softened loss scale as 1/T², so the factor keeps the balance between the two losses when T changes."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The student only learns labels.* The teacher's probabilities also say which wrong classes are nearly right, which is more information per example."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "32",
   "q": "Explain the Transformer feed-forward network (FFN).",
   "body": [
    {
     "t": "p",
     "text": "Each Transformer layer has an FFN applied independently to each position:"
    },
    {
     "t": "math",
     "tex": "\\text{FFN}(x) = \\text{GELU}(xW_1 + b_1)W_2 + b_2"
    },
    {
     "t": "ul",
     "items": [
      "\\(W_1 \\in \\mathbb{R}^{d_{model} \\times d_{ff}}\\), \\(W_2 \\in \\mathbb{R}^{d_{ff} \\times d_{model}}\\)",
      "Typically \\(d_{ff} = 4 \\times d_{model}\\) (BERT: 768→3072→768)",
      "Acts as a \"memory\" — stores factual associations (editing FFN weights can change a stored fact, though this is not the whole picture)",
      "**SwiGLU** (used in LLaMA): \\(\\text{SwiGLU}(x) = (\\text{Swish}(xW_1) \\odot xV)W_2\\) — often slightly better than GELU at equal parameters"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What share of BERT-base's parameters is in the FFN?* About 57 million of 110 million: 12 layers × (2 × 768 × 3072). It is the largest part."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The FFN mixes information between tokens.* It acts on each position separately; only attention mixes positions."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "33",
   "q": "What is Layer Normalisation and why is it preferred over Batch Norm in NLP?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "Batch Norm",
      "Layer Norm"
     ],
     "rows": [
      [
       "Normalises across",
       "Batch dimension",
       "Feature dimension"
      ],
      [
       "Dependency",
       "Needs batch statistics",
       "Independent per sample"
      ],
      [
       "Variable length",
       "Problematic (padding)",
       "Works naturally"
      ],
      [
       "Inference",
       "Needs running mean/var",
       "Same as training"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Pre-Norm vs Post-Norm:**"
    },
    {
     "t": "ul",
     "items": [
      "Post-Norm (original): \\(\\text{LN}(x + \\text{Sublayer}(x))\\) — harder to train deep models",
      "Pre-Norm (GPT-2+): \\(x + \\text{Sublayer}(\\text{LN}(x))\\) — more stable, used in most modern LLMs"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why is learning-rate warmup more important with post-norm?* The residual path passes through a normalisation at every layer, so gradients near the input and output differ strongly at the start of training and large early steps can diverge."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Layer norm averages over the batch.* It normalises the features of each token on its own."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "34",
   "q": "What are the common NLP evaluation metrics beyond accuracy?",
   "body": [
    {
     "t": "table",
     "head": [
      "Metric",
      "Use Case",
      "Formula"
     ],
     "rows": [
      [
       "**BLEU**",
       "Translation",
       "Modified n-gram precision"
      ],
      [
       "**ROUGE-L**",
       "Summarisation",
       "Longest common subsequence F1"
      ],
      [
       "**METEOR**",
       "Translation",
       "Considers synonyms, stems"
      ],
      [
       "**BERTScore**",
       "Any generation",
       "Cosine similarity of BERT embeddings"
      ],
      [
       "**Perplexity**",
       "Language model quality",
       "\\(2^{H}\\), with \\(H\\) in bits per token"
      ],
      [
       "**F1 (token overlap)**",
       "Extractive QA (for NER use entity-level F1)",
       "Token-overlap F1 between pred and gold"
      ],
      [
       "**Exact Match**",
       "QA",
       "Prediction exactly matches answer"
      ],
      [
       "**SacreBLEU**",
       "Translation (standardised)",
       "Standardised BLEU with fixed tokenisation"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Which metrics need a human or model judge?* Faithfulness, helpfulness and coherence. Overlap metrics cannot see a fluent sentence with a wrong number in it."
    },
    {
     "t": "p",
     "text": "**Misconception:** *A single metric is enough.* Report one main metric fixed in advance, plus checks for the failures you care about."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "35",
   "q": "How does T5 unify all NLP tasks?",
   "body": [
    {
     "t": "p",
     "text": "T5 (Text-to-Text Transfer Transformer) converts every NLP task to text-to-text format:"
    },
    {
     "t": "code",
     "lang": "text",
     "code": "Translation:     \"translate English to French: The house is wonderful.\" → \"La maison est merveilleuse.\"\nSummarization:   \"summarize: <long article>\" → \"<summary>\"\nClassification:  \"sst2 sentence: This movie was great\" → \"positive\"\nQA:              \"question: What is the capital? context: ...\" → \"Paris\"\nNER:             \"ner: John went to Paris\" → \"John: PER, Paris: LOC\""
    },
    {
     "t": "p",
     "text": "**Pre-training:** Span corruption (mask random spans, predict them). Encoder-decoder architecture."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What is the drawback of text-to-text for classification?* The model can generate a string that is not a label, and you must map or constrain the output. You also pay for a decoder."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The prefix is an instruction the model understands.* In the original T5 it is a fixed marker learned in training, not free-form instruction following."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "36",
   "q": "What is the difference between RoBERTa and BERT?",
   "body": [
    {
     "t": "table",
     "head": [
      "Change",
      "BERT",
      "RoBERTa"
     ],
     "rows": [
      [
       "NSP objective",
       "Yes",
       "Removed (no loss in quality)"
      ],
      [
       "Training data",
       "16GB (BookCorpus + Wikipedia)",
       "160GB (+ CC News, Stories, Web)"
      ],
      [
       "Batch size",
       "256",
       "8K"
      ],
      [
       "Training steps",
       "1M",
       "500K (more data, larger batch)"
      ],
      [
       "Masking",
       "Mostly static (masks fixed when the data was prepared, with 10 copies)",
       "Dynamic (new mask each epoch)"
      ],
      [
       "Result",
       "—",
       "Higher on GLUE, RACE and SQuAD"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What does RoBERTa teach about comparing models?* Training budget and data can matter more than the new objective. A fair comparison gives the baseline the same budget."
    },
    {
     "t": "p",
     "text": "**Misconception:** *RoBERTa is a new architecture.* It is BERT's architecture with another tokenizer and training recipe."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "37",
   "q": "How do you build a production NLP pipeline?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "DATA PIPELINE:\n  Raw Text → Language Detection → Encoding Normalization (UTF-8)\n  → PII Redaction → Deduplication → Quality Filtering\n\nMODEL PIPELINE:\n  Text → Tokenizer → Model → Post-processing → Response\n  \nSERVING:\n  HuggingFace Pipeline → ONNX export → TensorRT optimization\n  → Triton Inference Server → Load Balancer → API\n\nMONITORING:\n  - Token distribution shift (embedding drift)\n  - Latency p50/p95/p99\n  - Error rate by input language\n  - Output quality sampling"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What do you version together?* Tokenizer, model weights, label map, preprocessing code and decision thresholds. Changing one without the others breaks predictions silently."
    },
    {
     "t": "p",
     "text": "**Misconception:** *ONNX or TensorRT is always the first step.* First check whether the model meets the latency target; batching or a smaller model may be enough."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "38",
   "q": "What is cross-lingual transfer and how do multilingual models work?",
   "body": [
    {
     "t": "p",
     "text": "Multilingual models (mBERT, XLM-R) are trained on text from 100+ languages simultaneously. They develop a shared representation space where similar concepts across languages are close:"
    },
    {
     "t": "ul",
     "items": [
      "**Zero-shot transfer:** Fine-tune on English NER, evaluate on German — works well for related languages",
      "**Why it works:** Shared subwords, similar sentence structures, and attention patterns that generalise",
      "**XLM-R:** 100 languages, 270M (base) or 550M (large) parameters, trained with MLM only (no parallel data needed)"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *When does zero-shot transfer fail?* For languages that are distant from the training language, use another script or have little pretraining data, and when the tokenizer splits them into many pieces."
    },
    {
     "t": "p",
     "text": "**Misconception:** *\"Supports 100 languages\" means equal quality.* Evaluate each language separately."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "39",
   "q": "What is coreference resolution?",
   "body": [
    {
     "t": "p",
     "text": "Identifying all mentions in text that refer to the same entity:"
    },
    {
     "t": "code",
     "lang": "text",
     "code": "\"Alice went to the store. She bought milk. The woman then drove home.\"\n ───── ─────────────── ──── ──────────\n   └─────────────────┴──────┴─── All refer to \"Alice\""
    },
    {
     "t": "ul",
     "items": [
      "**Approaches:** Mention-pair models, mention-ranking models, span-based (Lee et al.), LLM-based",
      "**Metrics:** MUC, B³, CEAF, CoNLL average",
      "**Modern:** SpanBERT with span ranking reports 79.6 CoNLL F1 on OntoNotes, and later sequence-to-sequence models pass 80. Long documents and cases that need world knowledge remain hard"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why is it hard to evaluate?* The output is a set of clusters. MUC, B³ and CEAF count partial clusters differently, so the CoNLL score averages the three."
    },
    {
     "t": "p",
     "text": "**Misconception:** *It is only pronoun resolution.* It also links names and noun phrases, as in \"Alice … the engineer\"."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "40",
   "q": "What is the difference between extractive and abstractive summarisation?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "Extractive",
      "Abstractive"
     ],
     "rows": [
      [
       "Method",
       "Select important sentences from source",
       "Generate new sentences"
      ],
      [
       "Model",
       "TextRank, BERT + sentence scoring",
       "T5, BART, Pegasus"
      ],
      [
       "Faithfulness",
       "Copies the source, but can mislead by dropping context",
       "May hallucinate"
      ],
      [
       "Fluency",
       "May be choppy",
       "More natural"
      ],
      [
       "Evaluation",
       "ROUGE overlap",
       "ROUGE + BERTScore + faithfulness"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How do you check an abstractive summary for invented facts?* Split it into claims and test whether the source **entails** each one with an NLI model, then have people read a sample."
    },
    {
     "t": "p",
     "text": "**Misconception:** *High ROUGE means a correct summary.* One changed digit barely moves ROUGE."
    }
   ],
   "kind": "",
   "level": "beginner"
  }
 ],
 "takeaways": [],
 "quiz": null,
 "interview": null
});
