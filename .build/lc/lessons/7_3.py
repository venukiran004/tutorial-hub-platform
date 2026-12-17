from mk import *
p = Patch("7.3")
p.rec("What fits, on this corpus", REC); p.rec("Recall at each effective k", REC); p.rec("Measured on ten concatenated", "Recorded with tiktoken on the older corpus.")
p.code("Three orderings of the same", "The order that puts the best at both ends (executed)", '''
from langchain_community.document_transformers import LongContextReorder
from langchain_core.documents import Document
ranked = [Document(str(i)) for i in range(1, 10)]
print("by relevance :", [d.page_content for d in ranked])
print("reordered    :", [d.page_content for d in LongContextReorder().transform_documents(list(ranked))])
def ends(xs): return xs[::2] + xs[1::2][::-1]                                # the same in one line, without a package
print("one line     :", [d.page_content for d in ends(ranked)])
''', "The strongest documents stand at the start and at the end, the weakest in the middle.")
p.code("Contextual compression: spend", "Compression, cheap first (executed)", '''
from langchain_classic.retrievers import ContextualCompressionRetriever       # pip install langchain-classic
from langchain_classic.retrievers.document_compressors import DocumentCompressorPipeline, EmbeddingsFilter, LLMChainExtractor
from fake import FakeChatModel
from ragkit import Meaning, ids, make_store
base = make_store().as_retriever(search_kwargs={"k": 10}); q = "quit the free test period"
by_score = EmbeddingsFilter(embeddings=Meaning(), similarity_threshold=.4)    # no model call
extractor = FakeChatModel(["Choose End trial in Billing before day 14.", "NO_OUTPUT", "NO_OUTPUT"])
both = DocumentCompressorPipeline(transformers=[by_score, LLMChainExtractor.from_llm(extractor)])
for title, c in (("by score", by_score), ("then extract", both)):
    out = ContextualCompressionRetriever(base_compressor=c, base_retriever=base).invoke(q)
    print(f"{title:13} {len(out)} documents, {sum(len(d.page_content) for d in out)} characters")
print("before:", len(base.invoke(q)), "documents,", sum(len(d.page_content) for d in base.invoke(q)), "characters | model calls:", len(extractor.seen))
''', "**The extractor needs one model call for each document**, so filter first. `NO_OUTPUT` is the word with which the model says that a document has nothing to offer.")
p.sol("solution.py", '''
# build a context: reserve, deduplicate, fill, order, and report what did not fit
from dataclasses import dataclass, field
from langchain_core.messages.utils import count_tokens_approximately
def tokens(text): return count_tokens_approximately([("human", text)])
@dataclass
class Context:
    text: str; used: int; kept: list; dropped: dict = field(default_factory=dict)

def build(question, found, window, reserve, system):
    room = window - reserve - tokens(system) - tokens(question); kept, dropped, seen, used = [], {}, [], 0
    for d in found:                                                          # best first
        w = set(d.page_content.lower().split()); cost = tokens(f"[{d.id}] {d.page_content}")
        if any(len(w & s) / len(w | s) > .8 for s in seen): dropped[d.id] = "duplicate"; continue
        if used + cost > room: dropped[d.id] = "no room"; continue
        kept.append(d); seen.append(w); used += cost
    return Context("\\n".join(f"[{d.id}] {d.page_content}" for d in ends(kept)), used, [d.id for d in kept], dropped)

found = base.invoke("cancel my order"); found.insert(1, Document(found[0].page_content + " ", id="copy", metadata=found[0].metadata))
for window in (350, 500, 2000):
    c = build("cancel my order", found, window, reserve=200, system="Answer from the context only. Cite ids.")
    print(f"window {window:4}: {len(c.kept):2} kept, {c.used:3} tokens, dropped {list(c.dropped.items())[:2]}")
    print("   order in the prompt:", [line.split("]")[0][1:] for line in c.text.splitlines()][:6])
''', ["The room for the answer is taken off first.", "The order of filling and the order in the prompt are two different things: fill by relevance, then put the best at both ends.", "`dropped` with a reason belongs in the log. “No room” for many requests means that the window decides your `k`."],
      body=["Write `build(...)`: it reserves room for the answer, drops near-duplicates, fills by relevance, puts the best documents at both ends, and reports each dropped document with a reason."],
      requirements=["Reserve for the answer, the system text and the question", "Duplicates are found", "A reason for each dropped document", "Three window sizes"], hint="Two documents that share more than 80% of their words are duplicates.")
p.save()
