/* ============================================================================
   INTERVIEW I1.5 — Section 5: HuggingFace & Practical
   ----------------------------------------------------------------------------
   ========================================================================= */
EC.receiveLesson({
 "id": "i1.5",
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
   "text": "Section 5: HuggingFace & Practical",
   "id": "set"
  },
  {
   "t": "drill",
   "n": "81",
   "q": "How do you use HuggingFace Transformers for any task?",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from transformers import AutoModelForSeq2SeqLM, AutoTokenizer, pipeline\n\n# Name the model every time: defaults change, and an unnamed default is not reproducible\nclf = pipeline(\"text-classification\", model=\"distilbert-base-uncased-finetuned-sst-2-english\")\nner = pipeline(\"token-classification\", model=\"dbmdz/bert-large-cased-finetuned-conll03-english\",\n               aggregation_strategy=\"simple\")\nfill = pipeline(\"fill-mask\", model=\"bert-base-uncased\")\ngen = pipeline(\"text-generation\", model=\"gpt2\")\n\nprint(clf(\"The plot was thin but I loved every minute.\"))\nprint([(e[\"entity_group\"], e[\"word\"]) for e in ner(\"Ada Lovelace worked with Babbage in London.\")])\nprint([r[\"token_str\"] for r in fill(\"Paris is the [MASK] of France.\")[:3]])\nprint(gen(\"The capital of France is\", max_new_tokens=8, do_sample=False)[0][\"generated_text\"])\n\n# Transformers 5 removed the summarization and translation pipelines: call generate() yourself\nname = \"Helsinki-NLP/opus-mt-en-fr\"\ntok, model = AutoTokenizer.from_pretrained(name), AutoModelForSeq2SeqLM.from_pretrained(name)\nout = model.generate(**tok(\"The weather is lovely today.\", return_tensors=\"pt\"), max_new_tokens=40)\nprint(tok.decode(out[0], skip_special_tokens=True))"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "[{'label': 'POSITIVE', 'score': 0.9995555281639099}]\n[('PER', 'Ada Lovelace'), ('PER', 'Babbage'), ('LOC', 'London')]\n['capital', 'heart', 'center']\nThe capital of France is the capital of the French Republic, and\nLe temps est beau aujourd'hui."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *When do you stop using `pipeline`?* When you need control of batching, truncation, padding, thresholds or raw logits. Load the tokenizer and model directly."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The default model is fine.* It can change between versions; always pass a model name."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "82",
   "q": "How do you create a custom HuggingFace Dataset?",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from datasets import Dataset, DatasetDict\n\n# From pandas DataFrame\ndataset = Dataset.from_pandas(df)\n\n# From dict\ndataset = Dataset.from_dict({\"text\": texts, \"label\": labels})\n\n# Train/val split\ndataset = dataset.train_test_split(test_size=0.2)\n\n# Map preprocessing\ndef preprocess(examples):\n    return tokenizer(examples[\"text\"], truncation=True, max_length=256)\n\ntokenized = dataset.map(preprocess, batched=True)"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why tokenize without padding in `map`?* Pad per batch with `DataCollatorWithPadding`. Short batches then stay short, which saves compute."
    },
    {
     "t": "p",
     "text": "**Misconception:** *`train_test_split` is stratified.* Pass `stratify_by_column`, and group related rows yourself to prevent leakage."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "83",
   "q": "How do you fine-tune BERT for text classification with HuggingFace?",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from transformers import AutoModelForSequenceClassification, AutoTokenizer\nfrom transformers import Trainer, TrainingArguments\nimport evaluate\n\nmodel_name = \"bert-base-uncased\"\ntokenizer = AutoTokenizer.from_pretrained(model_name)\nmodel = AutoModelForSequenceClassification.from_pretrained(model_name, num_labels=3)\n\nmetric = evaluate.load(\"accuracy\")\n\ndef compute_metrics(eval_pred):\n    logits, labels = eval_pred\n    predictions = logits.argmax(axis=-1)\n    return metric.compute(predictions=predictions, references=labels)\n\ntraining_args = TrainingArguments(\n    output_dir=\"./results\",\n    learning_rate=2e-5,\n    per_device_train_batch_size=16,\n    num_train_epochs=3,\n    weight_decay=0.01,\n    eval_strategy=\"epoch\",\n    save_strategy=\"epoch\",\n    load_best_model_at_end=True,\n)\n\ntrainer = Trainer(\n    model=model,\n    args=training_args,\n    train_dataset=train_ds,\n    eval_dataset=val_ds,\n    compute_metrics=compute_metrics,\n)\n\ntrainer.train()"
    },
    {
     "t": "p",
     "text": "The `evaluate` package is a separate install; `(predictions == labels).mean()` does the same job. This fragment and the ones in questions 64, 82, 84 and 88 expect your own data, so no output is shown."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What would you check if the validation loss rises after epoch 1 while accuracy still improves?* Overconfidence. The model is right more often but more certain when wrong. Check calibration and choose the checkpoint by the metric you need."
    },
    {
     "t": "p",
     "text": "**Misconception:** *2e-5 for 3 epochs is always right.* Search the rate and number of epochs on validation data."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "84",
   "q": "How do you export a model to ONNX for production?",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from optimum.onnxruntime import ORTModelForSequenceClassification\nfrom transformers import AutoTokenizer\n\n# Export to ONNX\nmodel = ORTModelForSequenceClassification.from_pretrained(\n    \"distilbert-base-uncased-finetuned-sst-2-english\",\n    export=True\n)\ntokenizer = AutoTokenizer.from_pretrained(\"distilbert-base-uncased-finetuned-sst-2-english\")\n\n# Save\nmodel.save_pretrained(\"onnx_model/\")\ntokenizer.save_pretrained(\"onnx_model/\")\n\n# Inference: measure the speed on your own hardware\ninputs = tokenizer(\"This movie was great!\", return_tensors=\"np\")\noutputs = model(**inputs)"
    },
    {
     "t": "p",
     "text": "`optimum` with its ONNX Runtime support is a separate install. This code was not run for this page. Project 10.8 exports with `torch.onnx` instead and shows the measured result."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How do you verify an export?* Run the same inputs through both and compare logits within a tolerance, including long, empty and batched inputs."
    },
    {
     "t": "p",
     "text": "**Misconception:** *An ONNX file contains the tokenizer.* Ship the tokenizer and label map with it."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "85",
   "q": "What is tokeniser alignment and why does it matter for NER?",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from transformers import AutoTokenizer\n\ntok = AutoTokenizer.from_pretrained(\"bert-base-cased\")\nwords  = [\"Ranganathan\", \"visited\", \"Kathmandu\"]\nlabels = [\"B-PER\", \"O\", \"B-LOC\"]\n\nenc = tok(words, is_split_into_words=True)\nprevious = None\nfor piece, w in zip(tok.convert_ids_to_tokens(enc[\"input_ids\"]), enc.word_ids()):\n    if w is None:\n        lab = -100                       # special tokens: ignored by the loss\n    elif w != previous:\n        lab = labels[w]                  # the first piece carries the word's label\n    else:\n        lab = -100                       # later pieces: ignored (or I-XXX, if you prefer)\n    previous = w\n    print(f\"{piece:8} word {str(w):5} label {lab}\")"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "[CLS]    word None  label -100\nRa       word 0     label B-PER\n##nga    word 0     label -100\n##nath   word 0     label -100\n##an     word 0     label -100\nvisited  word 1     label O\nKat      word 2     label B-LOC\n##hman   word 2     label -100\n##du     word 2     label -100\n[SEP]    word None  label -100"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *First piece only, or label every piece?* Both work. Evaluate per word in either case, so that long words do not count several times."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Truncation is harmless for NER.* Entities after the cut disappear without a warning."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "86",
   "q": "How does Sentence Transformers training work?",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "from datasets import Dataset\nfrom sentence_transformers import (SentenceTransformer, SentenceTransformerTrainer,\n                                   SentenceTransformerTrainingArguments, losses)\n\nmodel = SentenceTransformer(\"all-MiniLM-L6-v2\")\n# (anchor, positive) pairs: every other positive in the batch serves as a negative\ntrain = Dataset.from_dict({\n    \"anchor\":   [\"reset my password\", \"where is my parcel\", \"cancel my plan\", \"card was declined\"],\n    \"positive\": [\"I cannot log in to my account\", \"track a delivery\", \"stop the subscription\", \"payment failed\"]})\n\nloss = losses.MultipleNegativesRankingLoss(model)\nargs = SentenceTransformerTrainingArguments(output_dir=\"st-out\", num_train_epochs=1, learning_rate=2e-5,\n                                            per_device_train_batch_size=4, report_to=\"none\")\ntrainer = SentenceTransformerTrainer(model=model, args=args, train_dataset=train, loss=loss)\ntrainer.train()\nprint(model.encode([\"I forgot my password\"]).shape)"
    },
    {
     "t": "out",
     "label": "Output when run",
     "text": "(1, 384)"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What can go wrong with in-batch negatives?* Two rows with the same meaning become false negatives for each other. Remove duplicates or avoid placing them in one batch."
    },
    {
     "t": "p",
     "text": "**Misconception:** *A bigger loss means worse embeddings.* The loss depends on batch size; compare on a retrieval or STS metric."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "87",
   "q": "What is the difference between autoregressive and autoencoding models for text generation?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "Autoregressive (GPT)",
      "Autoencoding (BERT)"
     ],
     "rows": [
      [
       "Generation",
       "Natural (left-to-right)",
       "Not designed for generation"
      ],
      [
       "Training",
       "Predict next token",
       "Predict masked tokens"
      ],
      [
       "Inference",
       "Sequential (slow)",
       "Parallel (fast, but not for generation)"
      ],
      [
       "Use case",
       "Chat, code gen, creative writing",
       "Embeddings, classification, NER"
      ]
     ]
    },
    {
     "t": "p",
     "text": "For generation: GPT, LLaMA, Mistral (autoregressive). For understanding: BERT, RoBERTa, DeBERTa (autoencoding)."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Can a masked model generate text?* Yes, by filling masks repeatedly, as in mask-predict and masked diffusion models. It needs several passes and is less common."
    },
    {
     "t": "p",
     "text": "**Misconception:** *BERT is an autoencoder in the strict sense.* It predicts only selected tokens from a corrupted input (a denoising objective)."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "88",
   "q": "How do you handle multi-label text classification?",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "# Key differences from single-label:\n# 1. Use BCEWithLogitsLoss instead of CrossEntropyLoss\n# 2. Labels are multi-hot vectors [0, 1, 1, 0, 1]\n# 3. Use sigmoid (not softmax) for predictions\n# 4. Threshold at 0.5 (or tune per-class thresholds)\n\nfrom transformers import AutoModelForSequenceClassification\n\nmodel = AutoModelForSequenceClassification.from_pretrained(\n    \"bert-base-uncased\",\n    num_labels=10,\n    problem_type=\"multi_label_classification\"  # Key setting\n)\n\n# In compute_metrics:\ndef compute_metrics(eval_pred):\n    logits, labels = eval_pred\n    predictions = (torch.sigmoid(torch.tensor(logits)) > 0.5).int()\n    f1 = f1_score(labels, predictions, average=\"micro\")\n    return {\"f1\": f1}"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why tune a threshold per label?* Rare labels often get probabilities below 0.5 even when ranked correctly."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Accuracy is a good metric.* Subset accuracy is very strict, and per-label accuracy is inflated by negatives."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "89",
   "q": "How do you build a question answering system?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "EXTRACTIVE QA (BERT-based):\n  Input: [CLS] Question [SEP] Context [SEP]\n  Output: Start and end token positions in context\n  Model: AutoModelForQuestionAnswering\n  \nGENERATIVE QA (LLM-based):\n  Input: \"Answer based on context: {context}\\nQuestion: {question}\"\n  Output: Free-form generated answer\n  Model: An instruction-tuned LLM, with retrieval if the context is not given\n  \nOPEN-DOMAIN QA:\n  Query → Retriever (BM25/Dense) → Top-k passages → Reader (BERT/LLM) → Answer"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How does extractive QA handle a question with no answer?* It compares the best span score with the score of the null span at `[CLS]` and abstains below a tuned threshold (SQuAD 2.0)."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The answer is the argmax of start and end separately.* Choose the best pair with start ≤ end and a length limit."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "90",
   "q": "What are the best practices for NLP model evaluation?",
   "body": [
    {
     "t": "ol",
     "items": [
      "**Use multiple metrics:** Accuracy + F1 + per-class precision/recall",
      "**Stratified splits:** Maintain class distribution in train/val/test",
      "**Cross-validation:** Especially for small datasets (5-fold)",
      "**Error analysis:** Manually examine top errors, confusion matrix",
      "**Statistical significance:** Bootstrap CI or McNemar's test",
      "**Slice analysis:** Performance per subgroup (language, text length, domain)",
      "**Calibration:** Check if model confidence matches accuracy",
      "**Adversarial evaluation:** Test with adversarial examples (TextAttack)"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How large must a test set be?* The standard error of an accuracy p is the square root of p(1−p)/n. At 90% with 1,000 examples that is 0.95 points, so a 1-point gain is not convincing."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Testing many times on the test set is harmless.* Each decision based on it leaks information."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "91",
   "q": "What is embedding drift and how do you monitor it?",
   "body": [
    {
     "t": "p",
     "text": "When the input text distribution changes over time:"
    },
    {
     "t": "code",
     "lang": "text",
     "code": "DETECTION:\n  1. Store reference embeddings from training data\n  2. Periodically embed new production data\n  3. Compare distributions (distance between mean vectors, MMD, or a classifier that tries to tell old from new)\n  4. Alert if drift exceeds threshold\n\nCAUSES: New topics, language shift, seasonal patterns, adversarial inputs\nFIXES (after labelling a sample to confirm a real drop): Retrain model, expand training data, update embeddings"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *The embedding distribution moved. Do you retrain?* Not yet. Drift is a reason to look: label a recent sample and check whether quality fell."
    },
    {
     "t": "p",
     "text": "**Misconception:** *No drift alarm means the model is fine.* The meaning of labels can change while inputs look the same (concept drift)."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "92",
   "q": "How do you handle PII (personally identifiable information) in NLP pipelines?",
   "body": [
    {
     "t": "table",
     "head": [
      "Method",
      "Approach",
      "Tool"
     ],
     "rows": [
      [
       "**Regex**",
       "Pattern matching (SSN, email, phone)",
       "Custom rules"
      ],
      [
       "**NER-based**",
       "Detect person names, locations, orgs",
       "spaCy, Presidio"
      ],
      [
       "**LLM-based**",
       "Prompt model to identify/redact PII",
       "An LLM with structured output, run where the data is allowed to go"
      ],
      [
       "**Differential privacy**",
       "Add noise during training",
       "Opacus"
      ],
      [
       "**Anonymisation**",
       "Replace with fake data",
       "Faker library"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How do you evaluate a redaction system?* Recall per PII type on labelled text in every language you serve, because a miss is a leak. Then precision, so the text stays useful."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Removing names anonymises text.* Rare combinations of facts can still identify a person."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "93",
   "q": "What is the difference between word-level, character-level, and subword-level models?",
   "body": [
    {
     "t": "table",
     "head": [
      "Level",
      "Vocab Size",
      "OOV",
      "Sequence Length",
      "Example"
     ],
     "rows": [
      [
       "**Word**",
       "50K-500K",
       "Yes (UNK token)",
       "Short",
       "Word2Vec, GloVe"
      ],
      [
       "**Character**",
       "About 100 to many thousands (256 for bytes)",
       "None",
       "Very long",
       "CharCNN"
      ],
      [
       "**Subword**",
       "30K-250K",
       "None with bytes; WordPiece can still give [UNK]",
       "Medium",
       "BPE, WordPiece"
      ]
     ]
    },
    {
     "t": "p",
     "text": "Almost all modern LLMs use subword tokenisation — best balance of vocabulary size, OOV handling, and sequence length."
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What problems remain with subwords?* Spelling tasks, arithmetic on digits, and uneven cost across languages. Byte-level models avoid the tokenizer but need longer sequences."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Word-level models cannot see new words, so they are useless.* FastText builds vectors from character n-grams."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "94",
   "q": "What are adapter layers and how do they enable efficient fine-tuning?",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "Original Transformer Layer:\n  Input → MultiHeadAttn → LayerNorm → FFN → LayerNorm → Output\n\nWith Adapters:\n  Input → MultiHeadAttn → [Adapter] → LayerNorm → FFN → [Adapter] → LayerNorm → Output\n\nAdapter architecture:\n  Input (d) → Down-project (d→r) → NonLinearity → Up-project (r→d) → + Input\n  \n  Trainable params per adapter: 2 × d × r (2 × 768 × 64 ≈ 98K). Two per layer ≈ 197K vs 7.1M for the full layer"
    },
    {
     "t": "ul",
     "items": [
      "**vs LoRA:** Adapters add new parameters (sequential), LoRA modifies existing weights (parallel). After merging, LoRA has no inference overhead."
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *When are adapters or LoRA more useful than full fine-tuning?* When many tasks share one base model: store a few megabytes per task and load the base once."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Fewer trained parameters means proportionally faster training.* The forward pass and most of the backward pass still run through the whole model."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "95",
   "q": "How do you handle text in multiple scripts (Arabic, Chinese, Hindi)?",
   "body": [
    {
     "t": "ul",
     "items": [
      "**Tokeniser:** SentencePiece (script-agnostic, operates on Unicode codepoints)",
      "**Model:** XLM-R (100 languages), mT5, BLOOM (46 languages + 13 programming languages)",
      "**Preprocessing:** Unicode normalisation (NFC), script detection, right-to-left handling",
      "**Evaluation:** Per-language metrics (not averaged across languages)"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Why is whitespace splitting wrong for Chinese, Japanese and Thai?* These scripts do not mark word boundaries with spaces. Use a segmenter or a subword model that works on raw text."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Lowercasing is neutral everywhere.* Turkish has dotted and dotless i, and many scripts have no case."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "96",
   "q": "What is contrastive learning for NLP?",
   "body": [
    {
     "t": "p",
     "text": "Train model to bring similar examples close and push dissimilar examples apart:"
    },
    {
     "t": "math",
     "tex": "\\mathcal{L} = -\\log \\frac{e^{\\text{sim}(z_i, z_j)/\\tau}}{\\sum_{k \\neq i} e^{\\text{sim}(z_i, z_k)/\\tau}}"
    },
    {
     "t": "ul",
     "items": [
      "**SimCSE:** Use dropout as augmentation — same sentence through BERT twice with different dropout masks → positive pair",
      "**E5, BGE:** Contrastive training with hard negatives for embedding models",
      "**CLIP:** Align text and image embeddings contrastively"
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *What does the temperature do?* A low τ sharpens the softmax, so the hardest negatives dominate the gradient. Too low makes training sensitive to false negatives."
    },
    {
     "t": "p",
     "text": "**Misconception:** *Contrastive learning needs labels.* SimCSE's unsupervised version uses two dropout masks of one sentence."
    }
   ],
   "kind": "",
   "level": "advanced"
  },
  {
   "t": "drill",
   "n": "97",
   "q": "What are the practical differences between small and large models?",
   "body": [
    {
     "t": "table",
     "head": [
      "Aspect",
      "Small (≤1B)",
      "Medium (1-10B)",
      "Large (10B+)"
     ],
     "rows": [
      [
       "Fine-tuning",
       "Full fine-tuning feasible",
       "LoRA recommended",
       "QLoRA / API only"
      ],
      [
       "Inference",
       "CPU possible",
       "GPU needed",
       "Multi-GPU / API"
      ],
      [
       "Few-shot",
       "Poor",
       "Good",
       "Excellent"
      ],
      [
       "Latency",
       "Lowest",
       "Middle",
       "Highest"
      ],
      [
       "Cost",
       "Lowest",
       "Middle",
       "Highest"
      ],
      [
       "Use case",
       "Classification, NER",
       "Summarisation, QA",
       "General assistant, reasoning"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How do you choose?* Start with the smallest model that meets the quality target on your own test set, and count the cost per request including failures."
    },
    {
     "t": "p",
     "text": "**Misconception:** *A larger model is better at every task.* On a narrow task with labelled data, a fine-tuned small model can match it."
    }
   ],
   "kind": "",
   "level": "beginner"
  },
  {
   "t": "drill",
   "n": "98",
   "q": "How do you build a multilingual sentiment analysis system?",
   "body": [
    {
     "t": "code",
     "lang": "python",
     "code": "# Option 1: Multilingual model\nfrom transformers import pipeline\nclassifier = pipeline(\"sentiment-analysis\", model=\"nlptown/bert-base-multilingual-uncased-sentiment\")\nresult = classifier(\"Das ist großartig!\")  # German\n\n# Option 2: Translate + monolingual\nfrom transformers import AutoModelForSeq2SeqLM, AutoTokenizer\nname = \"Helsinki-NLP/opus-mt-fr-en\"          # one model per language pair\ntok, mt = AutoTokenizer.from_pretrained(name), AutoModelForSeq2SeqLM.from_pretrained(name)\nids = mt.generate(**tok(\"C'est magnifique !\", return_tensors=\"pt\"), max_new_tokens=60)\nresult = en_classifier(tok.decode(ids[0], skip_special_tokens=True))\n\n# Option 3: Fine-tune XLM-R on multilingual sentiment data (3 classes: negative, neutral, positive)\nfrom transformers import AutoModelForSequenceClassification\nmodel = AutoModelForSequenceClassification.from_pretrained(\"xlm-roberta-base\", num_labels=3)"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *How would you evaluate it?* Macro-average over languages on native text, not on translated English, and report each language."
    },
    {
     "t": "p",
     "text": "**Misconception:** *One threshold suits all languages.* Confidence can be calibrated differently in each."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "99",
   "q": "What are the main trends in NLP, and what stays the same?",
   "body": [
    {
     "t": "table",
     "head": [
      "Trend",
      "Description"
     ],
     "rows": [
      [
       "**Long-context models**",
       "Contexts of hundreds of thousands of tokens or more"
      ],
      [
       "**Multimodal**",
       "Text + image + audio + video in one model"
      ],
      [
       "**Efficient architectures**",
       "Mamba, RWKV, Hyena (sub-quadratic)"
      ],
      [
       "**Agentic NLP**",
       "LLMs as agents with tool use and planning"
      ],
      [
       "**Synthetic data**",
       "LLM-generated training data at scale"
      ],
      [
       "**Alignment**",
       "Preference learning (RLHF, DPO) and feedback from models (RLAIF)"
      ],
      [
       "**On-device models**",
       "Small quantised models on phones and laptops"
      ],
      [
       "**Structured generation**",
       "Output that is guaranteed to match a schema"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Which older skills stay useful?* Data quality, evaluation design, error analysis and knowing when a simple baseline is enough."
    },
    {
     "t": "p",
     "text": "**Misconception:** *New architectures replace the basics.* Most product failures come from data, evaluation and integration."
    }
   ],
   "kind": "",
   "level": "intermediate"
  },
  {
   "t": "drill",
   "n": "100",
   "q": "Design a complete NLP system for customer support ticket routing.",
   "body": [
    {
     "t": "code",
     "lang": "text",
     "code": "REQUIREMENTS: Route incoming tickets to correct department (billing, technical, returns, general)\n\nARCHITECTURE:\n  ┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌──────────────┐\n  │ Ticket Input│────→│ Preprocessor │────→│ Classifier  │────→│ Router/Queue │\n  │ (API/email) │     │ (clean, PII) │     │ (BERT/LLM)  │     │ (Kafka)     │\n  └─────────────┘     └──────────────┘     └─────────────┘     └──────────────┘\n                                                  ↓\n                                           ┌─────────────┐\n                                           │ Confidence  │\n                                           │ Check       │──→ Human review (threshold set on validation data)\n                                           └─────────────┘\n\nMODEL CHOICES:\n  - DistilBERT fine-tuned (fast and cheap; accuracy depends on how distinct the departments are)\n  - LLM zero-shot (no training, higher cost per ticket)\n  - Hybrid: DistilBERT primary + LLM fallback for low-confidence\n\nTRAINING DATA: start with a few hundred labelled tickets per category; plot a learning curve before buying more\nMETRICS: Macro-F1, per-class accuracy, routing latency p95\nMONITORING: Drift detection on embedding distributions, daily accuracy sampling"
    },
    {
     "t": "p",
     "text": "**Likely follow-up:** *Walk through the first two weeks.* Read a few hundred tickets, agree the label guide, measure how often two people agree, build a TF-IDF baseline, then fine-tune. Deploy in shadow mode before routing real tickets."
    },
    {
     "t": "p",
     "text": "**Misconception:** *The model is the hard part.* Changing department definitions, duplicate tickets and missing feedback on wrong routes cause most failures."
    }
   ],
   "kind": "",
   "level": "expert"
  }
 ],
 "takeaways": [],
 "quiz": null,
 "interview": null
});
