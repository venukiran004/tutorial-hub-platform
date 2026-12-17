# LangChain and LangGraph course: how the lessons are built

Lessons are generated. Edit the files in this folder and not the `.js` lessons.

## Rules

- No real model runs during a build. Chat models are scripted (`fake.py`), retrieval uses the deterministic `ragkit.py`.
- A build executes every `run` cell and stores the real output. All cells of one lesson share one process, so do not reuse a name for something else.
- Code that was not executed must say so in its caption. Numbers in modules 5 to 7 that came from real models are marked as recorded earlier.
- After a change, compare the text of the lesson with the new output.

## Environment

Python 3.14 in a virtual environment outside the repository. Set `LC_PY` to its `python.exe`; the default is in `env.sh`.

langchain 1.7.0, langchain-core 1.9.5, langgraph 1.3.4, langgraph-checkpoint 4.4.1, -sqlite 3.2.0, -postgres 3.3.0, langgraph-prebuilt 1.1.3, -supervisor 0.0.31, -swarm 0.1.0, -sdk 0.4.17, -cli 0.5.2, langsmith 0.17.0, langchain-openai 1.8.10, -anthropic 1.9.1, -google-genai 4.6.0, -aws 1.10.4, -ollama 1.2.0, -community 0.4.2, -classic 1.1.0, -text-splitters 1.2.0, -mcp-adapters 0.3.2, mcp 1.30.0, pydantic 2.14.4, fastapi 0.168.1, httpx 0.29.0, and uvicorn, pyjwt, psycopg (binary, pool), rank-bm25, tiktoken, greenlet, lark.

`pretty.py` needs `black` for the Python that runs the build scripts (path at the top of the file).

Lessons 9.4, 9.6 and module 15 need a PostgreSQL server with an empty database `lc` (`DATABASE_URL` in `env.sh`). They were built with PostgreSQL 16.2.

## Commands (from the repository root)

| Command | What it does |
|---|---|
| `bash .build/lc/b.sh 9_1 9_2` | rebuild older lessons (`lessons/*.py`) |
| `bash .build/lc/n.sh .build/lc/new/n16.txt 16.5` | rebuild lessons in the compact format; without an id, the whole file |
| `python .build/lc/qlint.py <batch>` | check that the right quiz answer is not always the longest |
| `python .build/lc/curriculum_patch.py` | rebuild `curriculum.js` from commit 69a59cc8 |
| `bash .build/check.sh` | all checks of the site; must end with exit code 0 |

`T` and `W` before a command set how many lines and columns of output are shown.

## Files

- `mk.py`: blocks, `Patch` for older lessons, writes the `.js` file
- `new.py`: compact format; `new/*.txt` are its sources (n0, n15, n16 lessons; i1 interview; p1 practice)
- `pretty.py`: one statement per line, 88 columns; checks that the syntax tree is unchanged
- `gtrace.py`: records the state before and after each node for the step-through figures
- `fake.py`: the scripted chat model that students also save

## Compact format

- Code fences: `run title | caption`, `hidden`, `show title | caption | lang` (not executed), `state`, `grid`, `sol title`.
- Lines that start with `@` make blocks such as `@flow`. A flow with more than five nodes or with an edge between nodes that are not neighbours is drawn in layers.
- `%% level | kind | question` opens a drill. `%sol` makes everything before it the visible task.
- `F: question => answer`, `W: text`, `S: text`: likely follow-up, common wrong answer, scenario.
