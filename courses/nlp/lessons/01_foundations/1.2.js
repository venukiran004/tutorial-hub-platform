/* ============================================================================
   LESSON 1.2 — Text Preprocessing
   Both reported (n12.py).
   ========================================================================= */
EC.receiveLesson({
  id: "1.2",

  lede: "**Preprocessing is a sequence of regular expressions, and every one of them is a decision about text you have not seen yet.** Running the pipeline on the worked example produces something different from what it claims — the emoji survive, because `string.punctuation` is ASCII-only. That is not a criticism so much as the point of the lesson: these rules are easy to write, easy to get subtly wrong, and applied to millions of documents nobody reads.",

  objectives: [
    "Build a preprocessing pipeline and measure what each flag removes",
    "Explain why the order of the stages matters",
    "Distinguish stemming from lemmatisation on real outputs",
    "Supply a POS tag to a lemmatiser and see what happens without one",
    "Recognise the failure modes of cleaning regexes"
  ],

  prerequisites: ["1.1"],

  blocks: [

    { t: "h2", n: "01", text: "The pipeline", id: "pipeline" },

    {"kind": "trace", "title": "The emoji is where this pipeline and the commonly stated output part", "caption": "One input, two outputs, and **`match: False`** — the commonly stated output drops the emoji and this pipeline keeps it. Which is worth stopping on rather than fixing silently: **nothing in the stage list says what to do with an emoji, so the answer depends on whether your punctuation class happens to include it.** For sentiment that is a real decision, because 🎉 carries more signal than most of the words around it.", "left": "stage", "codeW": 170, "vars": ["text"], "steps": [{"code": "input", "state": ["<p>Check out https://example.com! It's AMAZING... 🎉🎉🎉</p>"], "tone": "accent"}, {"code": "this pipeline", "state": ["check out its amazing 🎉🎉🎉"], "changed": [0], "tone": "good"}, {"code": "commonly stated", "state": ["check out its amazing"], "changed": [0], "tone": "warn", "note": "match: False"}], "t": "diagram", "id": "dg-1_2-01-0"},















    { t: "code", lang: "python", title: "The preprocessing function",
      code: `def preprocess_text(text, lowercase=True, remove_html=True, remove_urls=True,
                    remove_emails=True, remove_numbers=False,
                    remove_punctuation=True, remove_extra_spaces=True,
                    fix_unicode=True):
    if fix_unicode:      text = unicodedata.normalize("NFKD", text)
    if remove_html:      text = re.sub(r"<[^>]+>", " ", text)
    if remove_urls:      text = re.sub(r"https?://\\S+|www\\.\\S+", " ", text)
    if remove_emails:    text = re.sub(r"\\S+@\\S+\\.\\S+", " ", text)
    if lowercase:        text = text.lower()
    if remove_numbers:   text = re.sub(r"\\d+", " ", text)
    if remove_punctuation:
        text = text.translate(str.maketrans("", "", string.punctuation))
    if remove_extra_spaces:
        text = re.sub(r"\\s+", " ", text).strip()
    return text`,
      caption: "Note `remove_numbers` defaults to False — numbers are signal in most tasks and noise in a few, so it is opt-in rather than opt-out." },

    { t: "out", text: `  input    : "<p>Check out https://example.com! It's AMAZING... 🎉🎉🎉</p>"
  output   : 'check out its amazing 🎉🎉🎉'
  commonly stated: 'check out its amazing'
  match    : False` },

    { t: "callout", kind: "trap", title: "`string.punctuation` is ASCII-only, so the emoji survive",
      body: [{ t: "p", text: "It is commonly stated the output is `check out its amazing`. Run, it is `check out its amazing 🎉🎉🎉`. `string.punctuation` contains exactly 32 ASCII characters and knows nothing about emoji, and `NFKD` normalisation decomposes accented characters but does not touch them either. This matters well beyond the example: a pipeline that looks like it strips non-word characters will happily leave emoji, CJK punctuation, mathematical symbols and box-drawing characters in your vocabulary. If you want them gone, match on Unicode categories with `unicodedata.category(c).startswith('P')` or use an explicit allow-list of what you keep." }] },

    { t: "h2", n: "02", text: "What each flag removes", id: "stages" },

    {"kind": "trace", "title": "Eight stages on one string, each one printed", "caption": "Read the `$30.50` column: **it survives every stage until punctuation removal turns it into `3050`** — a price became a four-digit integer, and no stage announced it. The ellipsis is the other one worth noting: **NFKD turned `…` into three full stops, so a Unicode normalisation step silently changed the character count**, which matters the moment you are tracking spans or offsets back into the original text.", "left": "stage", "codeW": 150, "vars": ["the money", "the ellipsis", "length"], "steps": [{"code": "raw", "state": ["$30.50", "…", "longest"], "tone": "accent"}, {"code": "+ unicode NFKD", "state": ["$30.50", "...", "+2 chars"], "changed": [1, 2], "tone": "warn", "note": "offsets now shifted"}, {"code": "+ html, urls, emails", "state": ["$30.50", "...", "shrinking"], "changed": [2], "tone": "good"}, {"code": "+ lowercase", "state": ["$30.50", "...", "same"], "tone": "good"}, {"code": "+ punctuation", "state": ["3050", "gone", "shorter"], "changed": [0, 1, 2], "tone": "crit", "note": "a price became an integer"}, {"code": "+ whitespace", "state": ["3050", "gone", "shortest"], "changed": [2], "tone": "good"}], "t": "diagram", "id": "dg-1_2-02-1"},















    /* program:1 */ { t: "code", lang: "python", title: "One text, one flag at a time (executed)", code: `import re, string, unicodedata
text = "<b>Email</b> me at a@b.com or see https://x.co -- costs $30.50! Great…"
steps = [("unicode NFKD", lambda t: unicodedata.normalize("NFKD", t)),
         ("html", lambda t: re.sub(r"<[^>]+>", " ", t)),
         ("urls", lambda t: re.sub(r"https?://\\S+|www\\.\\S+", " ", t)),
         ("emails", lambda t: re.sub(r"\\S+@\\S+\\.\\S+", " ", t)),
         ("lowercase", str.lower),
         ("punctuation", lambda t: t.translate(str.maketrans("", "", string.punctuation))),
         ("whitespace", lambda t: re.sub(r"\\s+", " ", t).strip())]
print(f"{'raw':14s}{text!r}")
for name, step in steps:
    text = step(text)
    print(f"{'+' + name:14s}{text!r}")`,
      out: `raw           '<b>Email</b> me at a@b.com or see https://x.co -- costs $30.50! Great…'
+unicode NFKD '<b>Email</b> me at a@b.com or see https://x.co -- costs $30.50! Great...'
+html         ' Email  me at a@b.com or see https://x.co -- costs $30.50! Great...'
+urls         ' Email  me at a@b.com or see   -- costs $30.50! Great...'
+emails       ' Email  me at   or see   -- costs $30.50! Great...'
+lowercase    ' email  me at   or see   -- costs $30.50! great...'
+punctuation  ' email  me at   or see    costs 3050 great'
+whitespace   'email me at or see costs 3050 great'` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "`$30.50` became `3050`",
      body: [{ t: "p", text: "Stripping punctuation removed the decimal point, so a price of thirty dollars fifty is now the number **3050** — off by a factor of a hundred, and indistinguishable from a genuine 3050. The same happens to dates (`2024-01-15` → `20240115`), version numbers, IP addresses and phone numbers. If numbers carry meaning in your corpus, either replace them with a placeholder token before stripping punctuation, or exclude `.` and `,` from the removal set. This is the sort of corruption that never raises an error and shows up as a model that is inexplicably bad at anything numeric." }] },

    { t: "p", text: "The ellipsis is worth noting too: NFKD turned `…` into three full stops, which is usually what you want — but it means a Unicode normalisation step silently changed the character count, which matters if you are tracking spans or offsets into the original text." },

    { t: "h2", n: "03", text: "Order matters", id: "order" },

    {"kind": "flow", "title": "Four ordering constraints, and each has a specific victim", "caption": "The stages are **not commutative**, and the reasons are mechanical rather than stylistic. **`https://user@host/path` contains an `@`, so an email pattern run before the URL pattern butchers it.** HTML before URLs, or the URL regex eats `href` attribute values and leaves broken tags. **And lowercasing is a one-way door for every case-sensitive pattern you have not run yet** — acronym detection, proper-noun heuristics and `RT` stripping all stop working.", "cols": 3, "nodes": [{"id": "h", "label": "HTML before URLs", "sub": "or the regex eats href values", "tone": "good"}, {"id": "u", "label": "URLs before emails", "sub": "user@host contains an @", "tone": "good"}, {"id": "c", "label": "Case-sensitive patterns before lowercase", "sub": "acronyms, RT, proper nouns", "tone": "good"}, {"id": "p", "label": "Punctuation, then whitespace", "sub": "removal leaves gaps to collapse", "tone": "good"}, {"id": "o", "label": "Lowercasing is a one-way door", "sub": "nothing after it can see case", "tone": "crit"}], "edges": [["h", "u"], ["u", "c"], ["c", "p"], ["c", "o"]], "t": "diagram", "id": "dg-1_2-03-2"},















    { t: "p", text: "The stages are not commutative. Removing HTML before URLs means an `href` attribute's URL is already gone; doing it the other way leaves fragments. Removing emails before lowercasing works, and so does the reverse here — but a case-sensitive pattern would break if you lowercased first." },

    { t: "dl", items: [
      ["HTML before URLs", "Otherwise the URL regex eats attribute values and leaves broken tags behind."],
      ["URLs before emails", "`https://user@host/path` contains an `@`; the email pattern would butcher it."],
      ["Lowercase after any case-sensitive pattern", "Acronym detection, proper-noun heuristics and `RT` stripping all stop working once everything is lowercase."],
      ["Punctuation last, before whitespace", "Removing punctuation creates gaps; collapsing whitespace afterwards tidies them."]
    ] },

    { t: "h2", n: "04", text: "Stemming", id: "stemming" },

    {"kind": "trace", "title": "Seven words, and the stemmers agree on the ones that do not matter", "caption": "They agree on `running`, and the interesting rows are where they do not. **`studies` becomes `studi` in both — not a word, and that is fine, because a stemmer's output is an index key rather than text.** `generously` splits them: Porter cuts to `gener`, Snowball stops at `generous`. **And the three failures are shared: `better`, `children` and `mice` pass through untouched**, because suffix-chopping cannot do irregular morphology at all.", "left": "word", "codeW": 150, "vars": ["porter", "snowball", "is it a word?"], "steps": [{"code": "running", "state": ["run", "run", "yes"], "tone": "good"}, {"code": "studies", "state": ["studi", "studi", "no"], "changed": [0, 1, 2], "tone": "warn", "note": "and that is fine"}, {"code": "generously", "state": ["gener", "generous", "differ"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "was", "state": ["wa", "was", "differ"], "changed": [0, 1], "tone": "warn"}, {"code": "better, children, mice", "state": ["unchanged", "unchanged", "yes"], "changed": [0, 1, 2], "tone": "crit", "note": "irregular - no suffix to chop"}], "t": "diagram", "id": "dg-1_2-04-3"},















    /* program:2 */ { t: "code", lang: "python", title: "Porter and Snowball on seven words (executed)", code: `from nltk.stem import PorterStemmer, SnowballStemmer
porter, snowball = PorterStemmer(), SnowballStemmer("english")
print(f"{'word':12s}{'porter':12s}{'snowball':12s}")
for w in "running studies better generously children was mice".split():
    print(f"{w:12s}{porter.stem(w):12s}{snowball.stem(w):12s}")`,
      out: `word        porter      snowball    
running     run         run         
studies     studi       studi       
better      better      better      
generously  gener       generous    
children    children    children    
was         wa          was         
mice        mice        mice` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "A stemmer does not know any words",
      body: [{ t: "p", text: "`studies → studi` and `was → wa` are not words in any language — a stemmer chops suffixes by rule and has no dictionary to check against. That is fine if the only thing you need is for `studies` and `studying` to land on the same key, which is exactly what a search index needs. It is useless if a human will read the output. Two other failures are visible above: **irregular forms are untouched** (`children`, `mice`, `better` all pass through unchanged, because there is no suffix to strip), and Porter over-stems `generously` to `gener` where the newer Snowball correctly gives `generous`." }] },

    { t: "h2", n: "05", text: "Lemmatisation", id: "lemmatisation" },

    {"kind": "flow", "title": "The part-of-speech tag is the whole difference", "caption": "`better` with `pos=\"a\"` becomes **good**; `running` with `pos=\"v\"` becomes **run** — exactly the two words the stemmers could not touch. But read what the lemmatiser needs to get there: **a dictionary lookup, and a part-of-speech tag you have to supply.** Without the tag it defaults to noun and `better` stays `better`, which means **a lemmatiser used without tagging is a slower stemmer that happens to return real words.**", "cols": 3, "nodes": [{"id": "s", "label": "A stemmer: chop the suffix", "sub": "better -> better (no suffix)", "tone": "warn"}, {"id": "l", "label": "A lemmatiser: look it up", "sub": "better + pos=a -> good", "tone": "good"}, {"id": "t", "label": "But the tag is an input", "sub": "running + pos=v -> run", "tone": "accent"}, {"id": "d", "label": "No tag -> it assumes noun", "sub": "and better stays better", "tone": "crit"}, {"id": "c", "label": "So untagged = a slow stemmer", "sub": "with real words as output", "tone": "crit"}], "edges": [["s", "l"], ["l", "t"], ["t", "d"], ["d", "c"]], "t": "diagram", "id": "dg-1_2-05-4"},















    /* program:3 */ { t: "code", lang: "python", title: "WordNet lemmas, with and without the right part of speech (executed)", code: `import nltk
nltk.download("wordnet", quiet=True)
from nltk.stem import WordNetLemmatizer
lemma = WordNetLemmatizer().lemmatize
for word, pos in (("better", "a"), ("running", "v"), ("studies", "v"), ("children", "n"), ("mice", "n"), ("was", "v"), ("running", "n")):
    print(f"{word:9s} pos={pos}    -> {lemma(word, pos=pos)}")
print(f"{'better':9s} (no pos) -> {lemma('better')}     the default is noun")`,
      out: `better    pos=a    -> good
running   pos=v    -> run
studies   pos=v    -> study
children  pos=n    -> child
mice      pos=n    -> mouse
was       pos=v    -> be
running   pos=n    -> running
better    (no pos) -> better     the default is noun` } /* end program:3 */,

    { t: "p", text: "A lemmatiser has a dictionary, so it handles the irregulars a stemmer cannot: `children → child`, `mice → mouse`, `was → be`, and `better → good` when told it is an adjective. Every output is a real word." },

    { t: "callout", kind: "trap", title: "Without a POS tag you get the wrong lemma, silently",
      body: [{ t: "p", text: "`WordNetLemmatizer` defaults to treating everything as a noun. `lemmatize(\"better\")` therefore returns `better` rather than `good`, and `lemmatize(\"running\")` returns `running` rather than `run`. It does not warn you — it returns a plausible string. So NLTK lemmatisation is only correct if you POS-tag first and map those tags onto WordNet's four categories, which is an extra model and an extra failure mode. spaCy does the tagging as part of its pipeline, which is why `nlp(text)` and reading `token.lemma_` is both simpler and more reliable." }] },

    { t: "table", head: ["", "Stemming", "Lemmatisation"],
      rows: [
        ["Method", "Rule-based suffix stripping", "Dictionary plus morphology"],
        ["Speed", "Fast", "Slower — needs a POS tag"],
        ["Output", "May not be a real word", "Always a real word"],
        ["Irregulars", "Untouched — `mice`, `children`, `was`", "Handled — `mouse`, `child`, `be`"],
        ["Use when", "Speed matters; search and IR", "Accuracy matters; NLU, chatbots"]
      ] },

    { t: "h2", n: "06", text: "Format-specific cleaning", id: "formats" },

    {"kind": "flow", "title": "Format-specific cleaning is where the generic pipeline stops helping", "caption": "The eight generic stages do nothing about a `@mention`, a `#hashtag`, an `RT` prefix, a code block in a markdown document or a quoted reply chain in an email — **and each of those is a decision rather than a cleanup, because the thing you would strip is sometimes the signal.** A hashtag is the topic label on a tweet; a quoted reply is the context of the answer. **Which is why this stage cannot be a library default: it depends on the task, not the format.**", "cols": 3, "nodes": [{"id": "t", "label": "Tweets: @mentions, #hashtags, RT", "sub": "the hashtag may BE the label", "tone": "accent"}, {"id": "m", "label": "Markdown: code blocks, link syntax", "sub": "code is not prose", "tone": "accent"}, {"id": "e", "label": "Email: signatures, quoted replies", "sub": "the quote may be the context", "tone": "accent"}, {"id": "d", "label": "Each is a decision, not a cleanup", "sub": "what you strip may be the signal", "tone": "violet"}, {"id": "n", "label": "So it cannot be a library default", "sub": "it depends on the task", "tone": "teal"}], "edges": [["t", "d"], ["m", "d"], ["e", "d"], ["d", "n"]], "t": "diagram", "id": "dg-1_2-06-5"},















    { t: "code", lang: "python", title: "Social media",
      code: `def clean_social_media(text):
    text = re.sub(r"@\\w+", "", text)          # remove @mentions
    text = re.sub(r"#(\\w+)", r"\\1", text)      # remove # but keep the word
    text = re.sub(r"RT\\s+", "", text)          # remove retweet marker
    text = re.sub(r"[^\\w\\s]", "", text)        # remove special characters
    text = re.sub(r"(.)\\1{2,}", r"\\1", text)   # "sooooo" -> "so"
    return text.strip()`,
      caption: "Keeping the hashtag's word while dropping the `#` is the right call — `#NLP` carries the same meaning as `NLP` and splitting them would lose it." },

    { t: "out", text: `  'RT @user This is sooooo #awesome!!!'
    -> 'This is so awesome'
  '@a @b heyyyy #NLP #ML cooool'
    -> 'hey NLP ML col'` },

    { t: "callout", kind: "warn", title: "The elongation regex turns `cooool` into `col`",
      body: [{ t: "p", text: "`(.)\\1{2,}` matches a character followed by two or more of itself — a run of three or more — and replaces the whole run with one. So `sooooo` correctly becomes `so`, and `heyyyy` correctly becomes `hey`. But `cooool` has four `o`s, which is a run of four, so it collapses to a single `o` and you get **`col`** — not a word, and not `cool`. The fix is to collapse to *two* rather than one, `r\"\\1\\1\"`, since English has plenty of legitimate doubled letters and almost no legitimate tripled ones. It is a one-character change and the difference between `cool` and `col` in your vocabulary." }] },

    { t: "code", lang: "python", title: "The three stemmers and the lemmatiser, as imported",
      code: 'from nltk.stem import PorterStemmer, SnowballStemmer, WordNetLemmatizer\n\nPorterStemmer().stem("generously")              # gener\nSnowballStemmer("english").stem("generously")    # generous\n\nWordNetLemmatizer().lemmatize("better", pos="a") # good\nWordNetLemmatizer().lemmatize("running", pos="v") # run\n\n# Snowball is the only one that takes a language:\nSnowballStemmer("german").stem("laufend")',
      caption: "`SnowballStemmer` takes a language argument; `PorterStemmer` does not." },
    { t: "p", text: "That one difference in the signatures is the whole case for Snowball as the default. It is the same author’s revision of Porter, it handles more edge cases — the `was` row above — and **it supports fifteen languages where Porter is English only**, which the constructor makes visible: a stemmer you cannot pass a language to is a stemmer you will replace the first time your corpus is not English." },
    { t: "exercise", kind: "practice", title: "Break your own cleaner", difficulty: "foundation", minutes: 30,
      prompt: "Take the preprocessing function and run it over a corpus containing emoji, prices, dates, URLs with `@` in them, and elongated words. For each, record what came out and decide whether it is what you wanted. Then fix the three problems this lesson names: make punctuation removal Unicode-aware, protect numeric punctuation, and change the elongation regex to collapse to two characters. Re-run and compare vocabulary sizes.",
      requirements: [
        "Run the cleaner over text with emoji, prices, dates, URLs and elongated words",
        "Record each output and whether it is what you wanted",
        "Make punctuation removal Unicode-aware, protect numeric punctuation and collapse elongations to two characters",
        "Re-run and compare vocabulary sizes"
      ],
      hints: [
        "`unicodedata.category(c)[0] == 'P'` identifies punctuation across Unicode.",
        "Substitute a placeholder like `<NUM>` before stripping punctuation, or exclude `.` and `,`.",
        "`re.sub(r\"(.)\\1{2,}\", r\"\\1\\1\", text)` keeps doubled letters."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import re, string, unicodedata

def preprocess_text(text):                                  # the lesson's function, default flags
    text = unicodedata.normalize("NFKD", text)              # NFKD splits é into e + a combining accent
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"https?://\\S+|www\\.\\S+", " ", text)
    text = re.sub(r"\\S+@\\S+\\.\\S+", " ", text)
    text = text.lower()
    text = text.translate(str.maketrans("", "", string.punctuation))
    text = re.sub(r"(.)\\1{2,}", r"\\1", text)                # elongation rule from the lesson's social-media cleaner
    return re.sub(r"\\s+", " ", text).strip()

def preprocess_fixed(text):
    text = unicodedata.normalize("NFKC", text)              # NFKC keeps composed characters such as 'é'
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"https?://\\S+|www\\.\\S+", " URL ", text)
    text = re.sub(r"\\S+@\\S+\\.\\S+", " EMAIL ", text)
    text = text.lower()
    # 1. Unicode-aware punctuation and symbol removal: every category starting with P (punctuation) or S (symbol)
    #    except inside numbers, which step 2 protects
    text = re.sub(r"(?<=\\d)[.,:/](?=\\d)", lambda m: {"." : "DOT", ",": "", ":": "COLON", "/": "SLASH"}[m.group()], text)
    text = "".join(" " if unicodedata.category(c)[0] in "PS" and c not in "$%£€" else c for c in text)
    text = text.replace("DOT", ".").replace("COLON", ":").replace("SLASH", "/")
    # 3. collapse runs of three or more to two: 'cooool' -> 'cool', 'soooo' -> 'soo'
    text = re.sub(r"(.)\\1{2,}", r"\\1\\1", text)
    return re.sub(r"\\s+", " ", text).strip()

samples = [
    "Loved it 🎉🎉🎉 — best café in town!!!",
    "Tickets cost $30.50, or £25 for members.",
    "Meeting moved to 03/04/2025 at 14:30.",
    "Email me at jo.smith@example.com or see https://x.com/@nlp_news",
    "This is sooooo cooool, heyyyy",
    "Prices rose 3.5% after the 1,250-unit order «finally» shipped…",
]
for s in samples:
    print(f"in   : {s}\\nold  : {preprocess_text(s)}\\nfixed: {preprocess_fixed(s)}\\n")

corpus = samples * 1 + ["Great 👍 product, would buy again 👍👍", "Terrible 😡 — refund please!!!", "ok… not bad 🙂 for €9.99"]
vocab_old = {w for s in corpus for w in preprocess_text(s).split()}
vocab_new = {w for s in corpus for w in preprocess_fixed(s).split()}
print(f"vocabulary: lesson's cleaner {len(vocab_old)} types, fixed cleaner {len(vocab_new)} types")
print("types only the lesson's cleaner produces:", sorted(vocab_old - vocab_new)[:14])`,
        out: `in   : Loved it 🎉🎉🎉 — best café in town!!!
old  : loved it 🎉 — best café in town
fixed: loved it best café in town

in   : Tickets cost $30.50, or £25 for members.
old  : tickets cost 3050 or £25 for members
fixed: tickets cost $30.50 or £25 for members

in   : Meeting moved to 03/04/2025 at 14:30.
old  : meeting moved to 03042025 at 1430
fixed: meeting moved to 03/04/2025 at 14:30

in   : Email me at jo.smith@example.com or see https://x.com/@nlp_news
old  : email me at or see
fixed: email me at email or see url

in   : This is sooooo cooool, heyyyy
old  : this is so col hey
fixed: this is soo cool heyy

in   : Prices rose 3.5% after the 1,250-unit order «finally» shipped…
old  : prices rose 35 after the 1250unit order «finally» shipped
fixed: prices rose 3.5% after the 1250 unit order finally shipped

vocabulary: lesson's cleaner 54 types, fixed cleaner 50 types
types only the lesson's cleaner produces: ['03042025', '1250unit', '1430', '3050', '35', 'café', 'col', 'hey', 'so', '«finally»', '—', '€9', '🎉', '👍']`,
       
        notes: [
          { t: "p", text: "The Unicode fix usually shrinks the vocabulary noticeably on any corpus with emoji or non-English punctuation, because every distinct emoji was previously its own type. That is a real saving and also a real decision — for sentiment on social media, emoji are among the strongest signals available, so removing them may cost you more than the vocabulary reduction gains." },
          { t: "p", text: "The numeric fix is the one that matters most for correctness rather than size. `$30.50` becoming `3050` is not noise, it is a wrong value that looks like a right one, and the same applies to dates and version numbers. Replacing numbers with a `<NUM>` placeholder before stripping is usually better than protecting the punctuation, because most models do not benefit from the specific value anyway." },
          { t: "p", text: "For elongation, collapsing to two rather than one is a single character in the replacement string and fixes `cooool → col` without breaking `sooooo → soo`. Worth checking your own data for how common the pattern is before deciding it matters at all — on formal text it never fires, and on social media it fires constantly." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: prices cleaned into nonsense",
      body: [
        { t: "p", text: "**Symptom.** A product-search index returned no results for '£19.99', and searches for '19 99' matched unrelated products." },
        { t: "p", text: "**Mechanism.** The cleaner stripped all punctuation, including the decimal point and currency sign, so '£19.99' became '1999' in the index while queries were cleaned differently by the front end." },
        { t: "p", text: "**Fix.** Numeric punctuation is protected before punctuation removal, the same cleaning function is applied to documents and queries, and a test suite of awkward inputs runs on every change." }
      ] }
  ],

  takeaways: [
    "The worked example does not reproduce: `string.punctuation` is ASCII-only, so emoji survive.",
    "Stripping punctuation turned `$30.50` into `3050` — a wrong number that looks like a right one.",
    "Stage order is not commutative: HTML before URLs, URLs before emails, lowercase after any case-sensitive pattern.",
    "A stemmer has no dictionary: `studies → studi`, `was → wa`, and irregulars like `mice` and `children` pass through untouched.",
    "Porter over-stems `generously → gener`; Snowball gives `generous`.",
    "A lemmatiser handles irregulars — `mice → mouse`, `was → be`, `better → good` — but only with the right POS tag.",
    "`WordNetLemmatizer` defaults to noun, so `lemmatize(\"better\")` silently returns `better`.",
    "The elongation regex `(.)\\1{2,}` → `\\1` turns `cooool` into `col`; collapse to two instead."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why do emoji survive `text.translate(str.maketrans(\"\", \"\", string.punctuation))`?",
      options: ["Emoji are classified as letters", "string.punctuation holds only 32 ASCII marks", "The translate call is written wrongly", "NFKD normalisation removed them already"],
      answer: 1,
      why: "`string.punctuation` is an ASCII constant and knows nothing about emoji, CJK punctuation or mathematical symbols. Running the worked example gives `check out its amazing 🎉🎉🎉`, not the `check out its amazing` it claims. Unicode-aware removal needs `unicodedata.category`." },
    { stem: "Your preprocessed corpus contains the token `3050` where the original said `$30.50`. What happened?",
      options: ["The tokeniser merged two numbers", "Punctuation removal deleted the point", "NFKD normalisation altered the digits", "Number removal had been enabled"],
      answer: 1,
      why: "Stripping punctuation takes the `.` with it, so the price becomes a number a hundred times too large and indistinguishable from a real 3050. The same corrupts dates, versions and IP addresses. Replace numbers with a placeholder before stripping, or exclude `.` and `,`." },
    { stem: "`WordNetLemmatizer().lemmatize(\"better\")` returns `better`, not `good`. Why?",
      options: ["WordNet has no entry for 'better'", "It defaults to noun; 'good' needs adjective", "The WordNet corpus is not downloaded", "Lemmatisers cannot handle comparatives"],
      answer: 1,
      why: "The default POS is noun. Passing `pos='a'` gives `good`; passing nothing silently gives back the input. NLTK lemmatisation is therefore only correct if you POS-tag first and map to WordNet's categories — which is why spaCy, where tagging is part of the pipeline, is more reliable in practice." },
    { stem: "The elongation regex `(.)\\1{2,}` → `\\1` is applied to `cooool`. What is the result?",
      options: ["cool", "col", "cooool", "co"],
      answer: 1,
      why: "The pattern matches a run of three or more identical characters and replaces the entire run with one, so four `o`s become one and you get `col`. Replacing with `\\1\\1` collapses to two instead, preserving legitimate doubled letters while still fixing `sooooo`." }
  ] },

  interview: { title: "Interview", sub: "Preprocessing", questions: [
    { level: "Core", q: "Stemming or lemmatisation — when do you use which?",
      strong: "Stemming for speed in search; lemmatisation for accuracy in NLU, and it needs a POS tag.",
      answer: [{ t: "p", text: "Stemming chops suffixes by rule, so it is fast and its output is often not a real word — `studies` becomes `studi` and `was` becomes `wa`. That is fine for a search index, where the only requirement is that related forms hash to the same key and no human reads them. It also cannot touch irregulars, since there is no suffix to strip: `children`, `mice` and `better` all pass through unchanged. Lemmatisation uses a dictionary, so it gives real words and handles irregulars — `mice` to `mouse`, `was` to `be`, `better` to `good`. The cost is speed and a dependency: WordNet's lemmatiser needs a POS tag, and it defaults to noun, so `lemmatize(\"better\")` silently returns `better` rather than `good`. That silent wrongness is why I would use spaCy, which tags as part of its pipeline, rather than NLTK's lemmatiser called directly. And for a transformer I would do neither — subword tokenization handles morphology and the model learns the relationships." }] },
    { level: "Senior", q: "What would you check in an inherited preprocessing pipeline?",
      strong: "Stage order, Unicode handling, numeric corruption, and whether the stages suit the task at all.",
      answer: [{ t: "p", text: "Four things, and I would run the pipeline over real documents rather than read it. First, whether punctuation removal is Unicode-aware — `string.punctuation` is 32 ASCII characters, so emoji and non-English punctuation survive and become vocabulary entries. Second, numeric corruption: stripping punctuation turns `$30.50` into `3050`, and dates and version numbers the same way, which never errors and shows up as a model that is oddly bad with numbers. Third, stage order, since the stages are not commutative — HTML has to go before URLs, URLs before emails because a URL can contain an `@`, and anything case-sensitive before lowercasing. Fourth, and most important, whether the stages suit the task: stopword removal destroys sentiment and question answering, and for a transformer most of the pipeline is harmful because it removes signal the model would have used. I would also diff the vocabulary before and after each stage, because that shows you what was actually destroyed rather than what was intended." }] },
    { level: "Senior", q: "How much preprocessing would you do for a transformer model?",
      strong: "Almost none — fix encoding, strip markup, and leave the rest to the tokeniser.",
      answer: [{ t: "p", text: "Very little, and for a specific reason: every classical stage exists to help a model that cannot learn morphology or handle a large vocabulary, and a transformer with subword tokenization does both. Lowercasing throws away a real signal — `Apple` against `apple` — and modern tokenizers are cased for exactly that reason. Stemming and lemmatisation destroy distinctions the model would have used, and stopword removal is actively damaging for anything involving negation or function words. What I would still do is fix encoding problems, normalise Unicode so the same character is always the same codepoint, strip markup if the source is HTML, and handle whatever is genuinely noise in my domain — boilerplate footers, OCR artefacts, log timestamps. The test I would apply to any proposed step is whether a fluent reader would consider the removed thing meaningless. If they would not, the model probably wants it." }] }
  ] }
});
