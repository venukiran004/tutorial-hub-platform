"""Regenerate courses/sql/shop.js and shop.sql from the dataset block in lesson 1.1.

The in-browser runner (assets/js/sqlrun.js) loads EC.sqlDataset; lesson 1.1
prints the same SQL as `shop.sql`, and lesson 0.1 links courses/sql/shop.sql
for learners who run a local PostgreSQL. Keeping one source avoids drift.

    node and python on PATH; run from the repository root:
    python .build/sql/make_dataset.py
"""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LESSON = ROOT / "courses/sql/lessons/01_foundations/1.1.js"
OUT = ROOT / "courses/sql/shop.js"
SQL_FILE = ROOT / "courses/sql/shop.sql"

JS = r"""
const fs = require('fs'), vm = require('vm');
let L; vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), {EC: {receiveLesson: l => L = l}});
const b = L.blocks.find(b => b.t === 'code' && /^shop\.sql/.test(b.title || ''));
process.stdout.write(b.code);
"""

shop = subprocess.run(["node", "-e", JS, str(LESSON)], capture_output=True, text=True, encoding="utf8", check=True).stdout
HEADER = """/* ============================================================================
   SQL — THE SHOP DATASET, FOR THE IN-BROWSER RUNNER
   ----------------------------------------------------------------------------
   The same six tables that lesson 1.1 prints and every result in the course
   was produced from. assets/js/sqlrun.js loads this into PostgreSQL (PGlite)
   when a learner first presses Run. Generated from lesson 1.1 by
   .build/sql/make_dataset.py — edit the lesson, then regenerate.
   ========================================================================= */
"""
OUT.write_text(HEADER + '(function () {\n  "use strict";\n  var EC = window.EC = window.EC || {};\n  EC.sqlDataset = '
               + json.dumps(shop, ensure_ascii=False) + ";\n})();\n", encoding="utf8")
print(f"wrote {OUT.relative_to(ROOT)} ({len(shop)} characters of SQL)")
SQL_FILE.write_text("-- The SQL course's shop dataset: six tables, the same ones every result in the\n"
                    "-- course was produced from. Load it with:  psql -d yourdb -f shop.sql\n\n"
                    + shop.rstrip() + "\n", encoding="utf8", newline="\n")
print(f"wrote {SQL_FILE.relative_to(ROOT)}")
