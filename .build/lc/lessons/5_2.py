from mk import *
p = Patch("5.2")
p.rec("A Document from the course corpus", REC)
p.rec("What modules 5 to 7 are measured on", REC)
p.norun("The stock loaders", "The stock loaders, for the formats this corpus stands in for", '''
from langchain_community.document_loaders import DirectoryLoader, PyPDFLoader, WebBaseLoader

PyPDFLoader("policy.pdf").load()                       # one Document per page
WebBaseLoader("https://example.com/faq").load()
DirectoryLoader("docs/", glob="**/*.md").load()
''', "Each returns `Document` objects — the same two fields, whatever the source. `langchain-community` is no longer actively maintained. For a new project look for a package of its own for your source, or write the loader yourself: the next program needs ten lines.")
p.prog("The stock loaders", "A loader of your own, which keeps what you need later (executed)", '''
import hashlib, pathlib, tempfile
from datetime import datetime, timezone
from langchain_core.document_loaders import BaseLoader
from langchain_core.documents import Document

class MarkdownLoader(BaseLoader):
    """One Document per section, with everything that cannot be added later."""
    def __init__(self, folder, visibility): self.folder, self.visibility = pathlib.Path(folder), visibility
    def lazy_load(self):                                                   # load() and alazy_load() come from the base class
        for path in sorted(self.folder.rglob("*.md")):
            changed = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).date().isoformat()
            for part in path.read_text(encoding="utf8").split("\\n## ")[0:]:
                title, _, body = part.lstrip("# ").partition("\\n")
                if body.strip():
                    yield Document(f"{title}. {' '.join(body.split())}", id=hashlib.sha256(f"{path.name}{title}".encode()).hexdigest()[:8],
                                   metadata={"source": path.relative_to(self.folder).as_posix(), "section": title, "updated": changed, "visibility": self.visibility(path)})

folder = pathlib.Path(tempfile.mkdtemp()); (folder / "hr").mkdir()
(folder / "billing.md").write_text("# Billing\\n## Refunds\\nPaid within 10 days.\\n## Trials\\nEnd them before day 14.\\n", encoding="utf8")
(folder / "hr" / "salary.md").write_text("# Salary\\nBands for this year.\\n", encoding="utf8")
docs = MarkdownLoader(folder, lambda p: "internal" if p.parent.name == "hr" else "public").load()
for d in docs: print(repr(d.page_content), {k: v for k, v in d.metadata.items() if k != "updated"})
''', "The folder says who may read the file. After this step nobody can find that out from the text.")
p.sol("solution.py", '''
# check what loading produced, before anything is built on it
import re
from collections import Counter
from ragkit import DOCS
REQUIRED = ("id", "team", "public")
def report(docs, required=REQUIRED):
    size = sorted(len(d.page_content) for d in docs)
    problems = {"metadata missing": [d.id for d in docs if any(k not in d.metadata for k in required)],
                "empty or very short": [d.id for d in docs if len(d.page_content.strip()) < 20],
                "same text twice": [t[:30] for t, n in Counter(d.page_content for d in docs).items() if n > 1],
                "columns mixed or broken letters": [d.id for d in docs if re.search(r"\\w- \\w|\\ufffd|(?:\\b\\w\\b ){4}", d.page_content)],
                "header on every page": [w for w, n in Counter(d.page_content[:25] for d in docs).items() if n > 2]}
    print(f"{len(docs)} documents, characters min {size[0]}, median {size[len(size) // 2]}, max {size[-1]}")
    for k, v in problems.items(): print("  ", "OK   " if not v else "CHECK", k, v[:3] or "")
report(DOCS); print("restricted:", [d.id for d in DOCS if not d.metadata["public"]])
bad = [Document("ACME Corp confidential 2026 page one", id="1", metadata={"id": 1}), Document("ACME Corp confidential 2026 re- fund in- formation", id="2", metadata={"id": 2, "team": "x", "public": True}),
       Document("ACME Corp confidential 2026 page three", id="3", metadata={"id": 3, "team": "x", "public": True}), Document("", id="4", metadata={"id": 4, "team": "x", "public": True})]
report(bad)
''', ["Every check answers a question that nobody can answer after indexing.", "The pattern for mixed columns is crude. It tells you which ten documents to read first.", "A missing `public` field must stop the import. A default of “public” would be a leak."],
      body=["Write `report(docs)` that checks loaded documents before they are indexed: metadata, empty texts, duplicates, broken text from a PDF, and a header that is repeated on every page. Run it on the corpus and on a bad import."],
      requirements=["At least five checks", "Names of the documents, not only a count", "A bad import that triggers the checks"], hint="`Counter` finds both the duplicates and the repeated header.")
p.save()
