"""Launch the local investigation service without writing API keys to disk."""
import getpass
import os

import uvicorn


def main():
    key = os.getenv("GROQ_API_KEY", "").strip()
    if not key:
        key = getpass.getpass("Groq API key (Enter for offline policy reports): ").strip()
    if key and not key.startswith("gsk_"):
        print("Key prefix not recognized. Starting in offline policy mode.")
        key = ""
    if key:
        os.environ["GROQ_API_KEY"] = key
        os.environ.setdefault("GROQ_MODEL", "openai/gpt-oss-120b")
        print("Optional Groq drafts enabled. Only fictional evidence is sent.")
    else:
        os.environ.pop("GROQ_API_KEY", None)
        print("Offline policy reports enabled. No external request.")
    uvicorn.run("agent.app:app", host="127.0.0.1", port=8000)


if __name__ == "__main__":
    main()
