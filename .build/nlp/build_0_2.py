"""Lesson 0.2 — Text in Python: Unicode, Strings and Regular Expressions."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, N, P, Q, TABLE, emit, lesson

C = Cells()
VER = C.code("Check the tools once (executed)", '''
import importlib.metadata as md, sys
print("python", sys.version.split()[0])
for pkg in ("nltk", "spacy", "scikit-learn", "torch", "transformers", "tokenizers", "datasets", "sentence-transformers", "peft"):
    print(f"{pkg:22} {md.version(pkg)}")
''')
UNI = C.code("The same word, two different strings (executed)", '''
import unicodedata as ud
a, b = "caf\\u00e9", "cafe\\u0301"                  # one character é, or e followed by a combining accent
print(a, b, "equal?", a == b, " lengths", len(a), len(b))
print("after NFC:", ud.normalize("NFC", a) == ud.normalize("NFC", b))
print("UTF-8 bytes of é:", list("\\u00e9".encode("utf8")), " characters:", len("\\u00e9"))
for s in ("\\ufb01nance", "\\uff21\\uff22\\uff23", "x\\u00b2", "\\u2460"):          # ligature fi, full-width ABC, superscript 2, circled 1
    print(repr(s), "NFC ->", repr(ud.normalize("NFC", s)), " NFKC ->", repr(ud.normalize("NFKC", s)))
''')
INVIS = C.code("Characters you cannot see (executed)", '''
x = "price\\u00a0list\\u200b"                        # a no-break space and a zero-width space
print(repr(x), x == "price list", x.split(), len(x))
print([ud.name(c, "?") for c in x if ud.category(c) in ("Zs", "Cf")])
clean = " ".join("".join(c for c in ud.normalize("NFKC", x) if ud.category(c) != "Cf").split())
print(repr(clean), clean == "price list")
''')
CASE = C.code("lower, casefold, and reading files (executed)", '''
print("Stra\\u00dfe".lower(), "Stra\\u00dfe".casefold(), "STRASSE".casefold())
import pathlib, tempfile
p = pathlib.Path(tempfile.mkdtemp()) / "note.txt"
p.write_text("na\\u00efve caf\\u00e9", encoding="utf-8")
print("read as utf-8  :", p.read_text(encoding="utf-8"))
print("read as latin-1:", p.read_text(encoding="latin-1"))
''')
REX = C.code("Five patterns that cover most cleaning work (executed)", '''
import re
t = "Order #4821 shipped 2024-03-05 to amy@example.com, total $1,299.50 (was $1,450). See https://example.com/o/4821."
P = {"date": r"\\b(\\d{4})-(\\d{2})-(\\d{2})\\b", "email": r"[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+", "money": r"\\$\\d{1,3}(?:,\\d{3})*(?:\\.\\d{2})?",
     "url": r"https?://[^\\s)]+[^\\s).,]", "order": r"(?<=#)\\d+"}
for name, rx in P.items():
    print(f"{name:6}", [m.group() for m in re.finditer(rx, t)])
print(re.sub(P["email"], "<EMAIL>", re.sub(P["url"], "<URL>", t)))
''')
GREED = C.code("Greedy against lazy, and a token pattern (executed)", '''
html = "<b>one</b> and <b>two</b>"
print("greedy:", re.findall(r"<b>.*</b>", html))
print("lazy  :", re.findall(r"<b>.*?</b>", html))
TOKEN = re.compile(r"""https?://\\S+ | \\w+(?:[-']\\w+)* | \\$?\\d[\\d,.]*\\d | [^\\w\\s]""", re.X)
s = "Don't pay $1,299.50 for state-of-the-art e-readers!"
print("split():", s.split())
print("regex  :", TOKEN.findall(s))
''')
SLOW = C.code("A pattern that can hang a server (executed; your times will differ)", '''
import time
bad, good = re.compile(r"^(\\w+\\s?)*$"), re.compile(r"^\\w+(?:\\s\\w+)*\\s?$")
for n in (16, 20, 24):
    s = "a" * n + "!"
    t0 = time.perf_counter(); bad.match(s); t1 = time.perf_counter(); good.match(s); t2 = time.perf_counter()
    print(f"{n} letters: nested {1000 * (t1 - t0):9.2f} ms   rewritten {1000 * (t2 - t1):.3f} ms")
''')
SOL = C.solution("solution.py", '''
def normalise(text):
    text = ud.normalize("NFKC", text)
    text = "".join(c if ud.category(c) != "Cf" else "" for c in text)       # zero-width characters
    text = text.translate(str.maketrans({"\\u2019": "'", "\\u2018": "'", "\\u201c": '"', "\\u201d": '"', "\\u2013": "-", "\\u2014": "-"}))
    text = re.sub(P["url"], "<URL>", text)
    text = re.sub(P["email"], "<EMAIL>", text)
    return re.sub(r"\\s+", " ", text).strip()

tests = {"It\\u2019s  \\u201cfine\\u201d": 'It\\'s "fine"', "caf\\u00e9": "caf\\u00e9", "cafe\\u0301": "caf\\u00e9", "zero\\u200bwidth": "zerowidth",
         "mail bob@site.org now": "mail <EMAIL> now", "go to https://a.io/x.": "go to <URL>.", "": "", " \\n\\t ": ""}
for raw, want in tests.items():
    got = normalise(raw)
    assert got == want, (raw, got, want)
    assert normalise(got) == got, "running it twice must change nothing"
print(len(tests), "cases pass, and the function is idempotent")
print(normalise("H\\u2082O costs \\uff042 \\u2014 really?"))
''', ["Run normalisation before the regular expressions, or a full-width `＠` hides an email address from the pattern.",
      "The second assertion checks that running the function twice changes nothing. Pipelines do apply cleaning twice by accident, so this property is worth a test.",
      "NFKC turns H₂O into H2O. That is right for search and wrong for a chemistry corpus, so make it a decision and not a default."])
C.run()

blocks = [
    H2("01", "setup", "Install once, check once"),
    P("Use Python 3.11 or newer in a fresh environment. Every output in Module 0, the linguistics and neural lessons, Module 9 and the projects was produced with the versions below, on a CPU."),
    {"t": "code", "lang": "bash", "title": "Terminal", "code": "python -m venv nlp && source nlp/bin/activate          # Windows: nlp\\Scripts\\activate\npip install nltk spacy scikit-learn torch transformers datasets sentence-transformers peft datasketch\npython -m spacy download en_core_web_sm\npython -m nltk.downloader brown semcor wordnet conll2000 treebank stopwords punkt_tab averaged_perceptron_tagger_eng universal_tagset"},
    VER,
    P("Hugging Face models download on first use and are kept in a cache folder, so the first run of a program needs a connection and the next one does not."),
    H2("02", "unicode", "A string is a list of code points"),
    P("**Unicode** gives every character a number, called a **code point**. **UTF-8** is one way to write those numbers as bytes: English letters take one byte, é takes two, and many other characters take three or four. Some characters can be written in two ways."),
    UNI,
    P("The two words look the same and compare as different. In a vocabulary they become two entries, and a search for one misses the other. **NFC** joins a letter and its accent into one character. **NFKC** also replaces compatibility forms: the ligature ﬁ becomes *fi*, full-width letters become normal ones."),
    GRID("What normalisation does to three strings", "Each cell shows the string and its length in code points.", [
        {"label": "raw", "cells": [["e + ◌́", 2], ["ﬁ", 1], ["x²", 2]], "colLabels": ["string", "length"], "rowLabels": ["accent", "ligature", "superscript"], "note": "**Raw text** as it might arrive from a PDF, a web form and a paper."},
        {"label": "NFC", "cells": [["é", 1], ["ﬁ", 1], ["x²", 2]], "colLabels": ["string", "length"], "rowLabels": ["accent", "ligature", "superscript"], "note": "**NFC** joins the letter and the accent. It changes nothing that looks different. It is always safe."},
        {"label": "NFKC", "cells": [["é", 1], ["fi", 2], ["x2", 2]], "colLabels": ["string", "length"], "rowLabels": ["accent", "ligature", "superscript"], "note": "**NFKC** also rewrites lookalikes. The ligature becomes two letters, which helps search. But x² became x2, which is a different thing. Decide per corpus."}], hint="Three steps"),
    INVIS,
    P("A no-break space and a zero-width space are common in text copied from web pages. `print` hides them; `repr` shows them. When two strings look equal and are not, print their `repr` first."),
    CASE,
    CALLOUT("trap", "Garbled text means the wrong encoding", "`cafÃ©` is the sign of UTF-8 bytes read as Latin-1. Always pass `encoding=\"utf-8\"` to `open`. Do not repair it afterwards with replacements: go back to the original bytes and decode them correctly."),
    H2("03", "regex", "Regular expressions for text work"),
    P("A **regular expression** describes a shape of text. You need about ten symbols for most cleaning."),
    TABLE(["Symbol", "Meaning", "Symbol", "Meaning"], [
        ["`\\d \\w \\s`", "digit, word character, space", "`[^abc]`", "any character except these"], ["`+ * ?`", "one or more, any number, optional", "`(?:…)`", "group without capturing"],
        ["`{2,4}`", "between two and four times", "`(?=…) (?<=…)`", "look ahead or behind without consuming"], ["`\\b`", "edge of a word", "`*? +?`", "lazy: match as little as possible"]]),
    REX,
    P("Replacing addresses and links with a placeholder such as `<EMAIL>` keeps the fact that one was there and removes the private detail. It also stops every address from becoming a new vocabulary entry."),
    GREED,
    P("`*` takes as much as it can, so the greedy pattern ran from the first `<b>` to the last `</b>`. Adding `?` makes it stop at the first match. The token pattern keeps *state-of-the-art* and *$1,299.50* whole and splits off the exclamation mark that `split()` left attached."),
    SLOW,
    P("The nested pattern `(\\w+\\s?)*` can divide the same letters in a huge number of ways, and on a failing input it tries them all. Four more letters made it roughly sixteen times slower. This is called **catastrophic backtracking**. One long input can stop a server, so avoid a repeated group inside another repeated group, and set a limit on input length."),
    H2("04", "order", "A safe cleaning order"),
    DIAGRAM("flow", "From bytes to clean text", "Each step assumes the one before it has run.", cols=5,
            nodes=[N("a", "decode", "bytes to text, UTF-8", "violet"), N("b", "normalise", "NFC or NFKC", "accent"), N("c", "remove", "invisible characters", "accent"), N("d", "replace", "URLs, emails, ids", "teal"), N("e", "spaces", "collapse and trim", "good")],
            edges=[["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"]]),
    P("Stop there unless you have a reason. Lowercasing, removing punctuation and removing stopwords all delete information, and Lesson 1.2 measures what each one costs. Pretrained transformers come with their own tokeniser and expect text close to the original."),
    EX("Write a normaliser you can trust", "core", 25, [
        "Write `normalise(text)` that applies NFKC, removes zero-width characters, straightens curly quotes, replaces links and email addresses with placeholders and collapses spaces. Test it on at least eight cases, including an empty string."],
       ["Assert the expected result for every case", "Assert that running it twice gives the same result as once", "Find one input where NFKC does harm"],
       "Zero-width characters have the Unicode category `Cf`. Use `str.translate` for the quotes.", SOL),
    CALLOUT("scenario", "Two customers who were one", "A company matches customers by name and finds *José* twice, once from the web form and once from a phone app that stores accents as separate characters. The names look identical in every report. A developer prints `repr` of both, sees the extra code point, and adds NFC normalisation at the point where names enter the system. A one-off job then merges the older records."),
]
L = lesson("0.2",
    lede="**Two strings can look identical on screen and be different to Python.** Before any model sees text, someone has to decide what counts as the same character, the same word and the same space. This lesson gives you the tools for that.",
    objectives=["Set up an environment and record the versions", "Explain code points, UTF-8, NFC and NFKC", "Find invisible characters and encoding errors", "Write regular expressions for dates, links and tokens", "Avoid patterns that backtrack catastrophically"],
    prerequisites=["0.1"], blocks=blocks,
    takeaways=["Normalise to NFC at the point where text enters your system.", "NFKC also rewrites lookalikes: good for search, risky for formulas.", "Use `repr` to see invisible characters.", "Always pass the encoding when you open a file.", "Use lazy quantifiers when a match should stop early.", "Never nest one repeated group inside another on untrusted input.", "Replace links and addresses with placeholders instead of deleting them."],
    quiz=[Q("`\"café\" == \"café\"` returns False. What is the most likely reason?", ["One string has a trailing newline that print hides", "One uses é, the other e plus an accent", "Python compares strings by identity, not by value", "The font draws the two letters differently"], 1, "Both render the same. NFC normalisation turns them into the same sequence of code points."),
          Q("Which normalisation turns x² into x2?", ["NFC", "NFD", "NFKC", "UTF-8"], 2, "NFKC replaces compatibility characters, including superscripts. NFC and NFD only join or split accents. UTF-8 is an encoding and not a normalisation."),
          Q("What does `<b>.*</b>` match in `<b>one</b> and <b>two</b>`?", ["Only `<b>one</b>`", "`<b>one</b>` and `<b>two</b>` separately", "Nothing, because `.` does not match `<`", "The whole string"], 3, "`*` is greedy, so it runs to the last `</b>`. Use `.*?` to stop at the first one."),
          Q("Why is `^(\\w+\\s?)*$` dangerous on user input?", ["A failing match can take exponential time", "It silently removes the spaces between the words", "It only works on unaccented English letters", "It also matches the empty string"], 0, "The inner and outer repeats can split the same letters in very many ways, and a failing match tries them. In the lesson, 24 letters took more than a second.")],
    interview=[IQ("Beginner", "What is the difference between Unicode and UTF-8?", "Separates numbering from encoding.", "Unicode assigns a number to each character. UTF-8 is a way to store those numbers as bytes, using one to four bytes each. In Python a `str` holds code points and `bytes` holds encoded data; `encode` and `decode` move between them.", "**Likely follow-up:** *What does `cafÃ©` tell you?* UTF-8 bytes were decoded as Latin-1. **Misconception:** that `len` counts visible characters. It counts code points, so an accent or an emoji can count as several."),
               IQ("Intermediate", "Which text normalisation would you apply before training a classifier?", "Starts with lossless steps and tests the rest.", "I always decode correctly, apply NFC, remove zero-width characters and collapse spaces, because these lose nothing useful. Then I treat lowercasing, NFKC and placeholders as experiments and compare validation scores. With a pretrained transformer I stop after the lossless steps, because its tokeniser expects natural text.", "**Likely follow-up:** *Where does the code live?* In one function used by both training and serving, with tests. Two copies will drift apart."),
               IQ("Expert", "A regular expression froze a production service. What happened and how do you prevent it?", "Explains backtracking and gives layered defences.", "A backtracking engine tried an exponential number of ways to match an input that could not match, usually because of nested repeats such as `(a+)+`. I rewrite the pattern so each character can be consumed in only one way, cap the input length, and add the attacking input as a test. For patterns supplied by users I use an engine with linear time, such as RE2.", "**Likely follow-up:** *How do you find the others?* Scan the code for nested quantifiers, and time each pattern on long inputs that nearly match.")])
emit(L, "courses/nlp/lessons/00_start/0.2.js", "Text in Python: Unicode, Strings and Regular Expressions")
