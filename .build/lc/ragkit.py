"""ragkit.py: a small support corpus, labelled questions, and an embedding without a model.

Meaning() is a stand-in. A table of synonyms plays the part of a trained model, so it finds
"stop my plan" in a text about cancelling, and it is blind to rare exact terms, as dense search is.
"""
import math
import re
import zlib

from langchain_core.cross_encoders import BaseCrossEncoder
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore

_TEXTS = """
api-idempotency|api|Supply an Idempotency-Key header on write requests. A repeated request with the same key returns the first result, so a retry is safe and never creates a duplicate.
api-limits|api|Throughput is capped at 600 requests per minute per key. Exceeding the cap returns HTTP 429 together with a Retry-After header.
api-errors|api|Every error response has a code, a message and a trace id. Codes in the 400 range are permanent, codes in the 500 range are temporary.
api-webhooks|api|Webhooks deliver events to your endpoint. After eight failed deliveries the event moves to a dead-letter queue for seven days.
api-auth|api|Send the key as a bearer token. Keys have scopes, and a key can be replaced without an interruption.
api-versioning|api|Pin a version with the API-Version header. A version is supported for 24 months after its successor appears.
api-mtls|api|Enterprise tenants can require mTLS. Upload the certificate of your authority before you turn it on.
api-pagination|api|Lists return 100 rows and a cursor. Pass the cursor to fetch the next page.
auth-reset|identity|Credential recovery. Request a signed recovery link by email. It works once and expires after 30 minutes.
auth-signin-fail|identity|Authentication failures. Five invalid credentials lock the account for 15 minutes.
auth-session|identity|A session ends after 12 hours, or after 30 minutes without activity. The user must then authenticate again.
auth-mfa|identity|A second factor can be an authenticator app or a hardware token through WebAuthn.
auth-sso|identity|Single sign-on uses SAML 2.0 with your identity provider. Users are created at the first authentication.
bill-cancel-sub|billing|Cancelling a subscription. Open Account Settings and choose Cancel. The subscription stays active until the end of the paid period.
bill-cancel-trial|billing|Cancelling a trial. Choose End trial in Billing before day 14. Nothing is charged.
bill-cancel-order|billing|Cancelling an order. Open the order from the Orders list and choose Cancel. This is only possible before the order has shipped.
bill-refund|billing|A refund is paid to the original card within 10 days. Annual subscriptions are refundable for 30 days.
bill-overage|billing|Usage above the plan is charged at the end of the month at the overage rate.
bill-payment-method|billing|If a card is refused, we repeat the payment after three days. Change the card in Billing.
bill-tax|billing|VAT is added in the EU. With a valid VAT number the reverse charge applies.
data-retention|platform|Retention defaults to 90 days. Enterprise tenants can configure between 30 and 730 days.
data-deletion|platform|Erasure requests for personal data complete within 30 days in production and 35 days in backups.
ops-backup|platform|Backups run every night and are stored in a second region for 35 days.
ops-status|platform|Outages and maintenance are announced on the status page. Subscribe for messages.
ops-cancel-report|platform|Cancelling a report. A scheduled report can be cancelled while it is running.
int-salary|people|Internal only. Engineering salary bands for the current year.
int-incident|platform|Internal only. Review of the outage in April.
int-roadmap|product|Internal only. Unannounced roadmap items for the next quarter.
"""
DOCS = [Document(text, id=i, metadata={"id": i, "team": team, "public": not i.startswith("int-")})
        for i, team, text in (line.split("|") for line in _TEXTS.strip().splitlines())]
PUBLIC = [d for d in DOCS if d.metadata["public"]]
BY_ID = {d.id: d for d in DOCS}

NATURAL = [("how long do you keep my information", {"data-retention", "data-deletion"}), ("stop my plan renewing", {"bill-cancel-sub"}),
           ("I forgot my password", {"auth-reset"}), ("how do I make retrying a write safe", {"api-idempotency"}),
           ("how many calls can I make before being throttled", {"api-limits"}), ("I ordered the wrong thing and want to stop it", {"bill-cancel-order"}),
           ("how long before I get signed out", {"auth-session"}), ("when do I get my money back", {"bill-refund"}),
           ("my card was declined", {"bill-payment-method"}), ("quit the free test period", {"bill-cancel-trial"}),
           ("is the service down", {"ops-status"}), ("use our company login", {"auth-sso"}),
           ("protect the login with my phone", {"auth-mfa"}), ("do you have a copy if something breaks", {"ops-backup"})]
EXACT = [("mTLS", {"api-mtls"}), ("SAML 2.0", {"auth-sso"}), ("WebAuthn", {"auth-mfa"}), ("Retry-After", {"api-limits"}),
         ("dead-letter queue", {"api-webhooks"}), ("Idempotency-Key", {"api-idempotency"}), ("reverse charge", {"bill-tax"}), ("API-Version", {"api-versioning"})]
UNANSWERABLE = ["how do I integrate with Salesforce", "can I pay in Bitcoin", "what is the airspeed of a swallow", "who won the match", "do you sell shoes"]

_CONCEPTS = [c.split() for c in """
cancel cancelling cancelled stop quit end leave terminate
subscription subscriptions plan renewing renewal membership
order orders ordered bought
trial free test period
refund refundable money back reimbursed
card payment pay paid declined refused
retention keep stored store long information data erasure deletion personal
password credential credentials recovery forgot reset
authenticate authentication login log signin signed sign session
out inactivity activity expires ends
second factor phone authenticator protect
single company identity provider
retry retrying repeated duplicate duplicates safe write
requests calls throughput capped throttled limit rate many
outage outages maintenance status down service
backup backups copy breaks night region
error errors code codes permanent temporary
report scheduled
salary bands engineering
events deliveries deliver webhooks notification
""".strip().splitlines()]
_INDEX = {w: i for i, words in enumerate(_CONCEPTS) for w in words}
_STOP = set("a an and are as at be by can do does for from have how i if in is it its my of on only or our that the then this to use want was when will with you your".split())


def words(text):
    return re.findall(r"[a-z0-9]+(?:[-.][a-z0-9]+)*", text.lower())


class Meaning(Embeddings):
    """A deterministic embedding: 22 dimensions of meaning and 16 of noise for unknown words."""

    size = len(_CONCEPTS) + 16

    def embed_query(self, text):
        v = [0.0] * self.size
        for w in words(text):
            if w in _INDEX:
                v[_INDEX[w]] += 1.0
            elif w not in _STOP:
                v[len(_CONCEPTS) + zlib.crc32(w.encode()) % 16] += 0.35
        if not any(v):
            v[-1] = 1.0                          # nothing but stop words
        n = math.sqrt(sum(x * x for x in v))
        return [x / n for x in v]

    def embed_documents(self, texts):
        return [self.embed_query(t) for t in texts]


class Store(InMemoryVectorStore):
    def _select_relevance_score_fn(self):        # needed for a score threshold
        return lambda cosine: max(0.0, cosine)


def make_store(docs=PUBLIC):
    return Store.from_documents(docs, Meaning())


def ids(docs):
    return [d.metadata["id"] for d in docs]


def score(search, queries, k=5):
    """search(question) returns ids. Gives recall@k and MRR."""
    recall = rr = 0.0
    for q, good in queries:
        got = search(q)
        recall += len(good & set(got[:k])) / len(good)
        rr += next((1 / r for r, i in enumerate(got, 1) if i in good), 0.0)
    return round(recall / len(queries), 3), round(rr / len(queries), 3)


class PairScore(BaseCrossEncoder):
    """Stands in for a cross-encoder: it sees question and text together, so a rare exact word counts."""

    def __init__(self):
        self.pairs = 0

    def score(self, text_pairs):
        self.pairs += len(text_pairs)
        out = []
        for q, t in text_pairs:
            asked, there = set(words(q)) - _STOP, set(words(t))
            meant = {_INDEX[w] for w in there if w in _INDEX}
            s = sum(3.0 if w in there else 1.0 if _INDEX.get(w) in meant else -1.0 for w in asked)
            out.append(s / (len(asked) or 1))
        return out
