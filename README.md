# PhishGuard for Jira Service Management

PhishGuard checks every link in a service request and tells the agent, and the customer, which ones look like phishing. It runs a BiLSTM-Transformer model **inside the Forge app**: link text never leaves Atlassian, there is no server to host, and nothing needs to be configured to start.

Built for the Atlassian Codegeist 2026 hackathon.

## What it does

| Where | What you get |
| --- | --- |
| Request in the agent view | A **PhishGuard link check** panel: a verdict and a reason for each link |
| Request on the customer portal | The same check for the customer (internal comments are never scanned for this view) |
| Automatically, on create / comment / description edit | An internal comment listing the dangerous links, the label `phishguard-flagged`, and a searchable request property |
| Jira administration → PhishGuard | Overview of scans, allow list and block list, automation switches, and a box to test any pasted message |
| Rovo agent **PhishGuard** | Ask "check the links in this request" or paste an email and get a plain-language answer |

Flagged links are always displayed defanged (`hxxp://evil[.]example[.]com`) so they cannot be opened by accident, and links are only ever read as text, never visited.

Find flagged requests with JQL:

```
issue.property[phishguard-scan].status = "flagged"
```

## Verdicts

| Verdict | Meaning |
| --- | --- |
| Likely phishing | The link has a path and the model score is above the threshold |
| Suspicious | Look-alike of a well-known brand, punycode host, or a `user@host` trick |
| Blocked / Allowed | The domain is on your block or allow list |
| Unverified | A bare link (`https://example.com`) on an unknown domain. The address alone carries too little signal, so the app asks for another check instead of guessing |
| Looks fine / Safe | Low model score, or a bare link on a well-known domain |

## How it works

1. Links are extracted from the summary, description and comments, including links hidden in rich text and defanged text such as `hxxp` and `[.]`.
2. A rule layer handles the cases a URL model cannot judge (bare links, look-alikes, `user@host`, punycode).
3. Links with a path are scored by a hybrid model: a character-level BiLSTM and a word-level Transformer over the host, path and query tokens, with the site's own name masked so the model learns structure instead of memorising brands.
4. The trained network (1.36 million weights, 5 MB) was ported to plain JavaScript and is checked against the original TensorFlow model on every release: scores agree to better than 1e-6.

Model results on domains never seen in training: 95.9% accuracy, AUC 0.992. Training code, data description and experiments are in the model repository: https://github.com/abhijithvpillai2004/phishing-url-detection

## Install

Use the installation link provided with the submission, choose your Jira Service Management site, and approve the permissions. No other setup is needed. After installing, the panels appear on requests and PhishGuard appears under **Jira settings → Apps**.

Permissions requested: `read:jira-work` (read the request text), `write:jira-work` (add the internal comment, label and property), `storage:app` (store your allow/block lists and counters). The app makes no calls to outside services.

## Limits

- The model reads the link text only. It does not open the page or check domain age, so a new look-alike with a clean address can pass; the unverified verdict exists for that reason.
- Scanning covers up to 20 links per request. Attachments are not scanned yet.
- Treat verdicts as a second opinion for a human, not a replacement for one.

## Develop

```
npm install
npm test            # JavaScript model vs TensorFlow reference scores
forge deploy
forge install --upgrade
```

Layout:

```
manifest.yml            modules, permissions
src/scan.js             scanning, storage, automatic actions
src/resolvers/          calls from the panels and admin page
src/triggers.js         automatic scan on create / comment / edit
src/rovo.js             Rovo agent actions
src/frontend/           panel and admin page (UI Kit)
src/ml/                 tokenizer, model, rules, weights
tools/                  scripts that exported the trained weights from TensorFlow
tests/                  reference cases
```

## Licence

MIT. The popular-domain list in `src/ml/popular.js` was written for this project.
