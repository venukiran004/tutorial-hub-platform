# bash .build/genai/n.sh batch.txt [id ...]   build lessons from the compact format and print their real output
f="$1"; cd "$(dirname "$0")/../.."; . .build/genai/env.sh; shift
PYTHONPATH=.build/lc SHOW=1 python -X utf8 .build/lc/new.py "$f" "$@" 2>&1 | grep -v -e '^{"graph' -e '^----- import json' | cut -c1-${W:-230} | tail -${T:-400}
