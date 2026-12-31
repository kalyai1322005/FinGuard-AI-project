import pytest
from fastapi.testclient import TestClient
from agent import app as module

client = TestClient(module.app)
EXAMPLE = {
    "id": 1001, "risk": 95, "amount": 80000, "usual": 5000,
    "device": True, "payee": True, "away": True, "failed": 2,
    "velocity": 6, "kyc_due": True,
}


@pytest.fixture(autouse=True)
def no_live_key(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_MODEL", raising=False)


def test_retrieval_and_trace_without_key():
    result = client.post("/investigate", json=EXAMPLE)
    assert result.status_code == 200, result.text
    data = result.json()
    assert data["mode"] == "extractive"
    assert data["trace"] == ["analyze", "retrieve", "evidence", "report"]
    assert data["human_review"] is True
    assert {p["id"] for p in data["sources"]} == {"FG-02", "FG-03", "FG-04", "FG-05"}
    assert all(p["text"] in data["report"] for p in data["sources"])


def test_routine_retrieval_and_validation():
    low = dict(EXAMPLE, risk=2, amount=5000, device=False, payee=False,
               away=False, failed=0, velocity=0, kyc_due=False)
    result = client.post("/investigate", json=low).json()
    assert result["signals"] == ["routine payment"]
    assert result["sources"][0]["id"] == "FG-01"
    assert client.post("/investigate", json=dict(EXAMPLE, name="Example")).status_code == 422
    assert client.post("/investigate", json=dict(EXAMPLE, risk=101)).status_code == 422
    assert client.post("/investigate", json=dict(EXAMPLE, device="yes")).status_code == 422


@pytest.mark.parametrize("finish,draft,mode", [
    ("stop", "Review sign-in evidence [FG-02].", "groq_draft"),
    ("stop", "Review sign-in evidence [FG‑02].", "groq_draft"),
    ("stop", "Review invented policy [FG‑99].", "extractive_fallback"),
    ("length", "Review sign-in evidence [FG-02].", "extractive_fallback"),
    ("stop", "Review invented policy [FG-99].", "extractive_fallback"),
    ("stop", "No citation.", "extractive_fallback"),
])
def test_draft_validation(monkeypatch, finish, draft, mode):
    monkeypatch.setenv("GROQ_API_KEY", "placeholder-for-mocked-test")
    class Response:
        def raise_for_status(self):
            pass
        def json(self):
            return {"choices": [{"finish_reason": finish, "message": {"content": draft}}]}
    def fake_post(url, **kwargs):
        assert url == "https://api.groq.com/openai/v1/chat/completions"
        assert "FG-02" in kwargs["json"]["messages"][1]["content"]
        assert kwargs["json"]["reasoning_effort"] == "low"
        assert kwargs["json"]["max_completion_tokens"] == 2048
        return Response()
    monkeypatch.setattr(module.httpx, "post", fake_post)
    data = client.post("/investigate", json=EXAMPLE).json()
    assert data["mode"] == mode
    assert ("Unverified LLM draft" in data["report"]) == (mode == "groq_draft")
    assert ("Groq status:" in data["report"]) == (mode == "extractive_fallback")
    if mode == "groq_draft":
        assert "[FG-02]" in data["report"]
    assert data["human_review"] is True


def test_provider_failure_preserves_local_evidence(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "placeholder-for-mocked-test")
    def fail(*args, **kwargs):
        raise module.httpx.ConnectError("unavailable")
    monkeypatch.setattr(module.httpx, "post", fail)
    data = client.post("/investigate", json=EXAMPLE).json()
    assert data["mode"] == "extractive_fallback"
    assert "FG-02" in data["report"]
    assert data["human_review"] is True


@pytest.mark.parametrize("status,diagnostic", [
    (401, "rejected authentication"),
    (429, "rate or quota limit"),
    (400, "rejected the model or request"),
    (503, "service returned HTTP 503"),
])
def test_provider_http_diagnostics(monkeypatch, status, diagnostic):
    monkeypatch.setenv("GROQ_API_KEY", "mock-secret")
    def fail(url, **kwargs):
        return module.httpx.Response(status, request=module.httpx.Request("POST", url),
                                     text="sensitive provider body mock-secret")
    monkeypatch.setattr(module.httpx, "post", fail)
    data = client.post("/investigate", json=EXAMPLE).json()
    assert data["mode"] == "extractive_fallback"
    assert diagnostic in data["report"]
    assert "mock-secret" not in data["report"]
    assert "sensitive provider body" not in data["report"]


def test_provider_timeout_diagnostic(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "placeholder-for-mocked-test")
    def fail(*args, **kwargs):
        raise module.httpx.ReadTimeout("private diagnostic")
    monkeypatch.setattr(module.httpx, "post", fail)
    data = client.post("/investigate", json=EXAMPLE).json()
    assert data["mode"] == "extractive_fallback"
    assert "timed out" in data["report"]
    assert "private diagnostic" not in data["report"]
