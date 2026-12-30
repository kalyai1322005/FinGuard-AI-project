# FinGuard AI — Fictional Account Login (Prototype)

**Educational local application only.** All customers, payments, transactions and demo users are fictional. Never enter real customer, banking, KYC or payment information.

## What this upgrade does

- Adds two separate fictional accounts: `analyst.demo` and `reviewer.demo`.
- Generates a unique strong random password for each account on the first launch.
- Prints the generated passwords **once** to the local server terminal. Do not screenshot, publish or paste the credentials into any chat.
- Stores only a randomly salted `scrypt` password digest in local SQLite, rather than storing passwords in plaintext.
- Validates logins on the Node.js backend; uses the existing 30-minute bearer-token sessions and server-enforced Analyst/Reviewer actions.
- Rejects invalid passwords and temporarily locks an account after five failures.
- Adds an account sign-in audit event without logging the password.
- Supports a local-console password reset without deleting the fictional transaction history.

## Run on your computer

1. In your VS Code project, stop the old server by typing `Q` in the server terminal. After updating to this branch, run `npm test`, then `node server.mjs`.
2. The first startup prints two generated fictional passwords. Keep them private. Existing local synthetic payments are not removed.
3. Open `http://127.0.0.1:4781/` in your browser.
4. Enter `analyst.demo` and its generated password to simulate a payment and submit a review.
5. Sign out, open a separate browser tab and sign in as `reviewer.demo` to review the case.
6. If you lose the generated passwords, return to the running **local terminal**, type `P` and press Enter. The server generates new passwords, invalidates previous sessions and prints new fictional credentials. Never paste passwords into GitHub, screenshots or chat.
7. Type `Q` and press Enter to stop the server.

## What this is NOT

- The GitHub Pages static demo does not use this login system; it continues to switch *simulated* roles inside the browser.
- Password login plus salted hashes is not a production identity provider.
- This system does not implement MFA, HTTPS, encrypted database storage, multi-user provisioning, password recovery by email, central monitoring, or independent identity assurance.
- The database is local and unencrypted. Do not use it for real data.
- Credentials printed locally are intentionally a **demo bootstrap**, not an acceptable production credential-distribution process.
- Console ownership remains privileged, because it allows local demo password reset.

The next authentication milestone would be independent users and a real identity provider with MFA, protected sessions and account lifecycle controls, developed behind an HTTPS-only environment after a security review.

Run `npm test` to execute functional and security tests.
