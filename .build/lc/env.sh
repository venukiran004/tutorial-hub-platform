# source this before any build in .build/lc (see README.md)
export DL_PY="${LC_PY:-C:/pyrun/lc314/Scripts/python.exe}" LESSONKIT_TMP=C:/pyrun/tmp LESSONKIT_FORBID="${USERNAME:-$(whoami)}" USERPROFILE='C:\pyrun\home' PYTHONIOENCODING=utf8 COURSE=langchain LANGSMITH_TRACING=false
unset DL_DATA; cp .build/lc/fake.py .build/lc/gtrace.py .build/lc/ragkit.py "$(dirname "$DL_PY")/../Lib/site-packages/"
export DATABASE_URL=postgresql://postgres@127.0.0.1:54329/lc   # a local PostgreSQL with an empty database "lc"; used by 9.4, 9.6 and module 15
