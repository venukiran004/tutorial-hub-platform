#!/bin/bash
# build lessons: .build/nlp/b.sh 0_1 0_2 ...  (SHOW=1 prints the cell outputs)
for i in "$@"; do echo "#### $i"; python -X utf8 .build/nlp/build_$i.py 2>&1 | grep -vE "unauthenticated|^$"; PYTHONIOENCODING=utf8 python .build/ml/qcheck.py .build/nlp/build_$i.py 2>/dev/null | grep BAD; done
