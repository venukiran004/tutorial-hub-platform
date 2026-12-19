# source this before any build in .build/genai (see README.md). Uses the build kit of .build/lc with COURSE=genai.
export DL_PY="${GENAI_PY:-C:/pyrun/genai314/Scripts/python.exe}" LESSONKIT_TMP=C:/pyrun/tmp LESSONKIT_FORBID="${USERNAME:-$(whoami)}" USERPROFILE='C:\pyrun\home' HOME='C:\pyrun\home' PYTHONIOENCODING=utf8 COURSE=genai KIT=llmkit.py PATCH_BASE=fdc50483
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HF_HOME='C:\pyrun\home\.cache\huggingface' TIKTOKEN_CACHE_DIR=C:/pyrun/data/tiktoken
cp .build/genai/llmkit.py "$(dirname "$DL_PY")/../Lib/site-packages/"
