# FinGuard AI V3 — local investigation assistant

This upgrade adds a read-only assisted investigation to individual fictional transactions. It is a portfolio lab, not a production bank application.

## Run on Windows (VS Code)

Use Node.js 24 and Python 3.12. From the repository folder, open two terminals.

**Terminal 1 (Python agent):** activate the existing Python virtual environment if necessary.

```powershell
python -m pip install -r agent/requirements.txt
python -m agent.run
```

Press Enter at the hidden API-key prompt for free local policy reports, or paste your own Groq key and press Enter. Input is intentionally hidden. The launcher uses an existing process environment key if set, and never writes the key to a file. Keep this terminal running. Python listens only on 127.0.0.1:8000.

**Terminal 2 (dashboard):**

```powershell
node server.mjs
```

Open http://127.0.0.1:4781/. Sign in with your fictional analyst account (the first launch prints credentials; P in the Node terminal resets them). Select **Simulate → Unusual transfer** or open a transaction from **Alerts & cases**. In the transaction dialog, find **AI Investigation Assistant → Run AI investigation**. Review the report and its sources before entering a separate human decision. The reviewer account can also run investigations.

To stop: Ctrl+C in Terminal 1 and Q + Enter in Terminal 2.

## Architecture

```text
Transaction dialog
    | authenticated POST /api/investigate-ai (transaction ID only)
Node.js + SQLite (reads stored payment; derives fictional KYC flag)
    | local POST /investigate (allowlisted numeric/boolean fields)
FastAPI + LangGraph
    Analyze -> Retrieve -> Evidence -> Report / Abstain
                 |                  |
                 |                  + optional Groq draft
                 + TF-IDF cosine search over 5 fictional policy records
    |
    + observed signals, exact policy references, trace, report, mode
    |
Analyst / reviewer reads the report (human decision stays separate)
```

## Report modes

- **extractive:** local retrieved policies and evidence, no key required.
- **groq_draft:** local report plus an unverified model draft. Only fictional evidence and retrieved policy text go to Groq through the Python service.
- **extractive_fallback:** provider error, incomplete output or citation validation failure; the local evidence remains available.
- **abstain:** no relevant policy was retrieved.

The retrieval index is a local sparse TF-IDF index, not a dense embedding model or a production vector database. This is retrieval-augmented generation only when the optional LLM draft is active; without the LLM it is an extractive retrieval workflow. The citation check detects missing citations and references outside the retrieved set, but does not prove that each LLM claim is supported. The policy corpus is synthetic, not official financial regulation.

Risk scoring remains the existing logistic regression model. The assistant does not alter payment data, case status, notes or the audit log. AI reports are transient, not persisted or audited. Human decisions remain subject to the existing analyst/reviewer workflow. The local Python endpoint is intended only for this trusted local machine, not public exposure. No real bank/customer data or account numbers are used.

## Tests

```powershell
npm test
python -m pytest -q agent
```

CI uses no provider key. Python tests mock provider responses and cover the workflow, retrieval, input validation, draft acceptance/rejection and graceful fallback. Node tests cover authentication, stored-evidence mapping, response validation, rate limiting, session revocation and no case mutation.

The public GitHub Pages demo remains a static preview. It cannot run a local Python agent or call Groq, and it does not display the new AI button.
