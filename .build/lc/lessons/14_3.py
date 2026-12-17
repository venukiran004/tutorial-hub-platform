from mk import *
p = Patch("14.3")
p.code("A node that acts, then fails", "A node that acts, then fails (executed)", '''
import hashlib, json, operator
from typing import Annotated, TypedDict
from langgraph.graph import START, StateGraph
from langgraph.types import RetryPolicy

class S(TypedDict, total=False):
    order: str
    sent_key: str
    status: str

policy = RetryPolicy(max_attempts=3, initial_interval=.01, retry_on=ConnectionError)
def build(node): return StateGraph(S).add_node("notify", node, retry_policy=policy).add_edge(START, "notify").compile()

attempts, emails = [], []
def notify(s):
    attempts.append(1)
    emails.append(s["order"])                                  # the effect
    if len(attempts) < 3: raise ConnectionError("timed out after sending")
    return {"status": "sent"}
out = build(notify).invoke({"order": "ORD-4471"})
print("node attempts:", len(attempts), "| emails sent:", len(emails), "| final status:", out["status"])
''', "The run **succeeded**. The customer got three emails.")
p.code("The key the node saw", "The key the node saw on each of its three attempts (executed)", '''
attempts.clear(); emails.clear(); seen = []
def notify2(s):
    attempts.append(1); seen.append(s.get("sent_key"))
    if s.get("sent_key"): return {"status": "skipped"}
    emails.append(s["order"])
    update = {"sent_key": "ORD-4471-confirm", "status": "sent"}
    if len(attempts) < 3: raise ConnectionError("timed out after sending")   # the update is never returned
    return update
build(notify2).invoke({"order": "ORD-4471"})
print(seen, "| emails sent:", len(emails))
''', "A failed attempt never returns its update, so the next one sees the old state.")
p.code("With the key in an external", "With the key in an external ledger (executed)", '''
attempts.clear(); emails.clear(); ledger = {}                  # in production: a table with a unique key
def notify3(s):
    attempts.append(1); key = f"{s['order']}-confirm"
    if key not in ledger:
        ledger[key] = "claimed"                                # first the claim, then the effect
        emails.append(s["order"]); ledger[key] = "sent"
    if len(attempts) < 2: raise ConnectionError("timed out after sending")
    return {"status": ledger[key]}
build(notify3).invoke({"order": "ORD-4471"})
print("node attempts:", len(attempts), "| emails sent:", len(emails), "| ledger:", ledger)
''', "One email. The second attempt found the key and returned.")
p.norun("Four options, one of them subtle", "Four options, one of them subtle", '''
good    hash of (thread_id, step, action, arguments)
        or an id supplied by the caller
bad     uuid4() in the node       -- different on every attempt
bad     a timestamp               -- same
subtle  the model's own output, if the arguments it generates vary
        between attempts
''', "A key that changes per attempt is not a key.", lang="text")
p.prog("Four options, one of them subtle", "A key from stable parts (executed)", '''
def key(thread_id, step, action, **intent):
    return hashlib.sha256(json.dumps([thread_id, step, action, intent], sort_keys=True).encode()).hexdigest()[:12]
print(key("t-1", "notify", "email", order="ORD-4471", kind="confirm"))
print(key("t-1", "notify", "email", kind="confirm", order="ORD-4471"), "the same: the order of the fields does not matter")
drafts = ["Your order is confirmed.", "We have confirmed your order!"]       # the model was asked again on the retry
print({key("t-1", "notify", "email", text=t) for t in drafts}, "two keys, so two emails")
''', "Build the key from the intent, never from generated text.")
p.sol("solution.py", '''
# claim, act, confirm: with a real table, and with the case that stays unclear
import os, sqlite3, tempfile

class Ledger:
    def __init__(self, path):
        self.db = sqlite3.connect(path); self.db.execute("CREATE TABLE IF NOT EXISTS effects (key TEXT PRIMARY KEY, status TEXT, result TEXT)")
    def once(self, key, effect):
        with self.db:
            new = self.db.execute("INSERT INTO effects VALUES (?, 'claimed', NULL) ON CONFLICT DO NOTHING", (key,)).rowcount
        if not new:
            status, result = self.db.execute("SELECT status, result FROM effects WHERE key = ?", (key,)).fetchone()
            return (status, result) if status == "done" else ("unclear", None)       # somebody claimed it and never confirmed
        result = effect(key)                                   # the key goes to the provider as well
        with self.db: self.db.execute("UPDATE effects SET status = 'done', result = ? WHERE key = ?", (result, key))
        return "done", result

charged = []
def charge(k): charged.append(k); return "txn_8841"
def crash_after_charge(k): charged.append(k); raise SystemExit("process killed")

path = os.path.join(tempfile.mkdtemp(), "ledger.db")
print("first run:    ", Ledger(path).once("ORD-1-charge", charge))
print("after restart:", Ledger(path).once("ORD-1-charge", charge), "| charges:", len(charged))
try: Ledger(path).once("ORD-2-charge", crash_after_charge)
except SystemExit as e: print("ORD-2:        ", e)
print("ORD-2 retry:  ", Ledger(path).once("ORD-2-charge", charge), "| charges:", len(charged))
''', ["The primary key decides who may act. Two processes cannot both insert the row.", "The table survives a restart, a dictionary does not.", "`unclear` is an honest state: the process died between the effect and the confirmation. Ask the provider with the same key, or send it to a person.", "The key is also part of the request. A provider that refuses duplicates is the only real guarantee."],
      body=["Build a ledger in SQLite that lets an effect happen once, across retries **and** restarts. Then kill the process between the effect and its confirmation, and decide what a retry may do."],
      requirements=["The claim is written before the effect", "The result of the first run is returned later", "A restart does not repeat the effect", "The unclear case is reported and not guessed"], hint="`INSERT … ON CONFLICT DO NOTHING` and its `rowcount` tell you whether you were first.")
p.save()
