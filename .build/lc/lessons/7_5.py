from mk import *
p = Patch("7.5")
p.rec("A delete the index never heard", REC)
p.prog("A delete the index never heard", "The same with a vector store (executed)", '''
from langchain_core.documents import Document
from ragkit import PUBLIC, Meaning, Store, ids, make_store
store, q = make_store(), "how many calls can I make"
source = {d.id: d for d in PUBLIC}
del source["api-limits"]                                                      # deleted in the source system
print("first result:", ids(store.similarity_search(q, k=1)), "| still in the source:", "api-limits" in source)
store.delete(["api-limits"]); print("after a delete by id:", ids(store.similarity_search(q, k=1)))
''', "A store with ids can delete cleanly. Somebody must still tell it.")
p.code("A nightly rebuild at 02:00", "A nightly rebuild at 02:00 (executed)", '''
from datetime import datetime, timedelta
for hour, minute in ((2, 5), (9, 0), (14, 30), (23, 45)):
    edit = datetime(2026, 3, 11, hour, minute); rebuild = edit.replace(hour=2, minute=0) + timedelta(days=edit.hour >= 2)
    wait = rebuild - edit; print(f"{edit:%H:%M}   old answer for {wait.seconds // 3600:2} h {wait.seconds % 3600 // 60:02} m")
''', "Mean about 12 hours; worst case nearly 24.")
p.code("And the API that exists", "And the API that exists for precisely this (executed)", '''
from langchain_classic.indexes import SQLRecordManager
from langchain_core.indexing import index
import os, tempfile
records = SQLRecordManager("policies", db_url=f"sqlite:///{tempfile.mkdtemp()}/records.db"); records.create_schema()
store = make_store([])
def page(name, *parts): return [Document(p, metadata={"source": name}) for p in parts]
def sync(docs, cleanup="incremental"): return {k[4:]: v for k, v in index(docs, records, store, cleanup=cleanup, source_id_key="source", key_encoder="sha256").items() if v}
print("first   :", sync(page("refund", "Paid in 10 days.", "Annual plans: 30 days.") + page("trial", "End it before day 14.")))
print("again   :", sync(page("refund", "Paid in 10 days.", "Annual plans: 30 days.") + page("trial", "End it before day 14.")))
print("changed :", sync(page("refund", "Paid in 5 days.", "Annual plans: 30 days.")))
print("one file is gone, incremental:", sync(page("refund", "Paid in 5 days.", "Annual plans: 30 days.")), "| trial still there:", len(store.store) == 3)
print("one file is gone, full       :", sync(page("refund", "Paid in 5 days.", "Annual plans: 30 days."), "full"), "| texts:", len(store.store))
''', "The counts are the freshness signal §05 asks for. **`incremental` never notices a deleted file**, because it only sees the files you pass in. Use `full` with the complete list, or delete by source.")
p.sol("solution.py", '''
# keep an index in step with its source, and prove it: events at once, a reconciliation every night
from datetime import date
class Synced:
    def __init__(self): self.store, self.at = make_store([]), {}
    def upsert(self, doc, version):
        if self.at.get(doc.id, -1) >= version: return "old event, ignored"     # events can arrive in the wrong order
        self.store.delete([doc.id]); self.store.add_documents([doc]); self.at[doc.id] = version; return "stored"
    def delete(self, i, version):
        if self.at.get(i, -1) >= version: return "old event, ignored"
        self.store.delete([i]); self.at[i] = version; return "deleted"         # the version stays, so a late update cannot bring it back
    def reconcile(self, source):
        have, fixed = {d["id"]: d["text"] for d in self.store.store.values()}, []
        for i in have.keys() - source.keys(): self.store.delete([i]); fixed.append(("deleted", i))
        for i, d in source.items():
            if have.get(i) != d.page_content: self.store.delete([i]); self.store.add_documents([d]); fixed.append(("repaired", i))
        return fixed

s = Synced(); doc = lambda i, t: Document(t, id=i, metadata={"id": i})
print(s.upsert(doc("refund", "Refund in 10 days"), 1), "|", s.upsert(doc("refund", "Refund in 5 days"), 3), "|", s.upsert(doc("refund", "Refund in 7 days"), 2))
print(s.upsert(doc("trial", "Trial of 14 days"), 1), "|", s.delete("trial", 5), "|", s.upsert(doc("trial", "Trial of 30 days"), 4))
source = {"refund": doc("refund", "Refund in 5 days"), "tax": doc("tax", "VAT is added")}      # the event for “tax” was lost
print("first reconciliation:", s.reconcile(source), "| second:", s.reconcile(source))

def with_age(answer, updated, today): days = (today - updated).days; return f"{answer} [updated {updated}]" + (" Please check, this text is old." if days > 365 else "")
print(with_age("Refund in 5 days.", date(2024, 3, 11), date(2026, 1, 1)))
''', ["Events give freshness within seconds. The reconciliation finds what the events lost. You need both.", "Versions make the order of the events irrelevant. A deleted document stays deleted, even if an old update arrives late.", "The number of repairs in the night belongs on a dashboard. It should be zero."],
      body=["Keep an index in step with its source: events with versions that may arrive in the wrong order, and a nightly reconciliation that finds lost events. Show a late update after a delete."],
      requirements=["Old events are ignored", "A deleted document does not come back", "The reconciliation repairs, and a second run finds nothing", "The age is visible in the answer"], hint="Remember the version of a deleted document too.")
p.save()
