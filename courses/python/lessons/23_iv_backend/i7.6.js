/* ============================================================================
   INTERVIEW: BACKEND & APIS i7.6 — Authentication & Security
   ----------------------------------------------------------------------------
   Theory interview questions: the ones you answer out loud. Anything that
   asks for a program lives in the Coding Practice course instead.
   ========================================================================= */
EC.receiveLesson({
 "id": "i7.6",
 "lede": "**21 interview questions on authentication & security**, with the answers folded away. Say your answer out loud first — recognising an answer and being able to give one are different skills, and only the second survives a follow-up.",
 "objectives": [
  "Answer 21 questions on authentication & security without prompting",
  "State the trade-off behind each answer, not only the definition",
  "Recognise the follow-up each question is setting up",
  "Notice which answers you can recognise but not produce"
 ],
 "prerequisites": [],
 "blocks": [

    {"kind": "matrix", "title": "Three ways to carry identity", "caption": "The revocation column is the one interviewers press on. A JWT cannot be un-issued, so a logout that must take effect immediately needs server state — which is most of the argument against stateless tokens.", "cols": ["state on the server", "revoke instantly?", "the cost"], "rows": ["session cookie", "JWT", "OAuth2 + refresh"], "cells": [[{"text": "yes — a session store", "tone": "warn"}, {"text": "YES", "tone": "good"}, "a lookup per request"], [{"text": "none", "tone": "good"}, {"text": "NO — only on expiry", "tone": "crit"}, "a deny-list to fix it"], [{"text": "refresh tokens only", "tone": "accent"}, {"text": "on refresh", "tone": "warn"}, "short access, long refresh"]], "t": "diagram", "id": "dg-i7_6-top-0"},























  {
   "t": "callout",
   "kind": "note",
   "title": "How to use this set",
   "body": [
    {
     "t": "ul",
     "items": [
      "**Answer out loud before revealing.** An answer you can only recognise is one you cannot give under pressure.",
      "**Say the trade-off, not just the definition.** Interviewers are listening for judgement, and the follow-up is where it shows.",
      "Coding problems live in the **Coding Practice** course — these are the ones you answer in conversation."
     ]
    }
   ]
  },
  {
   "t": "drill",
   "n": "1",
   "level": "beginner",
   "q": "What's the difference between authentication and authorisation?",
   "terms": [
    "Answer",
    "Authentication (AuthN)",
    "401 Unauthorized",
    "Authorisation (AuthZ)",
    "403 Forbidden",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**Authentication (AuthN)** = *\"who are you?\"* — verifying identity (password, token, MFA). Failure → **401 Unauthorized**.",
      "**Authorisation (AuthZ)** = *\"what are you allowed to do?\"* — checking permissions for a resource/action (RBAC, scopes, ownership). Failure → **403 Forbidden**."
     ]
    },
    {
     "t": "p",
     "text": "They run in order: authenticate first, then authorise. `401` means \"I don't know you, log in\"; `403` means \"I know you, but you can't do this.\""
    },
    {
     "t": "p",
     "text": "**Key takeaway:** AuthN establishes identity; AuthZ gates what that identity may do — different steps, different status codes."
    }
   ]
  },
  {
   "t": "drill",
   "n": "2",
   "level": "intermediate",
   "q": "Why can't you store passwords with SHA-256, and what should you use?",
   "terms": [
    "Answer",
    "slow, salted, adaptive",
    "Argon2id",
    "bcrypt",
    "scrypt",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "SHA-256 is a *fast, general-purpose* hash — a GPU computes billions per second, so a leaked table is brute-forced quickly, and it has no built-in salt. Passwords need a **slow, salted, adaptive** hash: **Argon2id** (modern first choice), **bcrypt** (proven default), or **scrypt** — tuned so one hash takes ~250–500 ms."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from pwdlib import PasswordHash        # pip install \"pwdlib[argon2]\"\npwd = PasswordHash.recommended()       # Argon2id with sensible parameters\nh = pwd.hash(\"s3cret\")                 # salt auto-generated & embedded\npwd.verify(\"s3cret\", h)                # True; constant-time\n# (passlib's CryptContext is the older API; passlib is unmaintained)",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Use a deliberately slow, salted password hash (argon2/bcrypt) — never md5/sha1/sha256."
    }
   ]
  },
  {
   "t": "drill",
   "n": "3",
   "level": "intermediate",
   "q": "What are a salt and a pepper?",
   "terms": [
    "Answer",
    "Salt",
    "Pepper",
    "outside",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**Salt:** a unique random value per password, mixed in before hashing. Defeats rainbow tables and ensures two identical passwords hash differently. bcrypt/argon2 generate and store it *inside* the hash automatically.",
      "**Pepper:** an app-wide secret kept **outside** the database (env/HSM), HMAC'd in before hashing. If only the DB leaks, the hashes are still useless without the pepper. Defence in depth."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Salt (per-password, in the hash) stops precomputation; pepper (app-wide, out of the DB) hardens against DB-only leaks."
    }
   ]
  },
  {
   "t": "drill",
   "n": "4",
   "level": "intermediate",
   "q": "Walk through how a JWT works and its three parts.",
   "terms": [
    "Answer",
    "signed",
    "Header",
    "Payload",
    "not encrypted",
    "Signature"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "A JWT is a compact, URL-safe, **signed** token: `HEADER.PAYLOAD.SIGNATURE` (three base64url segments)."
    },
    {
     "t": "ul",
     "items": [
      "**Header:** `{\"alg\": \"HS256\", \"typ\": \"JWT\"}`",
      "**Payload:** claims like `sub`, `exp`, `iat`, `iss`, `aud`, `role` (readable — only base64, **not encrypted**).",
      "**Signature:** `HMAC-SHA256(header.payload, SECRET)`; only the key-holder can forge it."
     ]
    },
    {
     "t": "p",
     "text": "Flow: client logs in → server signs a JWT → client sends `Authorization: Bearer <token>` → server verifies the signature and `exp` on every request, statelessly."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** A JWT is signed-not-encrypted; the server trusts it because the signature can't be forged — never put secrets in the payload."
    }
   ]
  },
  {
   "t": "drill",
   "n": "5",
   "level": "advanced",
   "q": "What is the JWT `alg=none` (and `alg` confusion) attack, and how do you prevent it?",
   "terms": [
    "Answer",
    "alg=none",
    "alg confusion (RS256→HS256)",
    "never trusting the token's own alg",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**`alg=none`:** the attacker sets the header's `alg` to `none` and strips the signature; a naive verifier that \"trusts the header\" accepts an unsigned token.",
      "**alg confusion (RS256→HS256):** the attacker switches an asymmetric token to HS256 and signs it using the *public* key as the HMAC secret."
     ]
    },
    {
     "t": "p",
     "text": "Prevent both by **never trusting the token's own `alg`** — always pass an explicit allow-list to the decoder:"
    },
    {
     "t": "code",
     "lang": "python",
     "code": "jwt.decode(token, key, algorithms=[\"HS256\"])   # pin it; never decode without algorithms=",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Always decode with an explicit `algorithms=[...]` allow-list; the header's `alg` is attacker-controlled."
    }
   ]
  },
  {
   "t": "drill",
   "n": "6",
   "level": "advanced",
   "q": "HS256 vs RS256 — when do you use each?",
   "terms": [
    "Answer",
    "HS256 (symmetric)",
    "single service",
    "RS256 (asymmetric)",
    "private",
    "public"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**HS256 (symmetric):** one shared secret both signs and verifies. Simple; ideal for a **single service** that issues and checks its own tokens.",
      "**RS256 (asymmetric):** a **private** key signs, the **public** key verifies. Use across **microservices** or with a third-party identity provider, so verifiers never hold the signing key. ES256 is the same idea with smaller elliptic-curve keys."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** HS256 for a single trusted service; RS256/ES256 when multiple/untrusted parties must verify but not mint tokens."
    }
   ]
  },
  {
   "t": "drill",
   "n": "7",
   "level": "intermediate",
   "q": "Sessions vs JWTs — trade-offs?",
   "terms": [
    "Answer",
    "Instant",
    "Hard",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "table",
     "head": [
      "",
      "Server-side sessions",
      "Stateless JWT"
     ],
     "rows": [
      [
       "State",
       "Stored server-side (Redis/DB); client holds an opaque id",
       "None; all data in the signed token"
      ],
      [
       "Revocation",
       "**Instant** (delete the session)",
       "**Hard** (valid until `exp`; needs a denylist)"
      ],
      [
       "Scaling",
       "Needs a shared store",
       "Trivial — any node verifies"
      ],
      [
       "Best for",
       "Browser apps, easy logout",
       "APIs, mobile, microservices"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Sessions give easy revocation at the cost of server state; JWTs give stateless scale at the cost of revocation — many apps combine both (short JWT + refresh token)."
    }
   ]
  },
  {
   "t": "drill",
   "n": "8",
   "level": "advanced",
   "q": "Since a JWT can't be revoked before it expires, how do you handle logout/revocation?",
   "terms": [
    "Answer",
    "Short access tokens",
    "Refresh-token rotation",
    "jti denylist",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "Three common approaches: 1. **Short access tokens** (15–60 min) so a leaked token dies quickly on its own. 2. **Refresh-token rotation** — keep the access token short and revoke by deleting the long-lived refresh token server-side. 3. **`jti` denylist** — give each token a unique id and check a (Redis) blocklist on each request (reintroduces some state)."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** You can't un-issue a signed JWT, so design for short lifetimes + a revocable refresh token (or a jti denylist) rather than relying on the access token alone."
    }
   ]
  },
  {
   "t": "drill",
   "n": "9",
   "level": "advanced",
   "q": "How does refresh-token rotation work, and why detect reuse?",
   "terms": [
    "Answer",
    "new",
    "previously-rotated",
    "revoke the entire token family",
    "hashed",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "On `/refresh`, you issue a **new** access token *and* a **new** refresh token, invalidating the old refresh token (one-time use). If a **previously-rotated** refresh token is presented again, that means two parties hold it — likely theft — so you **revoke the entire token family** and force re-login. Store refresh tokens **hashed** (like passwords) so a DB leak can't replay them."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Rotate refresh tokens on every use, hash them at rest, and treat reuse of a rotated token as a theft signal."
    }
   ]
  },
  {
   "t": "drill",
   "n": "10",
   "level": "advanced",
   "q": "OAuth2 vs OpenID Connect?",
   "terms": [
    "Answer",
    "OAuth2",
    "authorisation",
    "OpenID Connect (OIDC)",
    "authentication",
    "ID token"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**OAuth2** is an **authorisation** framework — it grants an app limited, delegated access to a resource on a user's behalf (without sharing the password).",
      "**OpenID Connect (OIDC)** sits on top of OAuth2 and adds **authentication** via an **ID token** (a JWT identifying the user)."
     ]
    },
    {
     "t": "p",
     "text": "Rule of thumb: **OAuth2 = access (a key card), OIDC = identity (a passport).** \"Sign in with Google\" is OIDC."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** OAuth2 authorises access; OIDC adds who-the-user-is on top."
    }
   ]
  },
  {
   "t": "drill",
   "n": "11",
   "level": "advanced",
   "q": "Which OAuth2 grant type do you use for an SPA/mobile app vs a backend service?",
   "terms": [
    "Answer",
    "Authorisation Code + PKCE",
    "Client Credentials",
    "Refresh Token",
    "Implicit",
    "Password/ROPC"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**Authorisation Code + PKCE:** for user login from a public client (SPA/mobile/web). PKCE prevents auth-code interception and is mandatory for public clients.",
      "**Client Credentials:** for machine-to-machine (no user); the service authenticates with its own id/secret.",
      "**Refresh Token:** to renew access tokens.",
      "Avoid **Implicit** (deprecated) and **Password/ROPC** (legacy; first-party only)."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Authorisation Code + PKCE for users, Client Credentials for service-to-service."
    }
   ]
  },
  {
   "t": "drill",
   "n": "12",
   "level": "advanced",
   "q": "RBAC vs ABAC, and what's the most commonly forgotten authorisation check?",
   "terms": [
    "Answer",
    "RBAC",
    "ABAC",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**RBAC:** permissions attach to roles; users get roles (admin/editor/viewer). Coarse and simple.",
      "**ABAC:** decisions from attributes of user + resource + context (\"editors may edit docs in their own department\")."
     ]
    },
    {
     "t": "p",
     "text": "The most-forgotten check is **object-level (ownership) authorisation** — confirming the user owns *this specific* record, not just that their role can read \"some\" records. It is #1 in the OWASP API Security Top 10 (API1:2023, \"Broken Object Level Authorization\"), and broken access control is also #1 in the main OWASP Top 10."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "if order.user_id != current_user.id and not current_user.is_admin:\n    raise HTTPException(403, \"Not your order\")",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Beyond role checks, always verify the user is authorised for the *specific object* being accessed."
    }
   ]
  },
  {
   "t": "drill",
   "n": "13",
   "level": "intermediate",
   "q": "Why use `secrets` instead of `random`, and why `hmac.compare_digest` instead of `==`?",
   "terms": [
    "Answer",
    "short-circuits",
    "constant time",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "`random` is a deterministic Mersenne Twister — predictable from a few outputs, so it's unsafe for tokens/keys. `secrets` is a CSPRNG: `secrets.token_urlsafe(32)`.",
      "`==` on strings **short-circuits** on the first differing byte, so its timing leaks how much of a secret matched — a timing attack can recover it byte by byte. `hmac.compare_digest` compares in **constant time**."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** `secrets` for generating security values, `hmac.compare_digest` for comparing them."
    }
   ]
  },
  {
   "t": "drill",
   "n": "14",
   "level": "intermediate",
   "q": "What's the danger with `pickle` / `yaml.load`, and the safe alternative?",
   "terms": [
    "Answer",
    "execute arbitrary code",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`pickle.loads()` on untrusted data and `yaml.load()` (full loader) can **execute arbitrary code** during deserialisation. Use data-only formats: `json.loads()`, or `yaml.safe_load()`. Never unpickle anything you didn't produce yourself."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Insecure deserialisation = remote code execution; prefer JSON / `yaml.safe_load`, never `pickle` untrusted input."
    }
   ]
  },
  {
   "t": "drill",
   "n": "15",
   "level": "intermediate",
   "q": "What is CSRF, and how is it different from XSS? How do you defend against each?",
   "terms": [
    "Answer",
    "XSS",
    "Content-Security-Policy",
    "CSRF",
    "SameSite",
    "CSRF token"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**XSS:** injected JavaScript runs in *your* page and can steal tokens or act as the user. Defend with output encoding/escaping, a **Content-Security-Policy**, and `HttpOnly` cookies; never render untrusted HTML.",
      "**CSRF:** a malicious site tricks the victim's browser into sending an authenticated request using its cookie. Defend with **SameSite** cookies plus a **CSRF token** on state-changing requests. Bearer-token (header) APIs are largely immune because a cross-origin site can't set the `Authorization` header."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** XSS runs hostile code in your page (escape output, CSP); CSRF rides the user's cookie (SameSite + CSRF tokens). Header-based token auth sidesteps CSRF."
    }
   ]
  },
  {
   "t": "drill",
   "n": "16",
   "level": "intermediate",
   "q": "Is CORS a security mechanism? What does a safe config look like?",
   "terms": [
    "Answer",
    "not",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "CORS is **not** a server-side protection — it only relaxes the browser's same-origin policy to say which *origins* may read responses. It does nothing for non-browser clients and isn't auth. A safe config lists explicit origins and never combines `\"*\"` with credentials:"
    },
    {
     "t": "code",
     "lang": "python",
     "code": "app.add_middleware(CORSMiddleware,\n    allow_origins=[\"https://myapp.com\"],   # not [\"*\"] with allow_credentials=True\n    allow_credentials=True)",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** CORS controls which browser origins can read responses — it's not authentication, and wildcard-with-credentials is unsafe/invalid."
    }
   ]
  },
  {
   "t": "drill",
   "n": "17",
   "level": "intermediate",
   "q": "Where should secrets live, and what do you do if one is committed to git?",
   "terms": [
    "Answer",
    "rotate it immediately",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "Secrets belong in **environment variables / a secret manager** (AWS Secrets Manager, Vault), never in code. Keep a `.env.example` with blank values; `.gitignore` the real `.env`. Validate required secrets at startup (Pydantic `BaseSettings` + `SecretStr` so they don't print in logs)."
    },
    {
     "t": "p",
     "text": "If a secret was committed: **rotate it immediately** (assume it's already scraped), *then* purge it from history (`git filter-repo`/BFG) and force-push. Deleting the file alone is not enough — it's still in history."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Secrets from env/vault, never committed; if leaked, rotate first, then scrub history."
    }
   ]
  },
  {
   "t": "drill",
   "n": "18",
   "level": "advanced",
   "q": "How do you authenticate one backend service to another?",
   "terms": [
    "Answer",
    "HMAC-signed requests",
    "OAuth2 client credentials",
    "mTLS",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "Options, roughly increasing in strength: - **API keys (stored hashed, compared in constant time)** — simplest; rotate regularly. - **HMAC-signed requests** — proves integrity + authenticity; add a timestamp/nonce to stop replay (used by webhooks). - **OAuth2 client credentials** — standard short-lived tokens for microservices. - **mTLS** — both sides present certificates; strong zero-trust option."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** For service-to-service, prefer HMAC signing or OAuth2 client credentials (or mTLS) over a static shared key — and always compare secrets in constant time."
    }
   ]
  },
  {
   "t": "drill",
   "n": "19",
   "level": "advanced",
   "q": "Name the JWT validation checks you must perform on every request.",
   "terms": [
    "Answer",
    "Signature",
    "exp",
    "iss / aud",
    "Required claims present",
    "jti not in the denylist"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ol",
     "items": [
      "**Signature:** with an explicit `algorithms=[...]` allow-list (defeats `alg=none`/confusion).",
      "**`exp`:** reject expired tokens (and `nbf`/`iat` if present).",
      "**`iss` / `aud`:** confirm the token was issued by you and intended for your service.",
      "**Required claims present** (e.g. `sub`) and the user still exists/active.",
      "(If revocable) **`jti` not in the denylist**."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Verify signature with a pinned algorithm plus `exp`, `iss`, `aud`, and required claims — a valid signature alone is not enough."
    }
   ]
  },
  {
   "t": "drill",
   "n": "20",
   "level": "intermediate",
   "q": "What are the headline security misconfigurations to avoid in a Python web app?",
   "terms": [
    "Answer",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "`debug=True` / verbose stack traces exposed to clients in production.",
      "Permissive CORS (`\"*\"` + credentials) or wide-open security groups.",
      "Default/weak credentials and missing rate limiting on auth endpoints.",
      "Returning ORM models directly (leaking internal fields) instead of a response schema.",
      "Missing security headers (HSTS, CSP, X-Frame-Options) and serving over plain HTTP."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Ship with `debug=False`, generic errors, locked-down CORS, rate limiting, response schemas, and security headers — misconfiguration is OWASP A05:2021, and moved up to A02 in the 2025 list."
    }
   ]
  },
  {
   "t": "drill",
   "n": "21",
   "level": "intermediate",
   "q": "What security tooling would you put in CI?",
   "terms": [
    "Answer",
    "bandit",
    "pip-audit",
    "safety",
    "Dependabot/Renovate",
    "detect-secrets"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**bandit** (or `ruff --select S`) — SAST that flags `eval`, `shell=True`, weak hashes, hard-coded passwords.",
      "**pip-audit** / **safety:** scan dependencies for known CVEs; **Dependabot/Renovate** for auto-upgrade PRs.",
      "**detect-secrets** / **gitleaks:** secret scanning, ideally also as a pre-commit hook."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Layer SAST (bandit), dependency scanning (pip-audit), and secret scanning (detect-secrets) across pre-commit and CI."
    },
    {
     "t": "hr"
    },
    {
     "t": "p",
     "text": "**Revision tip:** the whole topic reduces to three questions at every trust boundary — *who are you?* (hash passwords, validate tokens), *what may you do?* (per-object authz), and *is this input safe?* (parameterise, allow-list, never deserialise untrusted data) — with secrets kept out of code and crypto left to vetted libraries."
    }
   ]
  }
 ],
 "takeaways": []
});
