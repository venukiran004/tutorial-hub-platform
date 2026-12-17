from mk import *
p = Patch("7.4")
p.code("The same context, three answers", "The same context, three answers (executed)", '''
import re
from ragkit import BY_ID
context = {i: BY_ID[i].page_content for i in ("data-retention", "data-deletion", "auth-session")}
def check_ids(answer): cited = set(re.findall(r"\\[([a-z-]+)\\]", answer)); return cited - set(context), cited
for a in ("Retention defaults to 90 days. [data-retention]", "Retention is 180 days by default. [data-policy]", "Retention defaults to 90 days. [auth-session]"):
    invented, cited = check_ids(a); print(f"{a:52} {'invented: ' + str(invented) if invented else 'ids are fine'}")
''', "The second and third answers are both wrong and only one is detectable cheaply.")
p.rec("Claim against its cited document", "Recorded with a cross-encoder model when this lesson was written, and not run again. The next program shows the same trap with word overlap.")
p.prog("Claim against its cited document", "Similar is not supported (executed)", '''
def overlap(claim, text): a, b = set(re.findall(r"\\w+", claim.lower())), set(re.findall(r"\\w+", text.lower())); return len(a & b) / len(a)
def numbers_fit(claim, text): return set(re.findall(r"\\d+", claim)) <= set(re.findall(r"\\d+", text))
for title, claim in (("supported", "Retention defaults to 90 days."), ("contradicted", "Retention defaults to 180 days."), ("unrelated", "Sessions end after inactivity.")):
    t = context["data-retention"]; print(f"{title:13} overlap {overlap(claim, t):.2f}   all numbers in the source: {numbers_fit(claim, t)}")
''', "The contradiction has almost the same overlap as the truth. A simple comparison of the numbers finds it at once, and it needs no model.")
p.sol("solution.py", '''
# four checks, cheap ones first; the expensive one only for a sample, and on single claims
from langchain_core.messages import HumanMessage
from pydantic import BaseModel
from fake import FakeChatModel, ask, call
class Verdict(BaseModel):
    """Does the source support the claim?"""
    supported: bool
def claims(answer): return [(s.strip(), re.findall(r"\\[([a-z-]+)\\]", s)) for s in re.split(r"(?<=\\])\\s*", answer) if s.strip()]
def audit(answer, judge=None):
    report = []
    for text, cited in claims(answer):
        body = re.sub(r"\\s*\\[.*?\\]", "", text); sources = " ".join(context.get(c, "") for c in cited)
        if not cited: report.append((body, "no source"))
        elif any(c not in context for c in cited): report.append((body, "invented source"))
        elif not numbers_fit(body, sources): report.append((body, "number not in the source"))
        elif judge and not judge.with_structured_output(Verdict).invoke([HumanMessage(f"Source: {sources}\\nClaim: {body}")]).supported: report.append((body, "not supported"))
    return report

def scripted(m): return ask(call("Verdict", supported="Backups are never" not in m[-1].content))          # a stand-in for a judge model
judge = FakeChatModel([scripted])
answer = ("Retention defaults to 90 days. [data-retention] Enterprise tenants can choose up to 900 days. [data-retention] "
          "Erasure takes 30 days. [data-deletion] Backups are never deleted. [data-deletion] Sessions end after 12 hours. [auth-sessions]")
print("without a judge:"); [print("  ", *x, sep=" | ") for x in audit(answer)]
print("with a judge:"); [print("  ", *x, sep=" | ") for x in audit(answer, judge)]; print("judge calls:", len(judge.seen), "for", len(claims(answer)), "claims")
sampled = [i for i in range(1000) if hash((i, 7)) % 20 == 0]; print("sample of 5%:", 40 < len(sampled) < 60)
''', ["The cheap checks find two of the three errors, and they save judge calls.", "Every claim is checked alone. One check for the whole answer passes if any part of it is right.", "The judge is a scripted stand-in here. Measure a real one against labels written by people, before you trust it (14.7).", "The cheap checks run for every answer, the judge for a sample."],
      body=["Check an answer claim by claim: no source, invented source, a number that is not in the source, and at last a judge. The judge is called only if the cheap checks found nothing."],
      requirements=["One verdict for each claim", "Cheap checks first", "The number of judge calls", "A sample for production"], hint="Split the answer after each citation.")
p.save()
