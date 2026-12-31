import os
import json
import re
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
        try:
            response = httpx.post("https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": "Bearer " + key},
                json={"model": model, "temperature": 0, "max_tokens": 1200,
                      "messages": [{"role": "system", "content": "Write at most 100 words in plain text, using only the supplied fictional evidence. Include at least one exact ASCII citation such as [FG-02] only if supplied. Do not invent facts or policies. Suggest checks; never decide fraud or approve a case."},
                                   {"role": "user", "content": text}]}, timeout=15)
            response.raise_for_status()
            choice = response.json()["choices"][0]
            draft = choice["message"]["content"]
            # Do not surface incomplete, oversized or unsupported-citation drafts.
            if choice.get("finish_reason") == "stop" and isinstance(draft, str) and 0 < len(draft.strip()) <= 2000:
                citations = set(re.findall(r"FG-\d+", draft))
                supplied = {p["id"] for p in s["sources"]}
                if citations and citations <= supplied:
                    text += "\nUnverified LLM draft: " + draft.strip()
                    mode = "groq_draft"
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
            mode = "extractive_fallback"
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
