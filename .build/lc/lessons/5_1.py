from mk import *
p = Patch("5.1")
p.rec("Fetching more candidates", REC)
import pathlib
KIT = pathlib.Path(__file__).resolve().parent.parent.joinpath("ragkit.py").read_text(encoding="utf8")
p.prog("Fetching more candidates", "Recall against k, without a model (executed)", '''
from ragkit import EXACT, NATURAL, PUBLIC, ids, make_store, score
store = make_store()
def dense(q, k): return ids(store.similarity_search(q, k=k))
print("fetch k   ordinary questions   exact terms")
for k in (1, 3, 5, 10, 25):
    (r1, _), (r2, _) = (score(lambda q: dense(q, k), qs, k) for qs in (NATURAL, EXACT))
    print(f"{k:7}   {r1:18.3f}   {r2:11.3f}")
''', "The ordinary questions are complete early. The exact terms need many candidates, and a second stage that can bring them to the top (6.7).")
p.add("Fetching more candidates", P("The programs of modules 5 to 7 use one small file, `ragkit.py`: 28 documents, labelled questions, and `Meaning`, a stand-in for an embedding model. Save it next to your programs. **Its numbers say nothing about a real model**, because the table of synonyms was written for this corpus. It shows how the parts work, and it fails where dense search fails. To use a real model, replace `Meaning()` with `OpenAIEmbeddings(...)` or `HuggingFaceEmbeddings(...)`."),
      {"t": "code", "lang": "python", "title": "ragkit.py", "code": KIT.strip(), "caption": "Save this file. All programs of modules 5 to 7 import it."})
p.sol("solution.py", '''
# choose fetch_k from a measurement: where does recall stop, and what does a second stage cost up to there?
from ragkit import BY_ID, PairScore
pair = PairScore()
def two_stage(q, fetch, k=5):
    found = dense(q, fetch)
    scores = pair.score([(q, BY_ID[i].page_content) for i in found])
    return [i for _, i in sorted(zip(scores, found), key=lambda x: -x[0])][:k]

print("fetch  in the candidates  first place (MRR)  pairs scored per question")
for fetch in (5, 10, 15, 20, 25):
    pair.pairs = 0
    there = score(lambda q: dense(q, fetch), EXACT, fetch)[0]
    _, mrr = score(lambda q: two_stage(q, fetch), EXACT)
    print(f"{fetch:5}  {there:17.3f}  {mrr:17.3f}  {pair.pairs / len(EXACT):9.0f}")
lost = [q for q, good in EXACT if not good & set(dense(q, 5))]
print("no second stage can help these at fetch 5:", lost)
''', ["The place in the answer list can only be as good as the candidate list. Compare the two columns in each row.", "The cost grows with every candidate, so the right number is where recall stops to rise.", "The last line names the questions that stage one lost. More work in stage two cannot bring them back."],
      body=["Measure, for five values of `fetch_k`: is the right document among the candidates, where does it stand after a second stage, and how many pairs did the second stage score? Choose a value and give the reason."],
      requirements=["Recall of the candidates and MRR after stage two", "The cost in scored pairs", "The list of questions that stage one lost"], hint="Fetch many ids, score each pair, sort, keep five.")
p.save()
