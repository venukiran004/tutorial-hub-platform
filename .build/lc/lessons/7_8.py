from mk import *
p = Patch("7.8")
p.code("Row-major extraction", "Extraction, and a form that keeps the meaning (executed)", '''
rows = [("Starter", "5", "600/min", "$49"), ("Growth", "25", "2400/min", "$199"), ("Enterprise", "custom", "custom", "custom")]
head = ("Plan", "Seats", "Rate limit", "Price")
print("extracted :", " ".join([*head, *(c for r in rows for c in r)]))
sentences = [f"{r[0]} plan: " + ", ".join(f"{h} {v}" for h, v in zip(head[1:], r[1:])) for r in rows]
for s in sentences: print("per row   :", s)
''', "Every row becomes a sentence that can be understood alone. For a table with a clear structure you need no model for that.")
p.code("Images, audio and video as content", "Describe, index the description, return the original (executed)", '''
import base64
from langchain_core.documents import Document
from langchain_core.messages import HumanMessage
from langchain_classic.retrievers import MultiVectorRetriever                     # pip install langchain-classic
from langchain_classic.storage import InMemoryStore
from fake import FakeChatModel
from ragkit import make_store
png = base64.b64encode(b"...the bytes of the picture...").decode()
message = HumanMessage([{"type": "text", "text": "Write down every number in this chart with its label."},
                        {"type": "image", "base64": png, "mime_type": "image/png"}])          # or {"type": "image", "url": "https://..."}
vision = FakeChatModel(["Outage minutes per month: January 12, February 3, March 41."])       # a real model with vision reads the picture once
summary = vision.invoke([message]).content

mv = MultiVectorRetriever(vectorstore=make_store([]), docstore=InMemoryStore(), id_key="asset")
mv.vectorstore.add_documents([Document(summary, metadata={"asset": "chart-7"}), Document("Pricing table of all plans", metadata={"asset": "table-1"})])
mv.docstore.mset([("chart-7", Document("", metadata={"image": png, "file": "report.pdf, page 7"})), ("table-1", Document("\\n".join(sentences)))])
hit = mv.invoke("how long was the outage in March")[0]
print("found by its description, returned:", hit.metadata["file"], "| bytes attached:", hit.metadata["image"] == png)
''', "**The current form of a content block is `{\"type\": \"image\", \"base64\": ..., \"mime_type\": ...}`.** LangChain translates it for each provider, and the older form with `source_type` and `data` is still accepted. Audio and video have the same shape, but only a few models accept them.")
p.sol("solution.py", '''
# does the description contain what people ask for? test it with questions, and compare three ways to describe a table
import re
from ragkit import Meaning
ASK = [("rate limit of the Growth plan", "2400/min"), ("price of Starter", "$49"), ("how many seats has Growth", "25"), ("price of Enterprise", "custom")]
forms = {"a description": ["A table with the plans, the seats, the rate limits and the prices of the product."],
         "extracted text": [" ".join([*head, *(c for r in rows for c in r)])], "a sentence per row": sentences}
def answerable(chunk, question, value):                                  # the value must stand in one chunk, next to its plan and no other plan
    plan = next(r[0] for r in rows if r[0] in question)
    return value in chunk and plan in chunk and not any(r[0] in chunk for r in rows if r[0] != plan)
for name, chunks in forms.items():
    store = make_store([Document(c, id=str(i)) for i, c in enumerate(chunks)])
    got = [answerable(store.similarity_search(q, k=1)[0].page_content, q, v) for q, v in ASK]
    print(f"{name:19} values present {sum(any(v in c for c in chunks) for _, v in ASK)}/4   answer can be read from the first hit {sum(got)}/4")

def lost(original, summary): return [n for n in re.findall(r"\\$?\\d[\\d./a-z]*", original) if n not in summary]
print("numbers lost by the description:", lost(" ".join(sentences), forms["a description"][0]))
print("numbers lost by the sentences  :", lost(" ".join(sentences), " ".join(sentences)))
''', ["The description says what the table *is*. It contains no value, so no question about a value can be answered.", "The extracted text contains all values, but it does not say which plan a value belongs to.", "With one sentence per row the value and its plan stand together. One question still finds the wrong row first, and that is a matter of the search (6.3, 6.7) and no longer of the form.", "`lost` is a test for your import: every number of the original must occur in the text that you index."],
      body=["Compare three ways to index a table: a description, the extracted text, and one sentence per row. Use four questions and check whether the value and its plan stand together in the first hit. Then write a test that finds lost numbers."],
      requirements=["The value and the right plan in one chunk", "Three forms, four questions", "A check for lost numbers"], hint="A value without its plan is no answer.")
p.save()
