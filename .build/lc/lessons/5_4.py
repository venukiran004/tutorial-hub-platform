from mk import *
p = Patch("5.4")
for t in ("One query, encoded", "Two ways to compute", "Four pairs against"): p.rec(t, REC)
p.prog("Two ways to compute", "Why normalising matters (executed)", '''
import numpy as np
a, b, c = np.array([3.0, 4.0]), np.array([6.0, 8.0]), np.array([4.0, 3.0])
def cos(x, y): return float(x @ y / (np.linalg.norm(x) * np.linalg.norm(y)))
def unit(x): return x / np.linalg.norm(x)
print("cosine      a-b", round(cos(a, b), 3), "| a-c", round(cos(a, c), 3))
print("dot product a-b", float(a @ b), "| a-c", float(a @ c), "  <- b wins by length")
print("unit, dot   a-b", round(float(unit(a) @ unit(b)), 3), "| a-c", round(float(unit(a) @ unit(c)), 3))
''', "With vectors of length 1 the dot product is the cosine.")
p.prog("Four pairs against", "A shared word against a shared meaning (executed)", '''
from ragkit import Meaning
from langchain_core.embeddings import DeterministicFakeEmbedding
q, right, wrong = "how do I reset my password", "credential recovery signed link", "how do I reset my router"
for name, e in (("by letters only", DeterministicFakeEmbedding(size=64)), ("with synonyms", Meaning())):
    v = np.array(e.embed_query(q)); print(f"{name:16}", {t: round(cos(v, np.array(e.embed_query(t))), 2) for t in (right, wrong)})
''', "`DeterministicFakeEmbedding` gives every text a random but fixed vector. It is good for tests of the plumbing, and its similarities mean nothing. The stand-in knows that “credential” and “password” belong together, and still the router scores higher, because it shares the word “reset”.")
p.sol("solution.py", '''
# an embedding of your own, behind the two-method interface, and a check that catches a wrong method or a missing norm
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from ragkit import NATURAL, PUBLIC, ids, score

class Prefixed(Embeddings):
    """Like the E5 models: questions and passages are embedded in different ways."""
    def __init__(self, scale=1.0, confuse=False): self.base, self.scale, self.confuse = Meaning(), scale, confuse
    def _vec(self, text, kind):
        v = self.base.embed_query(text); n = len(v)
        return [x * self.scale for x in (v + [0.0] * n if kind == "query" or not self.confuse else [0.0] * n + v)]
    def embed_query(self, text): return self._vec(text, "query")
    def embed_documents(self, texts): return [self._vec(t, "passage") for t in texts]

def check(e, name):
    docs = np.array(e.embed_documents([d.page_content for d in PUBLIC])); norms = np.linalg.norm(docs, axis=1)
    store = InMemoryVectorStore.from_documents(PUBLIC, e)
    ok = {"length 1": bool(np.allclose(norms, 1)), "same size": len(e.embed_query("x")) == docs.shape[1], "recall@5": score(lambda q: ids(store.similarity_search(q, k=5)), NATURAL)[0]}
    print(f"{name:24}", ok)
check(Meaning(), "correct"); check(Prefixed(scale=3.0), "not normalised"); check(Prefixed(confuse=True), "wrong side for passages")
''', ["The second case still has perfect recall here, because `InMemoryVectorStore` computes a cosine. An index with inner product would change the order, so test the length too.", "The third case raises no error, and recall falls to the level of chance. It is what happens if you use `embed_documents` for a question with an asymmetric model.", "Run such a check after every change of the model, before you index a million documents."],
      body=["Write an `Embeddings` class that treats questions and passages differently. Then write a check with three parts (length 1, same size, recall on labelled questions) and show two errors that raise no exception."],
      requirements=["Both methods of the interface", "Three checks", "Two silent errors are found"], hint="Labelled questions are the only check that sees the wrong side.")
p.save()
