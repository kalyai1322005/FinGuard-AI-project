# FinGuard AI interview notes

## A short introduction to practise

“My project detects unusual patterns in fictional payments. I trained a logistic regression model and built a dashboard where an analyst can see the reasons for an alert. A reviewer makes the final decision. I tested what happens when a user tries to skip a step or when two people try to update the same case.”

Only claim the parts you can explain and demonstrate. If asked about AI coding assistance, describe how you used it and which tests you verified.

## Five questions

**What is the difference between fraud monitoring and an AML review?**

A single payment can look unusual because of its amount or a new device. A wider review looks at activity across payments. In my demo, I inspect groups of payments in a 24-hour window. An alert is a reason to investigate.

**Why logistic regression?**

It gives a simple baseline that runs on a laptop. I can inspect the learned weights and show how a threshold changes which events get flagged.

**How good is it?**

The model raised 192 alerts on 1,500 fictional test payments. Of those alerts, 141 matched the generator's unusual label. It missed 58 unusual examples. The data is synthetic, so I cannot claim the same results in a bank.

**How do you prevent an analyst from approving their own work?**

The local API checks the session role. An analyst session can submit a case but cannot close it. Anyone with access to the local console can open both roles. An actual organisation would need separate authenticated identities and controls preventing self-approval.

**What would you improve next?**

I would calculate the velocity features from time-ordered events, add independent identities, store protected audit records and evaluate on representative data with a later time period reserved for testing.

## Small coding exercise

Open public/engine.mjs and find the threshold constant. Before changing any code, try 60 on the Model performance slider. Write down the false alarms and missed events at 40 and 60. Explain which queue would require more reviewer time and why.
