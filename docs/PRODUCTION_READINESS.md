# FinGuard AI — Security and Production Readiness Plan

**Current scope:** educational, local-only investigation lab with fictional customers and synthetic payments. **Not authorised to process real customer data or payments.** The GitHub Pages version is a standalone, nonpersistent browser demo.

## Security model: what exists today

The Node.js local application has:
- loopback-only listener and host/origin checks;
- one-use five-minute login codes and 30-minute in-memory sessions;
- separate analyst/reviewer permissions checked on the server;
- per-session request limiting and a 4 KB JSON request-body limit;
- case-state transitions, required KYC acknowledgement and optimistic versions;
- SQLite transactions around changes and audit recording;
- a chained SHA-256 audit log with append-only database triggers;
- CSP, no-store, no-referrer and no-sniff response headers.

These are *prototype safeguards*, **not** proof of security or compliance. In particular, the console operator can mint both roles and a person with database file access can replace the audit history.

## Threats and required controls

| Threat | Existing limitation | Before any real-data pilot |
| --- | --- | --- |
| Unauthorised access | Console-issued role links; no identities or MFA | Independent identity provider, MFA, strong account lifecycle, least-privilege access |
| Stolen session | Memory-only bearer tokens | HTTPS, secure HttpOnly cookies or equivalent protected token handling, session rotation, CSRF strategy, explicit logout and monitoring |
| Data disclosure | Unencrypted local SQLite | Encryption in transit/at rest, managed keys, secrets manager, minimisation, access logging and retention/deletion policies |
| Tampering | Hash chain stored next to mutable database | Externally protected append-only audit storage, signed checkpoints and independent verification |
| Incorrect risk decision | Model trained and evaluated on synthetic generator | Real-world representative validation, calibration, fairness and drift tests, expert review and override processes |
| Service outage / data loss | Single local process and local database | Reliable managed persistence, tested backup/restore, service monitoring, recovery objectives and incident response |
| Software vulnerabilities | Small integration test suite | Dependency, code and secret scans; fuzz/property tests; penetration test; threat modelling and review |
| Regulatory misuse | Fake KYC and no external verification | Qualified legal/compliance review of applicable banking, privacy, payments and AML rules |

## Engineering stages

### Stage A — safer prototype (current upgrade)
1. Document risks and limitations honestly.
2. Add security regression tests to CI.
3. Keep credentials out of git and browser bundles.
4. Require changes to pass tests before merging.

### Stage B — production-style sandbox (future)
1. Separate frontend/API; run on HTTPS with an independent identity provider and MFA.
2. Use a managed encrypted database with migrations, least-privilege users and automated backups.
3. Introduce structured server logs, request IDs, observability, alerts and restore drills.
4. Add authenticated analyst/reviewer identities, authorization matrix and complete integration tests.
5. Add secure configuration, vulnerability scanning, CI/CD release approvals and deployment rollback.
6. Validate fraud model performance with carefully permissioned, representative non-public data *only after approved data governance is in place*.
7. Add LangGraph, RAG and optional LLM as decision support; require grounded citations, model evaluation and human approval.

### Stage C — independent assessment (future)
Security and architecture review, penetration testing, disaster recovery exercise, privacy assessment, model risk governance and applicable regulatory/compliance review. No claim of “bank-ready” is appropriate before those gates.

## Non-goals

This repository will **not** connect to a real payment gateway, request real bank credentials, store actual KYC documents or auto-block financial transactions as part of its educational demos.

## Safe development workflow

Work on a feature branch, run `node --test test/*.test.mjs` (or `npm test` once CI is updated), review test results, then merge. Never commit `.env`, API keys or a local SQLite database.

For production architecture details, consult a qualified security engineer and the institution's compliance and model-risk teams.
