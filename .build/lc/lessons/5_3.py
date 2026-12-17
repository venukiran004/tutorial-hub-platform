from mk import *
p = Patch("5.3")
p.rec("The same corpus, split five ways", REC); p.rec("Varying overlap", REC)
p.code("One document split at 80", "One document split at 80 characters (executed)", '''
from langchain_text_splitters import MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter
text = "Cancelling an order. Open the order from the Orders list and choose Cancel Order. This is only possible before the order has shipped. Once an order has shipped you must start a return instead, which is a separate process."
for c in RecursiveCharacterTextSplitter(chunk_size=80, chunk_overlap=0).split_text(text): print(repr(c))
''', "The second chunk never says what it is about.")
p.code("Three splitters that are not", "Split on structure, and put the title into every chunk (executed)", '''
md = """# Billing
## Cancelling an order
Open the order and choose Cancel. This is only possible before it has shipped.
## Cancelling a trial
Choose End trial before day 14. Nothing is charged."""
parts = MarkdownHeaderTextSplitter(headers_to_split_on=[("#", "h1"), ("##", "h2")]).split_text(md)
small = RecursiveCharacterTextSplitter(chunk_size=60, chunk_overlap=0).split_documents(parts)      # metadata is copied to each piece
for d in small: print(repr(f"{d.metadata['h1']} > {d.metadata['h2']}: {d.page_content}"))
# by tokens:  RecursiveCharacterTextSplitter.from_tiktoken_encoder(chunk_size=256, chunk_overlap=32)
# by meaning: SemanticChunker (langchain_experimental), which costs one embedding per sentence
''', "Now every piece can be understood alone. This is the answer to this section.")
p.sol("solution.py", '''
# does splitting help? measure it on documents that are long enough to need it
from langchain_core.documents import Document
from langchain_core.vectorstores import InMemoryVectorStore
from ragkit import NATURAL, PUBLIC, Meaning, score
def measure(chunks):
    store = InMemoryVectorStore.from_documents(chunks, Meaning())
    def search(q): return list(dict.fromkeys(d.metadata["id"] for d in store.similarity_search(q, k=12)))[:5]
    return score(search, NATURAL)
def split(docs, size, title=False):
    out = RecursiveCharacterTextSplitter(chunk_size=size, chunk_overlap=0).split_documents(docs)
    for c in out:
        if title: c.page_content = f"{c.metadata['title']}: {c.page_content}"
    return out

short = [Document(d.page_content, metadata={"id": d.id, "title": d.page_content.split(".")[0]}) for d in PUBLIC]
other = [d.page_content for d in PUBLIC]                                    # long pages: the answer between two foreign texts
long = [Document(f"{other[i - 7]} {d.page_content} {other[i - 3]}", metadata=d.metadata) for i, d in enumerate(short)]
print(f"{'corpus':6} {'chunks':18} number  recall@5  MRR")
for name, docs in (("short", short), ("long", long)):
    for title, chunks in (("not split", docs), ("160 characters", split(docs, 160)), ("80 characters", split(docs, 80)), ("80, with title", split(docs, 80, True))):
        r, m = measure(chunks); print(f"{name:6} {title:18} {len(chunks):6}  {r:8.3f}  {m:.3f}")
''', ["Several chunks of one document are counted as one hit, otherwise one document fills the list.", "Compare the rows inside one corpus. The best size for one corpus is not the best for the other.", "The numbers come from the stand-in embedding. Keep the program, and replace `Meaning()` with your model and `PUBLIC` with your documents."],
      body=["Measure whether splitting helps: once on the short documents, and once on long pages in which the answer stands between two other texts. Compare no split, two sizes, and small chunks with the title in front."],
      requirements=["The same questions for all variants", "Several chunks of one document count once", "A recommendation for each corpus"], hint="`dict.fromkeys` removes duplicates and keeps the order.")
p.save()
