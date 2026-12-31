import os
import json
import re
import logging
from pathlib import Path
from typing import TypedDict
import httpx
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from langgraph.graph import StateGraph, START, END

POLICIES = json.loads(Path(__file__).with_name("policies.json").read_text(encoding="utf-8"))
vectorizer = TfidfVectorizer(ngram_range=(1, 2))
index = vectorizer.fit_transform([p["text"] for p in POLICIES])

class Transaction(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: int = Field(gt=0)
    risk: int = Field(ge=0, le=100)
    amount: float = Field(gt=0, le=1e12)
    usual: float = Field(gt=0, le=1e12)
    device: bool
    payee: bool
    away: bool
    failed: int = Field(ge=0, le=100)
    velocity: int = Field(ge=0, le=100)
    kyc_due: bool = False

class State(TypedDict, total=False):
    transaction: dict
    signals: list[str]
    sources: list[dict]
    report: str
    mode: str
    trace: list[str]
    human_review: bool

def analyze(s: State):
    t = s["transaction"]
    flags = [label for condition, label in [
        (t["device"], "new device"), (t["failed"] > 0, "failed sign-ins"),
        (t["payee"], "new recipient"), (t["amount"] >= 2*t["usual"], "unusual amount"),
        (t["away"], "unusual location"), (t["velocity"] >= 4, "rapid payments"),
        (t["kyc_due"], "KYC review due")] if condition]
    return {"signals": flags or ["routine payment"], "trace": ["analyze"]}

def retrieve(s: State):
    scores = cosine_similarity(vectorizer.transform([" ".join(s["signals"])]), index)[0]
    ids = sorted(range(len(scores)), key=lambda i: -scores[i])
    return {"sources": [POLICIES[i] for i in ids[:4] if scores[i] > 0],
            "trace": s["trace"] + ["retrieve"]}

def evidence(s: State):
    return {"human_review": True, "trace": s["trace"] + ["evidence"]}

def report(s: State):
    text = "Observed: " + ", ".join(s["signals"]) + ". Model risk: " + str(s["transaction"]["risk"]) + "/100. "
    text += " ".join("[" + p["id"] + "] " + p["text"] for p in s["sources"])
    mode = "extractive"
    key = os.getenv("GROQ_API_KEY")
    model = os.getenv("GROQ_MODEL") or "openai/gpt-oss-120b"
    if key:
        mode = "extractive_fallback"
        reason = "Groq returned an invalid response."
        payload = {
            "model": model,
            "temperature": 0,
            "max_completion_tokens": 2048,
            "messages": [
                {"role": "system", "content": "Write 2 or 3 brief plain-text review recommendations, at most 80 words. Use only supplied fictional evidence. Cite supplied policy IDs in brackets, e.g. [FG-02]. Do not invent facts or policies, determine fraud, or approve a case."},
                {"role": "user", "content": text},
            ],
        }
        # GPT-OSS spends part of its completion budget on reasoning.
        if model in {"openai/gpt-oss-120b", "openai/gpt-oss-20b"}:
            payload["reasoning_effort"] = "low"
        try:
            response = httpx.post("https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": "Bearer " + key},
                json=payload, timeout=20)
            response.raise_for_status()
            choice = response.json()["choices"][0]
            draft = choice["message"]["content"]
            # Normalize typographic hyphens in policy IDs only. Do not relax
            # the requirement that every referenced policy was retrieved.
            if isinstance(draft, str):
                draft = re.sub(r"(?<=FG)[\u2010-\u2015\u2212](?=[0-9])", "-", draft).strip()
            if choice.get("finish_reason") != "stop":
                reason = "Groq did not finish its draft; incomplete output was discarded."
            elif not isinstance(draft, str) or not 0 < len(draft) <= 2000:
                reason = "Groq returned an empty or oversized draft."
            else:
                citations = set(re.findall(r"FG-[0-9]+", draft))
                supplied = {p["id"] for p in s["sources"]}
                if citations and citations <= supplied:
                    text += "\nUnverified LLM draft: " + draft
                    mode = "groq_draft"
                else:
                    reason = "Groq draft did not contain valid retrieved policy citations."
        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code
            if status in (401, 403):
                reason = "Groq rejected authentication or access (HTTP " + str(status) + ")."
            elif status == 429:
                reason = "Groq rate or quota limit reached (HTTP 429)."
            elif status in (400, 404, 422):
                reason = "Groq rejected the model or request (HTTP " + str(status) + ")."
            else:
                reason = "Groq service returned HTTP " + str(status) + "."
        except httpx.TimeoutException:
            reason = "Groq request timed out."
        except httpx.HTTPError:
            reason = "Could not connect to Groq."
        except (KeyError, IndexError, TypeError, ValueError, AttributeError):
            reason = "Groq returned an invalid response."
        if mode == "extractive_fallback":
            # Only fixed diagnostics/status codes: never log API credentials,
            # provider response bodies, prompts, or internal model reasoning.
            logging.getLogger("uvicorn.error").warning("Groq draft unavailable: %s", reason)
            text += "\nGroq status: " + reason
    return {"report": text + "\nHuman review required. Risk is not proof of fraud.",
            "mode": mode, "trace": s["trace"] + ["report"]}

def abstain(s: State):
    return {"report": "No relevant fictional policy retrieved. Human review required.",
            "mode": "abstain", "trace": s["trace"] + ["abstain"]}

g = StateGraph(State)
for name, fn in [("analyze", analyze), ("retrieve", retrieve), ("evidence", evidence), ("report", report), ("abstain", abstain)]:
    g.add_node(name, fn)
g.add_edge(START, "analyze")
g.add_edge("analyze", "retrieve")
g.add_edge("retrieve", "evidence")
g.add_conditional_edges("evidence", lambda s: "report" if s["sources"] else "abstain", {"report":"report","abstain":"abstain"})
g.add_edge("report", END)
g.add_edge("abstain", END)
graph = g.compile()
app = FastAPI(title="FinGuard fictional investigation agent")

@app.get("/health")
def health():
    return {"status": "ok", "synthetic_only": True}

@app.post("/investigate")
def investigate(transaction: Transaction):
    result = graph.invoke({"transaction": transaction.model_dump()})
    return {k: result[k] for k in ("signals", "sources", "report", "mode", "trace", "human_review")}
