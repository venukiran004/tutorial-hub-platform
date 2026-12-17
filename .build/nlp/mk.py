"""Build kit for the generated NLP lessons: ../dl/mk.py (cells run once, in order, in one process), unchanged.

    DL_PY      Python with torch, transformers, datasets, peft, sentence-transformers, spacy (en_core_web_sm), nltk, scikit-learn
    DL_DATA    folder the cells run in; corpora and weights stay there
    NLTK_DATA  nltk corpora: brown, semcor, wordnet, conll2000, treebank, punkt_tab, averaged_perceptron_tagger_eng
"""
import importlib.util
from pathlib import Path

_spec = importlib.util.spec_from_file_location("dl_mk", Path(__file__).resolve().parents[1] / "dl" / "mk.py")
_dl = importlib.util.module_from_spec(_spec)
import sys  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dsa"))
_spec.loader.exec_module(_dl)
globals().update({k: getattr(_dl, k) for k in "CALLOUT Cells DIAGRAM DISCLOSE DL EX GRID H2 H3 IQ MATH N OL P PLOT Q ROOT S TABLE TRACE UL VIZ curve emit lesson".split()})
