# FinGuard AI — production-readiness roadmap

> Status: **Educational prototype; not approved for real banking use.**
>
> The GitHub Pages build is a standalone browser simulation and is **never** a production API or banking backend. Only synthetic data may be used until independent security, privacy, model-risk and compliance approvals are complete.

## What already exists in V1

- Local Node.js HTTP service bound to `127.0.0.1` and SQLite persistence.
- Single-use, short-lived role login links, server-managed sessions and role checks.
- Synthetic transactions, logistic regression risk scores and analyst/reviewer transitions.
- Transactional audit appends and a local SHA-256 digest chain.
- A browser-only standalone demo, separately hosted through GitHub Pages.

These controls are teaching examples, **not sufficient** for internet-exposed banking software.

## Release gates (all required before any real customer data)

| Gate | Required implementation / evidence | Status |
| --- | --- | --- |
| Architecture and scope | Approved threat model, data flows, abuse cases, documented system ownership | Not started |
| Identity | Independent identity provider, MFA, least-privilege RBAC, reviewer separation, session rotation and revocation | Not started |
| Transport | HTTPS/TLS termination, secure cookies or robust bearer-token design, anti-CSRF where relevant, security headers, trusted proxy review | Not started |
| Data protection | Encryption at rest, key management, secret vault, field minimization, retention/deletion, privacy impact assessment | Not started |
| Data isolation | Per-tenant and per-user authorization, transaction-level access policies, sensitive-data access logging | Not started |
| Persistence | Managed transactional database, encrypted backups, restore exercises, migration/rollback strategy | Not started |
| Fraud model | Independent validation with authorized representative data; calibration, drift, bias/fairness and false-positive review; human approval | Not started |
| Security validation | SAST, dependency and secret scanning, DAST, abuse tests, penetration test, remediation evidence | Not started |
| Reliability | Health checks, monitoring, metrics, alerting, SLOs, rate limits, load tests, incident runbooks and disaster recovery | Not started |
| Audit and governance | Protected immutable/append-only external logs, signed timestamps, retention, dual control and external review | Not started |
| Compliance | Assessment against applicable RBI requirements, Indian privacy law and other applicable obligations by qualified specialists | Not started |
| Deployment | Separate dev/staging/prod, CI/CD approvals, infrastructure as code, rollback, SBOM and change management | Not started |

## Immediate engineering work (safe with synthetic data)

1. Add regression tests for token reuse, unauthorized access, role restrictions, untrusted origins, headers and request size limits.
2. Ensure all tests run on every push and pull request.
3. Add a documented threat model and explicit deployment boundaries.
4. Design the next authentication and storage architecture **before** enabling remote network access.
5. Add observability, encrypted storage and deployment controls behind a staging environment, then test.
6. Perform independent security and model validation before claiming production readiness.

## Do not do

- Do not expose `server.mjs` directly to the public internet or bind it to `0.0.0.0` as a quick deployment shortcut.
- Do not insert real cardholder/customer data into the demo or local SQLite database.
- Do not paste Groq or other API keys into frontend files, README, screenshots or browser-only deployments.
- Do not describe the digest chain as tamper-proof or the synthetic-data evaluation as real-world fraud accuracy.

## V2 direction

Optionally add an evidence-grounded LangGraph/RAG investigation workflow, but keep the LLM behind a server-side trust boundary, require human sign-off, measure unsupported claims, and never allow automated money movement. LLM integration itself does **not** satisfy any banking production release gate.
