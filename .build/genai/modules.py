"""The data that curriculum_patch.py adds: new modules, single new lessons, header, course blurb and track texts."""

BASE = "fdc50483"   # the last commit before this pass

HEADER = """/* ============================================================================
   GENERATIVE AI AND LLMS — CURRICULUM
   ----------------------------------------------------------------------------
   M0 how an LLM works | M1-M2 controlling a model | M3-M4 serving, LoRA
   M5-M6 retrieval | M7 training and alignment | M8-M10 evaluation, metrics,
   observability | M11-M14 production | M15 beyond text | M16 projects
   Tracks: interview (I1), practice (P1)

   HOW THE CODE IS VERIFIED
   New programs run on the environment in .build/genai/README.md. No model
   runs: tokenizers and configs are real files, the API client is the real
   openai SDK talking to a scripted server (llmkit, lesson 0.7), and numbers
   that need a model are either computed from published facts or marked as
   recorded earlier. Older lessons that measured on GPT-2 logits say so.
   Where a number can only come from a provider, the lesson says whose
   number it is and when it was quoted.
   ========================================================================= */"""

BLURB = ("How a large language model works, from tokens and attention to the model families; the controls on a model and what each does to the distribution; "
         "prompting as an engineering discipline; serving and inference economics; LoRA and the PEFT family; retrieval from chunking to GraphRAG; "
         "the post-training stack from SFT to GRPO; evaluation, metrics and observability; hallucination, cost and guardrails; operations and voice; "
         "production engineering with Azure, OpenAI-compatible and local models; images, audio and video; six enterprise projects; practice tasks and interview questions.")

TRACKS = '''    trackLabels: { learn: "GenAI and LLMs", practice: "Practice", interview: "Interview" },
    trackBlurbs: {
      learn: "17 modules from tokens to production systems. New programs run without a model, against real tokenizers, real configs and the real API client with a scripted server.",
      practice: "Coding tasks, broken programs, architecture cases and a final assessment. Solutions stay folded until you ask.",
      interview: "Questions on four levels, each with a short answer, the detail, a scenario, the likely follow-up and a common wrong answer."
    }'''

M0 = {"short": "M0", "id": "foundations", "dir": "00_foundations", "extra": "numFrom: 0", "first": True,
      "phase": "Phase 0 · How an LLM works", "title": "How a Large Language Model Works",
      "blurb": "What a generative model is and how the field got here, tokens and embeddings, attention computed by hand, the transformer in its three shapes, why it replaced recurrent networks, the path of one prompt through the model, the model families and how to choose between open and proprietary ones, and the stages that turn raw text into an assistant. No model is run: real tokenizers and configuration files, numbers you can follow, and a decode loop with scripted scores.",
      "outcome": "You can explain what happens between a prompt and an answer, compute attention and parameter counts by hand, and read a model's configuration to decide whether and where it can run.",
      "lessons": [
          ("0.1", "Generative AI: What It Is and How We Got Here", "foundation", 30, "must", "Generative versus discriminative, language as a chain of next-token probabilities, a count-based model built and broken, and seventy years of ideas on one timeline.", "generative ai", "language model", "n-gram", "history", "chain rule", "hallucination"),
          ("0.2", "Tokens: How Text Becomes Numbers", "foundation", 35, "must", "Byte-pair encoding from scratch, five real tokenizers on the same texts, tokens per word by language, numbers and code, and the special tokens you did not type.", "tokenization", "bpe", "wordpiece", "sentencepiece", "tiktoken", "special tokens"),
          ("0.3", "Embeddings: Meaning as Vectors", "foundation", 30, "must", "One-hot versus dense, the lookup as a matrix product, dot product, cosine and distance, the size of real embedding tables, and three things called an embedding.", "embeddings", "vectors", "cosine similarity", "one-hot", "vector space"),
          ("0.4", "Attention, Step by Step", "core", 40, "must", "Queries, keys and values on four tokens by hand, why scores are divided by the square root of d, the causal mask, multi-head attention with its shapes, and the memory of long contexts.", "attention", "self-attention", "multi-head", "causal mask", "softmax", "scaled dot product"),
          ("0.5", "The Transformer: Encoder, Decoder and Encoder-Decoder", "core", 40, "must", "One block assembled, attention's blindness to order, sinusoidal and rotary positions, the three shapes of transformer, and parameter counts from the config to the exact published number.", "transformer", "encoder", "decoder", "rope", "positional encoding", "parameters"),
          ("0.6", "Why Transformers Replaced RNNs", "core", 30, "must", "Sequential steps, vanishing gradients and the single-vector bottleneck measured, the KV cache as the price, and why state-space and hybrid models bring recurrence back.", "rnn", "lstm", "vanishing gradient", "parallelism", "mamba", "state space"),
          ("0.7", "What Happens When an LLM Receives a Prompt", "core", 40, "must", "The request on the wire, the chat template and its tokens, prefill, a decode loop with sampling and stop conditions, finish_reason, and where latency comes from.", "inference", "prefill", "decode", "chat template", "kv cache", "finish_reason", "latency"),
          ("0.8", "Model Families: BERT, GPT, T5, LLaMA and the Frontier", "core", 40, "must", "The families and what they were built for, architecture read from real configs, dense versus mixture-of-experts, memory per precision, and open weights versus proprietary APIs.", "bert", "gpt", "t5", "llama", "qwen", "mixture of experts", "open source", "proprietary"),
          ("0.9", "The Life of a Model: Pre-training, Fine-tuning, Alignment and Inference", "core", 35, "must", "What each training stage changes, 6·N·D and 2·N, Chinchilla and why models train past it, the data format of each stage, and the levers an engineer can actually pull.", "pre-training", "fine-tuning", "rlhf", "chinchilla", "scaling laws", "compute"),
      ]}

M14 = {"short": "M14", "id": "engineering", "dir": "14_engineering", "extra": "numFrom: 14",
       "phase": "Phase 6 · Production", "title": "Production LLM Engineering",
       "blurb": "The engineering around the model call: the reference architecture of an enterprise application, one client for OpenAI, Azure OpenAI and local servers, concurrency and rate limits, fallbacks, circuit breakers and routing, caching and deduplication, personal data and governance, testing without a model, and the incidents that recur in production. Every program uses the real openai SDK against a scripted server, so retries, errors, streaming and Azure paths behave as they do in production.",
       "outcome": "You can design, build and operate the layers around an LLM call, and find the cause of a production incident from its symptoms.",
       "lessons": [
           ("14.1", "The Architecture of an Enterprise LLM Application", "core", 40, "must", "Gateway, guards, permission-aware retrieval, model layer, output checks and tracing, each built as a small function, and one request followed through all of them.", "architecture", "gateway", "guardrails", "enterprise", "system design"),
           ("14.2", "One Client for Every Provider: OpenAI, Azure OpenAI and Local Models", "core", 40, "must", "What goes over the wire for OpenAI, Azure (classic and v1), vLLM and Ollama, a provider layer chosen by configuration, typed errors and the SDK's retry rules.", "azure openai", "openai", "vllm", "ollama", "openai-compatible", "errors"),
           ("14.3", "Concurrency, Rate Limits and Backpressure", "advanced", 45, "must", "A simulated provider with request and token limits against the real async client: no control, a semaphore, a token bucket, retries, and priorities when demand exceeds capacity.", "rate limit", "429", "asyncio", "token bucket", "backpressure", "concurrency"),
           ("14.4", "Fallbacks, Circuit Breakers and Model Routing", "advanced", 40, "must", "A fallback chain with deadlines, a circuit breaker traced through an outage, a cost router, and the errors that should and should not trigger each.", "fallback", "circuit breaker", "routing", "cascade", "reliability"),
           ("14.5", "Caching, Batching and Deduplication", "core", 35, "must", "Exact caches and their keys, semantic caches and their false hits, coalescing of identical requests, and when prompt caching or the batch API is the better tool.", "caching", "semantic cache", "coalescing", "batch api", "cost"),
           ("14.6", "Protecting Personal Data: Redaction, Pseudonymisation and Governance", "advanced", 40, "must", "Detection with checksums, reversible pseudonymisation around the model call, logs that leak, and governance rules for providers, regions and retention.", "pii", "privacy", "pseudonymisation", "redaction", "governance", "gdpr"),
           ("14.7", "Testing an LLM Application Without a Model", "core", 35, "must", "The test pyramid: unit tests, contract tests with a scripted server for every failure, golden tests for prompts, and where evaluation with a real model belongs.", "testing", "contract tests", "golden tests", "ci", "mocking"),
           ("14.8", "When Production Breaks: Ten Incidents and How to Find Them", "advanced", 40, "must", "Ten recurring failures with their signals, three reproduced with a scripted server, and the triage order that finds most causes in minutes.", "incidents", "troubleshooting", "debugging", "monitoring", "runbook"),
       ]}

M15 = {"short": "M15", "id": "multimodal", "dir": "15_multimodal", "extra": "numFrom: 15",
       "phase": "Phase 7 · Beyond text", "title": "Images, Audio, Video and What Comes Next",
       "blurb": "Diffusion run with the real sampler on a distribution whose noise predictor is known exactly, text-to-image pipelines and their costs, speech recognition, synthesis and audio tokens from a spectrogram computed by hand, vision-language models and video with documented token rules, and the architectures and trends that have held up, each with a computation instead of a forecast.",
       "outcome": "You can explain how images, audio and video are generated and understood, estimate their cost, and judge a new model or technique with a fixed set of questions.",
       "lessons": [
           ("15.1", "Diffusion: How Images Are Generated from Noise", "core", 40, "must", "The forward process, the noise-prediction objective, DDPM sampling from pure noise to data, classifier-free guidance measured, and fewer steps.", "diffusion", "ddpm", "score", "guidance", "image generation"),
           ("15.2", "Text-to-Image Systems: Latents, Text Encoders and the Pipeline", "core", 35, "should", "Text encoder, denoiser and decoder; latent compression; cross-attention; cost from steps and resolution; safety, provenance and evaluation of images.", "stable diffusion", "latent diffusion", "cross-attention", "clip", "text-to-image"),
           ("15.3", "Speech and Audio: Recognition, Synthesis and Audio Tokens", "core", 35, "should", "A log-mel spectrogram from scratch, Whisper-style recognition and its failures, neural codec tokens, and cascaded versus native audio models.", "speech recognition", "whisper", "tts", "spectrogram", "audio tokens"),
           ("15.4", "Vision-Language Models and Video", "core", 35, "should", "Images as patch tokens, a documented tiling rule for image cost, video budgets, video generation with space-time patches, and where VLMs fail.", "vision language model", "vlm", "patches", "video", "multimodal"),
           ("15.5", "Where the Field Is Going: Architectures and Trends", "advanced", 35, "should", "Test-time compute and majority voting computed, mixture-of-experts routing balance, long context, small models, hybrids, agents and tool protocols, and five questions for any new thing.", "trends", "reasoning models", "mixture of experts", "test-time compute", "agents", "mcp"),
       ]}

M16 = {"short": "M16", "id": "projects", "dir": "16_projects", "extra": "numFrom: 16",
       "phase": "Phase 8 · Enterprise projects", "title": "Six Enterprise Projects",
       "blurb": "Six complete systems from regulated and high-volume industries: complaint handling at a bank, clinical summaries with checked citations, a logistics agent that takes actions, catalogue enrichment and search for a retailer, a support assistant with escalation, and permission-aware knowledge search. Each has requirements, architecture, implementation, failure cases, evaluation and operations, and every program runs against a scripted server.",
       "outcome": "You can design and explain an LLM system for a real business problem: what the model decides, what code decides, what people decide, and how you know it works.",
       "lessons": [
           ("16.1", "Project: Complaint Handling at a Bank", "advanced", 60, "must", "Pseudonymised extraction, validation against the text, deadlines in code, review queues for urgent and uncertain cases, and an evaluation that reports missed urgent complaints first.", "banking", "extraction", "compliance", "pii", "human review"),
           ("16.2", "Project: A Clinical Summary That Cites Its Sources", "advanced", 60, "must", "Per-sentence citations to numbered note lines, doses and drug names checked by code, completeness checks, and a clinician's sign-off.", "healthcare", "summarisation", "citations", "faithfulness", "verification"),
           ("16.3", "Project: A Shipment Exception Agent", "advanced", 60, "must", "Tools that enforce limits, idempotent actions, proposals above a cost threshold, a step budget, an injected instruction that fails, and trajectory evaluation.", "logistics", "agents", "tool calling", "idempotency", "prompt injection"),
           ("16.4", "Project: Catalogue Enrichment and Product Search for a Retailer", "advanced", 60, "must", "Attributes with allowed values and evidence, the cost of a 200,000-product job, resumable batches, and hybrid search with filters.", "retail", "e-commerce", "enrichment", "batch", "hybrid search"),
           ("16.5", "Project: A Customer Support Assistant with Retrieval and Escalation", "advanced", 60, "must", "Hybrid retrieval, answers that must be grounded and relevant, rules for escalation, a two-stage evaluation, and feedback that becomes articles and tests.", "customer support", "rag", "escalation", "groundedness", "feedback"),
           ("16.6", "Project: Permission-Aware Enterprise Knowledge Search", "expert", 60, "must", "Access lists from ingestion to prompt, deduplication that keeps the authoritative copy, recency, revocation, and an audit with a minimal-rights user.", "knowledge management", "enterprise search", "permissions", "acl", "deduplication"),
       ]}

IV = {"short": "I1", "id": "iv_genai", "dir": "01_iv_genai", "extra": 'track: "interview", numPrefix: "I"',
      "phase": "Interview · Question bank", "title": "GenAI and LLM Interview",
      "blurb": "40 questions on four levels, from tokens and sampling to system design and incident diagnosis. Each answer starts with the short version you would say aloud, then the detail, code with its real output or a diagram where it helps, a scenario, the likely follow-up and a common wrong answer.",
      "outcome": "You can explain the mechanisms behind LLM systems, defend a design with numbers, and recognise answers that sound good and are wrong.",
      "lessons": [
          ("i1.1", "Beginner: What the Parts Are", "foundation", 40, "must", "10 questions: LLMs, tokens, embeddings, training stages, sampling, context windows, prompting, RAG, hallucination, open versus proprietary models.", "interview", "beginner", "tokens", "rag", "hallucination"),
          ("i1.2", "Intermediate: How It Works Inside", "core", 45, "must", "10 questions: the transformer, attention mathematically, transformers versus RNNs, a prompt's path, LoRA and QLoRA, context limits, structured output, evaluation, retrieval design, quantisation.", "interview", "intermediate", "transformer", "attention", "lora"),
          ("i1.3", "Advanced: Production Mechanisms", "advanced", 50, "must", "10 questions: hallucination in production, latency, RLHF versus DPO versus GRPO, the KV cache, prompt injection, cost, judge bias, reliability, compression, multimodal inputs.", "interview", "advanced", "latency", "kv cache", "rlhf"),
          ("i1.4", "Expert: Design and Diagnosis", "expert", 55, "must", "10 questions: enterprise design, RAG at scale with permissions, quality and cost incidents, migrations, fine-tune versus RAG, multi-tenant adapters, healthcare guardrails, agent safety, build versus buy.", "interview", "expert", "system design", "incident", "cost"),
      ]}

PR = {"short": "P1", "id": "genai_practice", "dir": "01_genai_practice", "extra": 'track: "practice", numPrefix: "P"',
      "phase": "Practice · Build, debug, design", "title": "Practice and Final Assessment",
      "blurb": "Eight coding tasks with checks, eight broken programs, five architecture cases for a whiteboard, and 24 questions over the whole course. Solutions are folded away, and all of their code was executed.",
      "outcome": "You can build common GenAI components quickly, find the usual bugs by their symptoms, and lead a design discussion.",
      "lessons": [
          ("p1.1", "Build It: Eight Tasks from the Coding Round", "advanced", 60, "must", "Sampling, token budgets, validated extraction, bounded concurrency, hybrid retrieval, resilient calls and PII guards, each with a check and an executed solution.", "coding", "exercises", "sampling", "retrieval", "reliability"),
          ("p1.2", "Debug It: Eight Broken Programs", "advanced", 50, "must", "Cut-off JSON, wrong token estimates, unnormalised vectors, leaking caches, double charges, endless agents, permission leaks and Monday bursts: code, symptom, cause, repair, test.", "debugging", "finish_reason", "cache", "idempotency", "permissions"),
          ("p1.3", "Design It: Five Architecture Cases", "expert", 60, "should", "An enterprise policy assistant, contract extraction at scale, an on-call agent, a bank's voice line, and an LLM platform for twelve teams.", "system design", "architecture", "case study", "platform"),
          ("p1.4", "Final Assessment: 24 Questions", "core", 40, "must", "One question for each important idea, from tokens to incidents, with the lesson to repeat for each one.", "assessment", "quiz", "review"),
      ]}

NEW_MODULES = [M0, M14, M15, M16, PR, IV]
ADDED_LESSONS = [("04_finetuning", ("4.9", "Beyond LoRA: the PEFT Family, Memory and Serving Many Adapters", "advanced", 40, "should", "Adapters, prefix and prompt tuning, IA³ and DoRA counted from a real config, training memory for full fine-tuning, LoRA and QLoRA, and many adapters on one base.", "peft", "dora", "ia3", "prompt tuning", "adapters", "multi-lora"))]
