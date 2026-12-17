"""One-off: add Modules 0, 15, 16, lesson 3.9 and the interview and practice tracks. Starts from the committed file."""
import json, re, subprocess
P = "courses/langchain/curriculum.js"
s = subprocess.run(["git", "show", "69a59cc8:" + P], capture_output=True).stdout.decode("utf8").replace("\r\n", "\n")
j = lambda x: json.dumps(x, ensure_ascii=False)
def les(id_, title, diff, mins, tier, summary, *kw):
    return f'          {{ id: {j(id_)}, title: {j(title)}, difficulty: {j(diff)}, minutes: {mins}, tier: {j(tier)},\n            summary: {j(summary)},\n            keywords: {j(list(kw))} }}'
def mod(short, id_, dir_, phase, title, blurb, outcome, lessons, extra):
    return (f'      /* ================================================================\n  {short}\n         ================================================================ */\n      {{\n        id: {j(id_)},\n        short: "{short}",\n        {extra},\n        dir: {j(dir_)},\n'
            f'        phase: {j(phase)},\n        title: {j(title)},\n        blurb: {j(blurb)},\n        outcome: {j(outcome)},\n        lessons: [\n' + ",\n".join(lessons) + "\n        ]\n      }")
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:80]); s = s.replace(a, b)

M0 = mod("M0", "start", "00_start", "Phase 0 · Start here", "Before the First Chain",
  "Which package does what, a project that starts safely, the parts of Python that every later lesson uses, and the providers behind one interface. Skip it if you have shipped an application with a model before.",
  "You can set up a project with locked versions and safe keys, run it without a key, and change the provider in one line.",
  [les("0.1", "The Ecosystem: Which Package Does What", "foundation", 30, "must", "LangChain, LangGraph, LangSmith and the provider packages, what depends on what, the names from before version 1.0 and their replacements, and a program that finds old code.", "ecosystem", "langchain-core", "langgraph", "langsmith", "versions", "migration", "legacy"),
   les("0.2", "A Project That Starts Safely", "foundation", 35, "must", "Folders, locked versions, settings that fail early, keys that never reach a log, and the scripted model that every program of this course uses.", "setup", "uv", "pydantic-settings", "env", "secrets", "project structure", "fake model"),
   les("0.3", "The Python You Will Need: Types, Pydantic, Async", "foundation", 35, "must", "Type hints that the libraries read at run time, Pydantic models and validators, generators, and async code with limits and timeouts.", "typing", "TypedDict", "Annotated", "pydantic", "asyncio", "generators"),
   les("0.4", "Providers: Models, Parameters, Failures, Cost", "core", 40, "must", "OpenAI, Azure, Anthropic, Gemini, Bedrock and local models behind one interface: what is the same, what is not, timeouts and retries against a simulated server, and what a call costs.", "openai", "azure", "anthropic", "gemini", "bedrock", "ollama", "init_chat_model", "timeouts", "cost")], "numFrom: 0")
N39 = les("3.9", "Middleware: the Hooks of an Agent", "advanced", 40, "must", "The six hooks and their order, the ready classes for limits, approval, privacy and long histories, a middleware of your own with state, and the line between middleware and a graph.", "middleware", "before_model", "wrap_model_call", "HumanInTheLoopMiddleware", "PIIMiddleware", "limits")
M15 = mod("M15", "deploy", "15_deploy", "Phase 5 · Production", "From Graph to Service",
  "Everything between a graph that works and a service that people depend on: FastAPI with a stream, login and tenants, saved state in PostgreSQL, long runs in a queue with workers, containers and releases that do not lose waiting runs, and the logs, metrics and alerts that show an agent which is broken without any error. The services, the queue and the database were run while these lessons were written. The container files were not.",
  "You can put an agent behind an API, keep customers apart, survive a crash and a release, and notice when it gets worse.",
  [les("15.1", "From Graph to Service: FastAPI and Streaming", "core", 40, "must", "An API around a compiled graph: typed requests, server-sent events, one run per conversation, errors after the first byte, and a clean stop when the browser closes.", "fastapi", "sse", "streaming", "thread_id", "409", "request_drain"),
   les("15.2", "Login, Tenants and Limits", "advanced", 40, "must", "A signed token becomes a context that the model cannot change, tools that check the owner, limits for requests and money, and a test suite that plays the attacker.", "jwt", "authentication", "multi-tenancy", "context_schema", "ToolRuntime", "rate limit", "security"),
   les("15.3", "Saved State in PostgreSQL", "advanced", 40, "must", "A connection pool that lives as long as the application, a process that is killed in the middle of a run and continued by another one, how often state is written, and deleting it.", "postgres", "AsyncPostgresSaver", "lifespan", "durability", "connection pool", "retention"),
   les("15.4", "Long Runs: Queue, Worker, Cancel", "advanced", 45, "must", "A job queue in one table, leases, a worker that continues where a dead one stopped, cancel and release with the same mechanism, and progress for a browser that comes back.", "queue", "worker", "skip locked", "lease", "RunControl", "cancel", "background jobs"),
   les("15.5", "Containers, Releases and Scaling", "advanced", 42, "must", "A small image, health checks that tell the truth, old runs that continue with new code, prompts released like code, and a capacity plan that starts with the quota of the provider.", "docker", "health check", "deployment", "versioning", "migration", "capacity", "canary"),
   les("15.6", "Operating It: Logs, Metrics, Cost, Alerts", "advanced", 42, "must", "One line for each run, metrics about the shape of the work, cost per solved task, alerts with a burn rate, and a report that finds the bad release although nothing failed.", "logging", "metrics", "monitoring", "cost", "alerts", "slo", "burn rate")], "numFrom: 15")
M16 = mod("M16", "projects", "16_projects", "Phase 6 · Projects", "Eight Projects",
  "Eight complete applications, from one model call to a support desk with login, approvals and a database. Each one has the same parts: problem and requirements, architecture, state, nodes and edges, implementation, failures, tests, evaluation, deployment and monitoring. Every program runs without a key, against a scripted model.",
  "You have eight projects that you can explain: why this design, what can fail, how it is tested, and what it needs before real users.",
  [les("16.1", "Project: A Mail Reader That Fills a Form", "core", 60, "must", "A prompt, a typed answer, a check of the facts against the mail, one repair, an API, and an evaluation that looks at the expensive mistakes first.", "structured output", "validation", "fastapi", "evaluation"),
   les("16.2", "Project: An Assistant with Real Tools", "core", 60, "must", "A rate service over HTTP, a calculator without eval, Python in its own process, limits for calls, and an evaluation of the path and not only of the answer.", "tool calling", "httpx", "subprocess", "error handling", "trajectory"),
   les("16.3", "Project: Questions about Documents, with Sources", "advanced", 60, "must", "Files, splitting at headings, two searches in one ranking, answers with quotes that code checks, questions that must be declined, and rights in the filter.", "rag", "citations", "hybrid search", "chunking", "abstention"),
   les("16.4", "Project: An Assistant That Remembers", "advanced", 60, "must", "Threads, a summary for long conversations, facts about a person across conversations, a restart in between, and forgetting on request.", "memory", "checkpointer", "store", "summary", "threads", "privacy"),
   les("16.5", "Project: Refunds with a Human Decision", "advanced", 60, "must", "The model proposes, code checks, a person decides, code pays once: interrupts over several processes, a crash at the worst moment, and every path tested.", "human-in-the-loop", "interrupt", "idempotency", "approval", "Command"),
   les("16.6", "Project: A Research Agent That Shows Its Evidence", "advanced", 60, "must", "A plan as data, parallel searches, a second round for the gaps, a report whose claims have sources, and a check that removes what has none.", "research agent", "Send", "planning", "citations", "validation"),
   les("16.7", "Project: A Supervisor and Its Specialists", "advanced", 60, "must", "Three specialists with their own tools work in parallel, reports instead of conversations, failures that do not stop the page, and a comparison with a single agent.", "multi-agent", "supervisor", "delegation", "parallel", "budget"),
   les("16.8", "Project: A Support Desk for Production", "expert", 60, "must", "Everything together: middleware in the right order, fallback, login, limits, PostgreSQL, an inbox for approvals, a test for each promise, a gate for releases and a runbook.", "production", "fastapi", "postgres", "fallback", "pii", "approval", "release gate", "runbook")], "numFrom: 16")
IV = mod("I1", "iv_lc", "01_iv_lc", "Interview · Question bank", "LangChain and LangGraph Interview",
  "45 questions on four levels. Each answer starts with the short version that you would say aloud, then the detail, code with its real output or a diagram where it helps, a scenario, the likely follow-up and a common wrong answer.",
  "You can explain the mechanism behind each part, defend a design with numbers, and recognise the answers that sound good and are wrong.",
  [les("i1.1", "Beginner: The Parts and What They Do", "foundation", 45, "must", "12 questions: the ecosystem, runnables, templates, messages, typed output, tools, retrieval, state, reducers, routing, threads and ReAct.", "interview", "beginner", "runnable", "reducer", "thread"),
   les("i1.2", "Intermediate: How It Behaves", "core", 50, "must", "12 questions: tool errors, parallel writes, loops, interrupts, stream modes, continuing after an error, memory, testing, and choosing between an agent and a graph.", "interview", "intermediate", "interrupt", "streaming", "persistence"),
   les("i1.3", "Advanced: Why It Works That Way", "advanced", 55, "must", "11 questions: supersteps, pending writes, effects that happen once, async, Send and Command, subgraphs, supervisors and handoffs, time travel, attacks and evaluation.", "interview", "advanced", "superstep", "idempotency", "multi-agent"),
   les("i1.4", "Expert: Decisions with Consequences", "expert", 60, "must", "10 questions: system designs, state migration, cost, concurrency, tenants, endless loops, the end of a model, and a Monday on which nothing failed and everything is wrong.", "interview", "expert", "system design", "scaling", "incident")], 'track: "interview", numPrefix: "I"')
PR = mod("P1", "lc_practice", "01_lc_practice", "Practice · Build, debug, design", "Practice and Final Assessment",
  "Ten tasks from the coding round with tests, ten broken programs, six architecture cases for a whiteboard, and 24 questions over the whole course. Solutions are folded away, and all of their code was executed.",
  "You can build a small agent in half an hour, find the usual mistakes by their symptoms, and lead a design discussion.",
  [les("p1.1", "Build It: Ten Tasks from the Coding Round", "advanced", 60, "must", "Ten tasks of 20 to 40 minutes each, from a parallel chain to a supervisor and a streaming API: requirements, a test that must pass, an executed solution, and what interviewers look for.", "coding", "exercises", "agent loop", "approval", "map-reduce"),
   les("p1.2", "Debug It: Ten Broken Programs", "advanced", 60, "must", "A lost history, an endless loop, a request that disappears, a mail that is sent twice, a question that is never asked: code, wrong output, reason and repair.", "debugging", "infinite loop", "interrupt", "reducer"),
   les("p1.3", "Design It: Six Architecture Cases", "expert", 60, "should", "Six cases of about 20 minutes each: a bank assistant, 80,000 contracts, an assistant for engineers on duty, market reports, fourteen agents in one company, and an application from 2023.", "system design", "architecture", "case study", "migration"),
   les("p1.4", "Final Assessment: 24 Questions", "core", 40, "must", "One question for each important idea, from runnables to release gates, with the lesson to repeat for each one.", "assessment", "quiz", "review")], 'track: "practice", numPrefix: "P"')

i = s.index("/* ====") ; e = s.index("*/", i) + 2
s = s[:i] + """/* ============================================================================
   LANGCHAIN & LANGGRAPH — CURRICULUM
   ----------------------------------------------------------------------------
   M0 start | M1-M4 LangChain | M5-M7 retrieval | M8-M10 LangGraph
   M11-M13 agents and context | M14-M15 production | M16 projects
   Tracks: interview (I1), practice (P1)

   HOW THE CODE IS VERIFIED
   The programs run with the versions pinned in .build/lc/README.md
   (langchain 1.7, langchain-core 1.9, langgraph 1.3). The model is replaced by
   a scripted FakeChatModel (lesson 0.2), so no key is needed. Graphs, state,
   tools, checkpoints, HTTP and PostgreSQL are real. What depends on the
   judgement of a real model is scripted, and the lessons say so. Numbers that
   were recorded earlier with real models are marked "recorded earlier".
   ========================================================================= */""" + s[e:]
rep("    modules: [\n\n", "    modules: [\n\n" + M0 + ",\n\n")
for k in range(1, 15): rep(f'        short: "M{k}",\n', f'        short: "M{k}",\n        numFrom: {k},\n')
k = s.index('dir: "03_agents"'); e = s.index("\n        ]\n", k); s = s[:e] + ",\n" + N39 + s[e:]
e = s.rindex("\n    ]\n  });"); s = s[:e] + ",\n\n" + ",\n\n".join([M15, M16, PR, IV]) + s[e:]
s = re.sub(r"\n  M(\d+) ·[^\n]*(?:\n[^=\n]*)?\n( +=+ \*/)", r"\n  M\1\n\2", s)       # source notes of the old header comments
b = re.search(r'    blurb: ("(?:[^"\\]|\\.)*")', s)
s = s.replace(b.group(1), j("From one model call to an agent in production: chains, typed output and tools with LangChain, retrieval from a baseline to hybrid search, LangGraph with state, checkpoints and human decisions, the agent patterns, several agents, middleware, and the way to a service with login, PostgreSQL, workers and alerts — then eight projects, practice tasks and 45 interview questions."), 1)
rep('practice: "Scenarios"', 'practice: "Practice"')
rep("Composition, retrieval and graphs section by section — every graph, chain and retriever executed here against a scripted model, with the output shown.", "17 modules from the first chain to a running service. The programs were executed against a scripted model, and you see their real output.")
rep("Fifty runnable programs and 500 agentic scenarios, answers folded away.", "Ten coding tasks, ten broken programs, six architecture cases and a final assessment. Solutions stay folded until you ask.")
rep("The LangChain, LangGraph and agentic banks plus the technical Q&A files, answers hidden until you ask.", "45 questions on four levels, with a short answer, detail, code, a scenario, the follow-up and a common wrong answer.")
rep("What the prebuilt constructors give you over the hand-written loop, the middleware hooks the 1.0 API adds, and which of this runs in this environment.", "What create_agent gives you over the hand-written loop, the graph that it builds, and the four middleware classes that most agents need first.")
rep('["create_agent", "create_react_agent", "middleware", "hooks", "prebuilt"]', '["create_agent", "middleware", "hooks", "prebuilt", "create_react_agent"]')
rep("RunnableWithMessageHistory, trim_messages and the strategies", "trim_messages, the older RunnableWithMessageHistory and its replacement, and the strategies")
s = re.sub(r"\n +M(7|12|14) · [^\n]*", r"\n  M\1", s)
ids = re.findall(r'\{ id: "([0-9ip.]+)"', s)
s = re.sub(r"published: \[[^\]]*\]", "published: " + j(ids), s)
open(P, "w", encoding="utf8", newline="\n").write(s); print(len(ids), "lessons")
