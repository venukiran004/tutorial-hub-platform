# bash .build/genai/b.sh 9_8 10_7   rebuild patched older lessons (lessons/*.py), print their real output
cd "$(dirname "$0")/../.."; . .build/genai/env.sh
for i in "$@"; do echo "=== $i"; PYTHONPATH=.build/lc SHOW=1 python -X utf8 .build/genai/lessons/$i.py 2>&1 | grep -v -e '^----- import json' | cut -c1-${W:-230} | tail -${T:-60}; done
