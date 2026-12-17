/* ============================================================================
   LESSON 7.7 — Document Understanding
   The classical pipeline, why each stage loses information, and the OCR-
   free alternative.
   ========================================================================= */
EC.receiveLesson({
  id: "7.7",

  lede: "**A document is not text with pictures in it — it is a spatial object where position carries meaning.** A number in a table means something because of the row and column it sits in; a heading is a heading because of its size and placement. Text extraction discards exactly that, which is why the classical five-stage pipeline exists and why a whole family of models now skips it entirely. This lesson covers both routes and what each one costs.",

  objectives: [
    "Explain why layout carries meaning that text extraction destroys",
    "Trace the classical document AI pipeline and locate its failure points",
    "Describe how LayoutLM adds spatial position to a text model",
    "Compare OCR-based and OCR-free approaches",
    "Choose an approach from the document type and the error budget"
  ],

  prerequisites: ["7.6", "3.7"],

  blocks: [

    { t: "h2", n: "01", text: "Why documents are not text", id: "why" },

    {"kind": "flow", "title": "1,240.00 means “total” because of where it sits", "caption": "**In an invoice, `1,240.00` means *total* because it sits in the bottom-right, aligned under a column headed *Amount*, on the row labelled *Total*. Strip the layout and you have a number with no role.** The same failure in two other forms: **a two-column paper extracted naively interleaves the columns into sentences that alternate between unrelated paragraphs, and a table flattened to a sequence leaves no cell knowing its row or column.** **The information was never in the characters — it was in the arrangement, and every text-extraction step is a lossy projection of a 2-D object onto a 1-D one.**", "cols": 3, "nodes": [{"id": "n", "label": "'1,240.00'", "sub": "a number with no role", "tone": "accent"}, {"id": "p", "label": "Bottom-right, under 'Amount', row 'Total'", "sub": "THAT is what makes it the total", "tone": "violet"}, {"id": "c", "label": "Two columns -> interleaved sentences", "sub": "alternating paragraphs", "tone": "crit"}, {"id": "t", "label": "A table -> cells with no row or column", "sub": "the grid is gone", "tone": "crit"}, {"id": "l", "label": "Extraction is a lossy 2-D -> 1-D projection", "sub": "every time", "tone": "crit"}], "edges": [["n", "p"], ["p", "l"], ["c", "l"], ["t", "l"]], "t": "diagram", "id": "dg-7_7-01-0"},


    { t: "callout", kind: "crit", title: "Position is semantics",
      body: [{ t: "p", text: "In an invoice, `1,240.00` means *total* because it sits in the bottom-right, aligned under a column headed *Amount*, on the row labelled *Total*. Strip the layout and you have a number with no role. In a two-column paper, naive extraction interleaves the columns and produces sentences that alternate between unrelated paragraphs. In a table, reading order flattens a grid into a sequence where no cell knows its row or column. The information was never in the characters alone — it was in the **arrangement**, and every text-extraction step is a lossy projection of a 2-D object onto a 1-D one." }] },

    { t: "h2", n: "02", text: "The classical pipeline", id: "pipeline" },

    { t: "diagram", kind: "steps", title: "Five stages, five places to fail",
      items: [
        { title: "1. Layout analysis", text: "Detect regions — text blocks, tables, figures, headers. Get this wrong and everything downstream operates on the wrong crops." },
        { title: "2. OCR", text: "Characters from pixels. Strong on clean print, weak on handwriting, stamps, low resolution and unusual fonts." },
        { title: "3. Structure understanding", text: "Which block is a heading, which lines form a paragraph, which cells form a row. Reconstructing what layout analysis implied." },
        { title: "4. Information extraction", text: "Entities and key-value pairs — the actual task, often the only stage anyone specified." },
        { title: "5. Output", text: "Structured data, embeddings or summaries for whatever consumes it." }
      ] },

    { t: "callout", kind: "warn", title: "Errors compound, exactly as in lesson 3.7",
      body: [{ t: "p", text: "Five imperfect stages in series. At a generous 90% each the end-to-end accuracy is 0.9⁵ ≈ **59%**, the same arithmetic that made the knowledge-graph pipeline in lesson 3.7 fragile. And the failure mode is the same: a layout error produces a wrong crop, OCR reads it confidently, extraction returns a plausible value, and nothing anywhere signals that the first stage was wrong. When a document pipeline underperforms, measure **each stage separately** — the aggregate number tells you something is wrong and never which thing." }] },

    { t: "h2", n: "03", text: "The model landscape", id: "models" },

    {"kind": "trace", "title": "Six models, and two of them delete a pipeline stage", "caption": "**Donut is OCR-free — image straight to structured output, with no OCR stage at all — and Nougat goes page image to LaTeX, preserving equations.** Both remove the step that §06 identifies as the biggest error source. The others keep the stages and improve one each: **LayoutLM adds 2-D position to the transformer, TrOCR replaces the OCR model, Table Transformer treats rows and columns as objects to detect.** Which is the real choice in document AI: **fix a stage, or remove it.**", "left": "model", "codeW": 150, "vars": ["task", "approach"], "steps": [{"code": "LayoutLM", "state": ["document understanding", "text + 2-D position + patches"], "tone": "good"}, {"code": "Donut", "state": ["OCR-free understanding", "image -> structured output"], "changed": [0, 1], "tone": "violet", "note": "no OCR stage"}, {"code": "Nougat", "state": ["academic PDF parsing", "page image -> LaTeX"], "changed": [0, 1], "tone": "violet"}, {"code": "TrOCR / DocTR", "state": ["OCR", "transformer, or detect + recognise"], "changed": [0, 1], "tone": "good"}, {"code": "Table Transformer", "state": ["table structure", "object detection for cells"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-7_7-03-1"},


    { t: "table",
      head: ["Model", "Task", "Approach"],
      rows: [
        ["LayoutLM", "Document understanding", "Text + 2-D position + image patches in one transformer"],
        ["Donut", "OCR-free understanding", "Image straight to structured output, no OCR stage"],
        ["TrOCR", "OCR", "Transformer encoder-decoder over image patches"],
        ["Table Transformer", "Table detection and structure", "Object detection for rows, columns and cells"],
        ["Nougat", "Academic PDF parsing", "Page image to LaTeX, preserving equations"],
        ["DocTR", "Production OCR", "Detection plus recognition pipeline"]
      ] },

    { t: "h2", n: "04", text: "LayoutLM: position as an input", id: "layoutlm" },

    {"kind": "trace", "title": "Four extra numbers per token, and that is the whole idea", "caption": "**A text transformer embeds a token and adds a 1-D positional encoding for its index in the sequence. LayoutLM adds 2-D positional embeddings as well — the token's bounding box — so the model knows not just that a word is fifth but that it sits at a particular x and y.** Plus image patch features for the visual appearance. **Which is small and effective, and it is 4.9's positional-encoding question asked in two dimensions**: the same mechanism, with the grid that ViT's flattened 1-D table threw away.", "left": "model", "codeW": 150, "vars": ["what is added to the token embedding"], "steps": [{"code": "a standard text model", "state": ["1-D position (index in sequence)"], "tone": "good"}, {"code": "LayoutLM", "state": ["+ 2-D position (x0, y0, x1, y1)"], "changed": [0], "tone": "violet"}, {"code": "and", "state": ["+ image patch features"], "changed": [0], "tone": "good"}, {"code": "so the model knows", "state": ["not just fifth - but where"], "changed": [0], "tone": "accent"}], "t": "diagram", "id": "dg-7_7-04-2"},


    { t: "p", text: "The idea is small and effective. A text transformer embeds a token and adds a **1-D** positional encoding for its index in the sequence. LayoutLM adds **2-D** positional embeddings as well — the token's bounding box on the page — so the model knows not just that a word is fifth but that it sits at a particular x and y." },

    /* program:1 */ { t: "table", head: ["Model", "What each token carries"],
      rows: [
        ["An ordinary text model", "its word embedding and its index in the sequence"],
        ["LayoutLM", "the same, plus the position of its box on the page (x0, y0, x1, y1)"],
        ["LayoutLMv3", "the same, plus patches of the page image as extra tokens"]
      ] } /* end program:1 */,

    { t: "callout", kind: "insight", title: "The same trick as lesson 4.2, one dimension higher",
      body: [{ t: "p", text: "Lesson 4.2 established that attention is permutation-equivariant and position must be **added** to the input. LayoutLM applies exactly that reasoning to two dimensions: attention cannot tell that a token sits above another unless you tell it, so you embed the bounding-box coordinates and add them in. Note the contrast with lesson 5.7's observation that ViT flattens a 14×14 grid and applies **1-D** positional embeddings, leaving the model to infer two-dimensional structure. LayoutLM does the thing ViT did not, and for documents — where a cell's column position is the whole meaning — that is not optional." }] },

    { t: "h2", n: "05", text: "OCR-free models", id: "ocrfree" },

    { t: "diagram", kind: "compare", title: "Two routes through a document",
      columns: [
        { title: "OCR-based", tone: "warn", items: [
          "Layout, OCR, structure, extraction",
          "Each stage separately debuggable",
          "Errors compound across five stages",
          "Mature, well-tooled, predictable",
          "OCR errors are permanent downstream",
          "LayoutLM, DocTR, Table Transformer"
        ] },
        { title: "OCR-free", tone: "good", items: [
          "Page image straight to structured output",
          "One model, trained end to end",
          "No compounding pipeline",
          "Harder to debug — it is one black box",
          "Needs training data in your format",
          "Donut, Nougat, ColPali"
        ] }
      ] },

    { t: "callout", kind: "tradeoff", title: "End to end removes compounding and removes visibility",
      body: [{ t: "p", text: "Donut takes a page image and emits structured output directly, with no OCR stage at all, so there is no five-stage product of accuracies to decay. That is a genuine advantage, and it comes with a real loss: when a five-stage pipeline gets something wrong you can find out *which stage*, and when an end-to-end model gets it wrong you have one number and an image. The second cost is data — an OCR pipeline generalises across document types because OCR is generic, whereas an end-to-end model needs training examples in **your** format and layout. My recommendation would be OCR-based for varied document types and modest volume, end-to-end when you process one high-volume format and can afford to label it." }] },

    { t: "h2", n: "06", text: "Where the errors actually come from", id: "errors" },

    {"kind": "layers", "title": "Five error sources, and the most damaging one is the least noticed", "caption": "**Layout misdetection is first for a reason: a merged table region or a missed column boundary corrupts everything downstream, and OCR will happily read the wrong crop** — producing confident text from the wrong part of the page. Reading order is the subtle one: **text that is individually correct, assembled into nonsense.** And the last row is the trap: **sending the page to a general VLM feels like it skips all of this, and 7.3 measured what that costs — fluent, confident, wrong.**", "items": [{"label": "Layout misdetection", "sub": "most damaging, least noticed - OCR reads the wrong crop", "tone": "crit", "side": "first"}, {"label": "OCR on hard input", "sub": "handwriting, stamps, low resolution, non-Latin", "tone": "warn", "side": "surface it"}, {"label": "Reading order", "sub": "correct text assembled into nonsense", "tone": "crit", "side": "subtle"}, {"label": "Table structure", "sub": "detecting a table exists is far easier than its grid", "tone": "warn", "side": "merged cells"}, {"label": "The VLM shortcut", "sub": "7.3: fluent, confident, wrong", "tone": "crit", "side": "the trap"}], "t": "diagram", "id": "dg-7_7-06-3"},


    { t: "dl", items: [
      ["Layout misdetection", "The most damaging and the least noticed. A merged table region or a missed column boundary corrupts everything downstream, and OCR will happily read the wrong crop."],
      ["OCR on hard input", "Handwriting, stamps, low-resolution scans, unusual fonts, non-Latin scripts. Confidence scores are available and rarely used — surface them."],
      ["Reading order", "Multi-column layouts, sidebars and footnotes. Text that is individually correct assembled into nonsense."],
      ["Table structure", "Merged cells, nested headers, spanning rows. Detecting that a table *exists* is far easier than recovering its grid."],
      ["The VLM shortcut", "Sending the page to a general VLM feels like it skips all of this. Lesson 7.3 measured what that costs: fluent, confident, wrong."]
    ] },

    { t: "callout", kind: "crit", title: "Documents are where fluent wrongness is most expensive",
      body: [{ t: "p", text: "Document AI usually feeds a financial, legal or clinical decision, and the characteristic VLM failure from lesson 7.3 — grammatical, confident and inaccurate — is at its most dangerous there. A misread invoice total or a hallucinated dosage does not announce itself. So this is the domain where verification is least optional: check extracted values against document-level constraints (do the line items sum to the total?), surface OCR confidence rather than discarding it, and route low-confidence extractions to a human. A structural check that a number is internally consistent catches errors no amount of model quality will." }] },

    { t: "code", lang: "python", title: "The layout-aware extractors, as imported",
      code: 'from unstructured.partition.pdf import partition_pdf\n\nelements = partition_pdf("report.pdf",\n                         strategy="hi_res",\n                         infer_table_structure=True)\n\nfor el in elements:\n    el.category          # Title, NarrativeText, Table, Image, ...\n    el.metadata.page_number\n    el.metadata.text_as_html   # for a Table, the recovered grid',
      caption: "`infer_table_structure=True` is the argument that returns a grid rather than a jumble." },
    { t: "p", text: "The `category` field is the part that matters for §01’s argument: **the output is not a string, it is a list of typed elements with page numbers — so reading order and layout survive as data rather than being flattened away.** And `strategy=\"hi_res\"` runs a layout model rather than the PDF’s own text layer, which is slower and is the only mode that can produce `text_as_html` for a table. **§06’s first error class is exactly what that layout model gets wrong**, so its confidence is worth surfacing rather than trusting." },
    { t: "callout", kind: "trap", title: "Extracting text and discarding layout",
      body: [
        { t: "p", text: "Tables and forms carry meaning in position. Plain text extraction loses which number belongs to which label." },
        { t: "p", text: "Use layout-aware models or table extraction, and validate totals or cross-field constraints." }
      ] },

    { t: "exercise", kind: "Challenge", title: "Measure your pipeline", difficulty: "core", minutes: 30,
      requirements: [
        "Take 50 documents and measure layout, OCR and extraction accuracy separately, then compare the product against the end-to-end number.",
        "Extract a two-column PDF as plain text and find where the columns interleave.",
        "Extract a table with merged cells and see what happens to the grid.",
        "Compare a general VLM against a document-specific model on the same pages and count errors.",
        "Add an arithmetic consistency check to your extraction and measure how many errors it catches."
      ],
      hint: "An arithmetic check needs no model: if the extracted line items do not sum to the extracted total, at least one field is wrong. It catches a whole class of OCR and extraction errors for free.",
      solution: {
        lang: "python", title: "measure_pipeline.py",
        code: `import random
random.seed(0)

# 1. Stage accuracies multiply; compare with an end-to-end measurement on simulated documents.
stages = {"layout": 0.95, "OCR": 0.97, "structure": 0.90, "extraction": 0.92}
prod = 1.0
for v in stages.values(): prod *= v
docs, ok = 50, 0
for _ in range(docs):
    ok += all(random.random() < v for v in stages.values())
print(f"product of stage accuracies {prod:.3f}; simulated end-to-end on {docs} documents {ok / docs:.2f} "
      "(equal only because failures here are independent; real ones correlate)")

# 2. A two-column page read line by line, as naive text extraction does.
left = ["Revenue rose 12% in Q3,", "driven by subscriptions.", "Costs were flat."]
right = ["Headcount fell to 210", "after the restructuring.", "Guidance is unchanged."]
naive = " ".join(f"{l} {r}" for l, r in zip(left, right))
print("\\ncolumn order:", " ".join(left), "|", " ".join(right))
print("line order:  ", naive)

# 3. A table with a merged header cell, flattened.
grid = [["Region", "Q1", "Q2"], ["North (merged over two rows)", "120", "135"], ["", "98", "101"], ["South", "77", "80"]]
print("\\nflattened table rows:", [" | ".join(r) for r in grid])
print("the empty first cell of row 3 belongs to 'North', which flat extraction cannot tell")

# 5. An arithmetic consistency check on extracted invoices with injected errors.
def invoice(err):
    items = [round(random.uniform(5, 200), 2) for _ in range(random.randint(2, 6))]
    total = round(sum(items), 2)
    if err == "digit": total = float(str(total).replace(str(total)[0], str((int(str(total)[0]) + 1) % 10), 1))
    if err == "drop": items = items[:-1]
    return items, total
caught = {"digit": 0, "drop": 0, "none": 0}
for kind in caught:
    for _ in range(100):
        items, total = invoice(kind if kind != "none" else None)
        caught[kind] += abs(sum(items) - total) > 0.01
print(f"\\nconsistency check flags: digit errors {caught['digit']}/100, dropped line items {caught['drop']}/100, clean invoices {caught['none']}/100")
`,
        out: `product of stage accuracies 0.763; simulated end-to-end on 50 documents 0.70 (equal only because failures here are independent; real ones correlate)

column order: Revenue rose 12% in Q3, driven by subscriptions. Costs were flat. | Headcount fell to 210 after the restructuring. Guidance is unchanged.
line order:   Revenue rose 12% in Q3, Headcount fell to 210 driven by subscriptions. after the restructuring. Costs were flat. Guidance is unchanged.

flattened table rows: ['Region | Q1 | Q2', 'North (merged over two rows) | 120 | 135', ' | 98 | 101', 'South | 77 | 80']
the empty first cell of row 3 belongs to 'North', which flat extraction cannot tell

consistency check flags: digit errors 100/100, dropped line items 100/100, clean invoices 0/100`,
        notes: [
          { t: "p", text: "Four stages at 90–97% multiply to 0.76 end to end, and a simulation with independent failures lands near it (0.70 on 50 documents). Real stage errors are correlated: a page that defeats layout analysis usually defeats OCR too. So measure end to end on labelled documents as well, and use the product only as a sanity check." },
          { t: "p", text: "Reading two columns line by line interleaves them: 'Revenue rose 12% in Q3, Headcount fell to 210 driven by subscriptions.' Each fragment is correctly transcribed and the sentence is meaningless. A merged table cell becomes an empty string in the next row, so a flat extractor cannot tell that the 98 and 101 still belong to 'North'." },
          { t: "p", text: "The sum check flagged every invoice with a corrupted total digit and every invoice with a dropped line item, and none of the clean ones. It cannot catch an error that keeps the arithmetic consistent, such as a wrong date or vendor. Comparing a general VLM with a document model needs document pages and both models, which this environment lacks." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: invoice totals read from the wrong column",
      body: [
        { t: "p", text: "**Symptom.** An invoice-processing pipeline extracted the wrong amount on a fifth of invoices." },
        { t: "p", text: "**Mechanism.** Text extraction lost the layout, so the pipeline could not tell which number was the total and which was a line item." },
        { t: "p", text: "**Fix.** A layout-aware model uses positions alongside text, and extraction is validated by checking that line items sum to the total." }
      ] }
  ],

  takeaways: [
    "Position is semantics in a document: a number means 'total' because of where it sits, and text extraction projects a 2-D object onto 1-D.",
    "The classical pipeline is layout analysis, OCR, structure, extraction, output — five stages whose accuracies multiply, roughly 59% at a generous 90% each.",
    "Layout errors are the most damaging and least noticed, because OCR confidently reads whatever crop it is given.",
    "LayoutLM adds 2-D bounding-box positional embeddings alongside the usual 1-D ones — the lesson 4.2 argument applied one dimension higher.",
    "ViT, by contrast, flattens its grid and uses 1-D positions; for documents that would not be acceptable.",
    "OCR-free models like Donut go from page image to structured output, removing the compounding pipeline but also the per-stage visibility.",
    "OCR-based generalises across document types; end-to-end needs training data in your specific format.",
    "Table structure is much harder than table detection — merged cells, nested headers and spanning rows all break naive grids.",
    "Document AI feeds consequential decisions, so structural verification — do the line items sum to the total? — catches errors model quality never will."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does plain text extraction lose so much from a document?",
      options: ["OCR is inaccurate", "Layout carries meaning", "PDFs compress text lossily", "Fonts are not preserved"],
      answer: 1,
      why: "Even with perfect character recognition, flattening destroys the structure. Two-column layouts interleave, tables become an ordered jumble where no cell knows its row, and headings lose the size and position that made them headings. The information was in the arrangement." },
    { stem: "What does LayoutLM add to a standard text transformer?",
      options: ["More transformer layers", "2-D box position embeddings", "A separate OCR module", "Cross-attention to images"],
      answer: 1,
      why: "Attention is permutation-equivariant, so it cannot know one token sits above another unless told. Lesson 4.2 established that position must be added to the input; LayoutLM applies the same reasoning in two dimensions. Notably ViT does not — it flattens its grid and uses 1-D positions, which would be unacceptable for documents." },
    { stem: "A five-stage document pipeline underperforms. What do you do first?",
      options: ["Upgrade the OCR model first", "Measure each stage separately", "Increase the image resolution", "Switch to an end-to-end model"],
      answer: 1,
      why: "At a generous 90% per stage, end-to-end is about 59%. It is the same compounding arithmetic as lesson 3.7's knowledge-graph pipeline, and the same failure shape: a layout error produces a wrong crop that OCR reads confidently and extraction reports plausibly, with nothing signalling the original mistake." },
    { stem: "What is the trade in choosing an OCR-free model like Donut?",
      options: ["Lower accuracy for higher speed", "No stage visibility; format-specific data", "It only works on scanned documents", "It cannot handle tables at all"],
      answer: 1,
      why: "End to end removes the product of five accuracies, which is a genuine advantage. It also means a failure gives you one number and an image rather than a stage to blame, and an OCR pipeline generalises across document types where an end-to-end model needs examples in your layout." }
  ] },

  interview: { title: "Interview", sub: "Document AI", questions: [
    { level: "Core", q: "Why is document understanding harder than text understanding?",
      strong: "Because layout carries meaning that any text extraction destroys.",
      answer: [{ t: "p", text: "Because a document is a spatial object, not a string. A number in an invoice means 'total' because it sits bottom-right, aligned under a column headed Amount, on a row labelled Total — strip the layout and it's just a number with no role. Two-column papers interleave when extracted naively, producing sentences that alternate between unrelated paragraphs. Tables flatten into a sequence where no cell knows its row or column. So even with perfect character recognition you've lost the information, because it was in the arrangement rather than the characters. That's why the classical pipeline has five stages — layout analysis, OCR, structure understanding, information extraction, output — each reconstructing something the previous representation didn't carry. And those accuracies multiply: at a generous 90% each you're at about 59% end to end, which is the same compounding problem as a knowledge-graph pipeline. The specific danger is that layout errors are both the most damaging and the least visible, because OCR will confidently read whatever crop it's handed and extraction will return a plausible value from it, with nothing signalling that the first stage was wrong." }] },
    { level: "Senior", q: "OCR pipeline or end-to-end model for document extraction?",
      strong: "OCR-based for varied documents, end-to-end for one high-volume format you can label.",
      answer: [{ t: "p", text: "It depends on document variety and volume. An OCR-based pipeline — layout detection, OCR, structure, extraction — generalises across document types because OCR itself is generic, and crucially each stage is separately debuggable. When it fails you can identify which stage failed and fix that. The cost is compounding: five imperfect stages in series, and errors propagate silently. An end-to-end model like Donut goes from page image straight to structured output with no OCR stage, so there's no product of accuracies decaying. But it needs training data in your specific format and layout, and when it's wrong you get one number and an image with no stage to blame. So: varied document types, modest volume, and a need to explain failures — OCR pipeline. One high-volume format you process constantly and can afford to label — end-to-end, and it will likely beat the pipeline. Whichever I chose, I'd add structural verification independent of the model, because this domain usually feeds financial or legal decisions. Checking that line items sum to the stated total catches errors that no amount of model quality will, and it's a check the model can't fake." }] },
    { level: "Senior", q: "Can you just send document pages to a general VLM?",
      strong: "You can, and the failure mode is fluent wrongness on exactly the values that matter.",
      answer: [{ t: "p", text: "You can, and it's tempting because it appears to collapse the whole pipeline into one API call. I'd be cautious, for reasons I've measured. The characteristic VLM failure is fluent, confident, plausible wrongness with no confidence signal attached — I tested a captioning model on simple generated shapes and every unconditional caption was grammatical and wrong, describing a red circle as 'a white circle with a black dot'. In documents that failure mode is at its most expensive, because the output feeds financial, legal or clinical decisions and a misread total doesn't announce itself. There are two more specific problems. General VLMs are weak at reading dense text in images, which is the core task here, and they're weak at counting and spatial relations — both traceable to a training distribution of web captions that rarely state those things. And a general VLM discards the confidence information an OCR engine would have given you for free. So my position is: it's a reasonable first prototype to find out whether the task is feasible at all, and for production I'd either use a document-specific model or keep the VLM with verification around it — ask the same extraction several ways and check for agreement, cross-check values against document-level arithmetic, and route disagreements to a human." }] }
  ] }
});
