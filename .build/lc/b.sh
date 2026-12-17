# bash .build/lc/b.sh 9_1 9_2   build lessons, print their real output (shortened)
cd "$(dirname "$0")/../.."; . .build/lc/env.sh
for i in "$@"; do echo "=== $i"; PYTHONPATH=.build/lc SHOW=1 python -X utf8 .build/lc/lessons/$i.py 2>&1 | grep -v -e '^{"graph' -e '^----- import json' | cut -c1-${W:-230} | tail -${T:-60}; done
