
# FinGuard AI


**[🌐 Open the Live FinGuard AI Demo](https://kalyai1322005.github.io/FinGuard-AI-project/FinGuard-Demo.html)**  
*Standalone browser demo using synthetic data. Changes reset on reload; the Node.js/SQLite application runs locally.*

### Intelligent Payment Risk Monitoring & Investigation Platform

FinGuard AI is a local financial risk monitoring and payment investigation platform designed to demonstrate machine learning, transaction monitoring, KYC review, human-in-the-loop decision-making, and audit tracking.

The application uses fictional customers and synthetic transactions to demonstrate financial investigation workflows.

No paid APIs or live banking integrations are required. The optional local V3 agent uses LangGraph, fictional policy retrieval and an optional Groq LLM draft.

**[Run the V3 AI Investigation Assistant (setup, architecture and limitations)](docs/AGENTIC_V3.md)**

## Key Features

- Interactive financial risk dashboard
- Simulated payment transactions
- Machine learning-based risk scoring
- Low, medium, and high-risk classification
- Suspicious transaction alerts
- Customer profiles and transaction history
- KYC evidence review
- Analyst and reviewer workflows
- Human-in-the-loop decision-making
- Investigation assistance
- Model performance evaluation
- Precision and recall analysis
- SHA-256 audit hash chain
- SQLite database persistence
- PDF investigation reports through browser printing
- Automated testing with GitHub Actions
- Responsive user interface

## Technology Stack

| Component | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js 24 LTS |
| Machine Learning | Logistic Regression |
| Database | SQLite |
| API | HTTP REST-style endpoints |
| Security | Session tokens and role-based permissions |
| Audit Integrity | SHA-256 Hash Chain |
| Testing | Node.js Test Runner |
| CI | GitHub Actions |
| Development | Visual Studio Code |

## System Workflow

```mermaid
flowchart TD
    A[Simulated Transaction] --> B[Feature Extraction]
    B --> C[Machine Learning Risk Model]
    C --> D{Risk Classification}
    D -->|Low Risk| E[Monitor Transaction]
    D -->|Medium or High Risk| F[Generate Alert]
    F --> G[Investigation Assistant]
    G --> H[Analyst and KYC Review]
    H --> I[Submit for Review]
    I --> J[Human Reviewer]
    J --> K[Escalate]
    J --> L[Close]
    J --> M[Return to Analyst]
    M --> H
    K --> N[Audit Trail]
    L --> N
    N --> O[Investigation Report]
```

## Application Modules

### 1. Risk Overview

Displays transaction counts, payment volume, alerts, high-risk payments, transaction activity, and risk distribution.

### 2. Transactions

Displays simulated payments with customer details, transaction IDs, payment methods, amounts, risk scores, and investigation status.

### 3. Alerts and Cases

Allows analysts to investigate suspicious payments and submit cases to a reviewer.

Reviewers can:

- Escalate a case
- Close a case
- Return a case for further investigation

### 4. Customers

Displays fictional customer profiles, KYC snapshots, payment history, and unusual account activity.

### 5. Investigation Assistant

Uses observed transaction features and predefined investigation prompts to explain suspicious activity.

Risk indicators include:

- Unusual payment amount
- New device
- New recipient
- Frequent recent payments
- Failed sign-in attempts
- Unusual location

The assistant supports human investigation. It does not independently establish fraud.

### 6. Model Performance

Provides evaluation metrics, learned model weights, and an interactive threshold control for exploring false alarms and missed events.

### 7. Audit Trail

Records analyst and reviewer actions with timestamps, transaction IDs, and SHA-256 digests.

### 8. Investigation Reports

Allows users to print or save case information as a PDF using a supported browser.

## Installation and Setup

### Prerequisites

- Node.js 24 LTS
- Git
- Modern web browser
- Visual Studio Code (optional)

Download Node.js:

https://nodejs.org/

### Clone the Repository

```bash
git clone https://github.com/kalyai1322005/FinGuard-AI-project.git
cd FinGuard-AI-project
```

### Run the Application

```bash
node server.mjs
```

The application runs locally on:

```text
http://127.0.0.1:4781/
```

Open the local address above and sign in with the fictional analyst account. On the first launch, the terminal shows generated credentials; press P to reset them if needed.

Keep the terminal running while using the application.

No npm installation or Python virtual environment is required for the base dashboard. For the V3 AI assistant, start the separate Python service using the [V3 instructions](docs/AGENTIC_V3.md).

### Windows Alternative

Double-click:

```text
Start-FinGuard.cmd
```

### Console Controls

| Command | Action |
| --- | --- |
| P | Reset fictional analyst and reviewer passwords |
| Q | Stop the application |

Sessions last 30 minutes. Keep fictional passwords private.

## Demonstration Guide

1. Open the analyst session.
2. Navigate to Overview.
3. Select Simulate and choose Unusual transfer.
4. Open the generated high-risk transaction.
5. Review the transaction evidence and customer KYC snapshot.
6. Enter an investigation note.
7. Submit the case for review.
8. Enter R in the terminal to open a reviewer session.
9. Navigate to Alerts and Cases.
10. Filter cases by Pending review.
11. Open the submitted transaction.
12. Escalate, Close, or Return the case.
13. Verify the recorded actions in Audit Trail.
14. Print or save the investigation report.

Use the refresh button to view changes made in another session.

The simulator can also generate up to 20 payments at three-second intervals while the page is active.

## Machine Learning Model

FinGuard AI uses binary logistic regression to identify unusual payment activity.

### Dataset

| Dataset Component | Count |
| --- | ---: |
| Fictional customers | 32 |
| Initial simulated transactions | 1,717 |
| Synthetic training examples | 5,000 |
| Separate synthetic testing examples | 1,500 |
| Training passes | 48 |

The model is trained using stochastic gradient descent.

### Input Features

- Log payment-to-usual-amount ratio
- New device indicator
- New recipient indicator
- Log of one plus recent payment count
- Half the failed sign-in count
- Unusual location indicator

Customer names, home cities, and KYC status are excluded from model inputs.

The rounded sigmoid output is displayed as a risk score from 0 to 100. It is not a calibrated probability of fraud or criminal activity.

### Risk Classification

| Risk Score | Classification | Action |
| --- | --- | --- |
| 0–39 | Low | Monitor |
| 40–79 | Medium | Generate alert |
| 80–100 | High | Prioritise investigation |

These thresholds are educational design choices, not regulatory requirements.

## Model Evaluation

The following results were reported on 1,500 held-out synthetic transactions at an alert threshold of 40.

| Metric | Result |
| --- | ---: |
| Precision | 73.4% |
| Recall | 70.9% |
| Accuracy | 92.7% |
| F1 Score | 72.1% |
| Correct alerts | 141 |
| False alarms | 51 |
| Missed unusual events | 58 |
| Correctly unflagged payments | 1,250 |

### Confusion Matrix

| Prediction | Labelled Unusual | Labelled Routine |
| --- | ---: | ---: |
| Alert | 141 | 51 |
| No Alert | 58 | 1,250 |

These results describe performance on synthetic data generated by the application. They do not establish performance on real financial transactions.

The evaluation threshold slider affects only the test dataset and does not change the actual workspace alert threshold.

## Account Pattern Monitoring

The application also examines groups of payments within a period shorter than 24 hours.

The educational account-pattern rule identifies at least three payments whose combined value reaches 25 times the customer's usual payment, within the previous 14 days.

This rule demonstrates why related transactions may require investigation even when individual risk scores are low.

It is not a legal reporting threshold and does not generate regulatory reports.

## Human-in-the-Loop Workflow

FinGuard AI separates automated risk assessment from human decision-making.

### Analyst Responsibilities

- Review transaction evidence
- Examine the KYC snapshot
- Document investigation findings
- Submit suspicious cases for review

### Reviewer Responsibilities

- Review analyst findings
- Evaluate available evidence
- Escalate, close, or return cases
- Record decision reasons

A high risk score alone does not establish fraud.

## Project Structure

```text
FinGuard/
│
├── .github/
│   └── workflows/
│       └── check.yml
│
├── public/
│   ├── app.mjs
│   ├── engine.mjs
│   ├── index.html
│   └── style.css
│
├── test/
│   └── lab.test.mjs
│
├── data/
│   └── finguard.sqlite
│
├── .gitignore
├── build-demo.mjs
├── FinGuard-Demo.html
├── INTERVIEW.md
├── package.json
├── README.md
├── server.mjs
└── Start-FinGuard.cmd
```

The local database and generated demo HTML may be excluded from Git tracking. They are runtime or generated artifacts.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | /api/account-login | Sign in with a fictional account |
| POST | /api/login | Exchange a one-use login code for a session token (test/legacy flow) |
| POST | /api/investigate-ai | Request a read-only investigation of a stored synthetic transaction |
| POST | /api/state | Retrieve workspace data |
| POST | /api/simulate | Generate simulated transactions |
| POST | /api/case | Perform authorised case updates |
| POST | /api/logout | Revoke the current session |

Protected requests require a valid server-side session.

## Security Features

- Expiring single-use login codes
- Random session tokens
- Server-side session validation
- Role-based permissions
- Case transition validation
- Case version checks
- Request size restrictions
- Origin and host validation
- Static file path restrictions
- Escaped free-text notes
- SQLite transactions
- SHA-256 audit hash chaining

The audit chain helps detect certain modifications to stored audit entries. It is not tamper-proof against someone with full database access.

The console operator can obtain both analyst and reviewer roles. Therefore, this local implementation demonstrates role separation but does not establish independent user identities.

## Automated Testing

Run:

```bash
npm test
python -m pytest -q agent
```

Install the agent requirements before running Python tests. The test suite covers model behaviour, case review workflows, API operations, and database persistence.

If loopback networking is restricted, use PowerShell:

```powershell
$env:FG_IN_PROCESS='1'
node --test test/lab.test.mjs
Remove-Item Env:FG_IN_PROCESS
```

## Build Standalone Demo

```bash
node build-demo.mjs
```

Open the generated file:

```text
FinGuard-Demo.html
```

The standalone demo supports simulated role switching but does not provide persistent storage or server-side access control.

## Continuous Integration

The GitHub Actions workflow is configured to run automated tests and rebuild the standalone demonstration when code is pushed or a pull request is created.

## Design Decisions

- Logistic regression was selected for simplicity and interpretability.
- Synthetic data avoids exposing real customer information.
- SQLite supports lightweight local persistence.
- Human review prevents automated risk scores from becoming final fraud decisions.
- Audit hash chaining demonstrates investigation accountability.
- Local execution avoids external API dependencies.

## Known Limitations

- Uses fictional customers and synthetic payments only.
- Model performance has not been validated on real banking data.
- False alarms and missed unusual events remain.
- The base investigation assistant uses predefined prompts. The optional V3 agent retrieves five fictional policies and may generate an unverified LLM draft. It cannot make decisions.
- KYC information is simulated, not independently verified.
- SQLite storage is unencrypted.
- No real banking or payment gateway integration.
- No production identity management or independent reviewer authentication.
- Intended for small local datasets.

Never enter real customer information or real banking credentials. Enter your optional Groq API key only in the private local Python prompt, not the dashboard, GitHub, or chat.

## Future Enhancements

- Agent evaluation and retrieval evaluation
- PostgreSQL database support
- Independent authentication and MFA
- Docker deployment
- Model monitoring and independent validation
- Encrypted storage and protected audit logging

These are proposed enhancements and are not claimed as implemented features.

## Disclaimer

FinGuard AI is an educational portfolio project demonstrating financial risk monitoring and investigation concepts.

It is not a banking service, production fraud detection system, KYC verification service, or regulatory compliance product.

The application cannot send or block real payments.

## Author

**Bingumalla Kalyani**

B.Tech - Computer Science and Engineering

- GitHub: https://github.com/kalyai1322005
- LinkedIn: https://linkedin.com/in/kalyani-bingumalla-68a15126

---

FinGuard AI | Machine Learning | Financial Risk Monitoring | Human-in-the-Loop Investigation
## Application Screenshots

These screenshots show a local simulation using fictional payment data.

### Risk Overview
![FinGuard AI risk overview](screenshots/01-risk-overview.png)

### Alerts and Cases
![FinGuard AI alerts and cases](screenshots/02-alerts-and-cases.png)

### Audit Trail
![FinGuard AI audit trail](screenshots/03-audit-trail.png)

