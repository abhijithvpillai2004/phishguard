# PhishGuard for Jira Service Management

PhishGuard checks every link in a service request and tells the agent, and the customer, which ones look like phishing. It runs a BiLSTM-Transformer model **inside the Forge app**: link text never leaves Atlassian, there is no server to host, and nothing needs to be configured to start.

Built for the Atlassian Codegeist 2026 hackathon. Category: Apps for Business Teams. Also entered for the Rovo agent, MCP app and Teamwork Graph bonus prizes.

## Install

**Installation link:** [Install PhishGuard](https://developer.atlassian.com/console/install/ce51c337-2ed5-4369-a15a-d59c39f0849c?signature=AYABePmmicSJGcDZhW9BiirBS68AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB8M8EeHEtPmV54aTJ5e7HiAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNFja6gCzyBWtNY5ygIBEIA7Kk9AF%2BpwFXLMqimfsvDBFJzYjsm2N27r%2F80ayoRoCJSz1BRLRwusVSbngUhqMEYDb8xXS1983jsDGiUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGLi4QaRCC%2BKnNDJGUarjZOAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMptUhcP5DD3VD%2FYXvAgEQgDvd4kiZKCjKyvRHyMovjDQI2tpTiydGTHQdeVRrc4SG6RRMwyNWtRtiToYSjZI0xRPVC4m54yx5s8MtxAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAfnjsn9EEnjA%2BEokngv1BXAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxXMpi3vDX0cAPhWS4CARCAOxFVpC59dRkL%2FKZdhyXmglUx966UgSvFFde2TksYRktx1Be5iTVoE2%2F17p6xtKJ82rO%2FNl%2F%2BwAwcHOAuAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEkSqJe24gtpL3dUTorX%2B9z%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKbP0Ood3uzSyvzJP9A3xjPCaJkcvl7RRh7rad3b4e4ABUuTuKs1j2ClOy5lMoT9ehEjSqfNuqcbGfgsxl3ZCZfpz8%3D&product=jira)

1. Open the link and click **Get app**.
2. Choose your Jira Service Management site and click **Install**.
3. That is all: the panels appear on requests, and **PhishGuard** appears under **Jira settings → Apps**.

Try it (do not open the link in the request, it is only text for the test):

1. Open the customer portal and create a request with this description: `Please verify my account here: paypa1-secure-login.com/verify`
2. On the portal, the request shows a **Link safety check** panel: "1 of 1 link(s) look dangerous".
3. In the agent view the request has the **PhishGuard link check** panel, an internal comment listing the defanged link, and the label `phishguard-flagged`.
4. Open **Jira settings → Apps → PhishGuard** to see the overview, allow and block lists, and a box to test any pasted message.

Permissions requested: `read:jira-work` and `write:jira-work` (read the request text, add the internal comment, label and property), `storage:app` (allow/block lists, counters), and the Jira object scopes (`read:object:jira`, `write:object:jira`, `delete:object:jira`) used by the Teamwork Graph connector. The app makes no calls to outside services and is eligible for **Runs on Atlassian**.

## What it does

| Where | What you get |
| --- | --- |
| Request in the agent view | A **PhishGuard link check** panel: a verdict and a reason for each link |
| Request on the customer portal | The same check for the customer (internal comments are never scanned for this view) |
| Automatically, on create / comment / description edit | An internal comment listing the dangerous links, the label `phishguard-flagged`, and a searchable request property |
| Jira administration → PhishGuard | Overview of scans, allow list and block list, automation switches, and a box to test any pasted message |
| Rovo agent **PhishGuard** | Ask "check the links in this request", "Which requests are flagged?" or paste an email and get a plain-language answer |
| MCP tools (`rovo:mcp`) | The same capabilities as tools for any MCP client (see below) |
| Teamwork Graph connector | Flagged requests appear as searchable objects in Teamwork Graph |

Flagged links are always displayed defanged (`hxxp://evil[.]example[.]com`) so they cannot be opened by accident, and links are only ever read as text, never visited.

Find flagged requests with JQL:

```
labels = "phishguard-flagged"
```

## Rovo agent and MCP tools

The Rovo agent **PhishGuard** and the MCP server **phishguard-mcp** share four tools:

| Tool | What it does |
| --- | --- |
| `check-links` | Checks the links in any pasted text and returns a verdict and reason for each |
| `scan-this-request` | Scans one request by key |
| `list-flagged-requests` | Lists requests labelled `phishguard-flagged` that the user can see |
| `security-summary` | Totals only: scans, flagged requests and verdict counts. No request content is returned |

Tools run with the permissions of the person asking, so they only see requests that person can see. MCP support in Forge is in preview and must be enabled by a site admin.

## Teamwork Graph connector

When a request is flagged, the app writes a short record (request key, defanged links) to Teamwork Graph through a Forge `graph:connector`. Enable it in **Atlassian Administration → Connectors → All connectors → Add connector → PhishGuard findings**. Records are visible only inside the same organization (workspace permissions). Indexing can take a while after the first flag.

## Verdicts

| Verdict | Meaning |
| --- | --- |
| Likely phishing | The link has a path and the model score is above the threshold |
| Suspicious | Look-alike of a well-known brand, punycode host, or a `user@host` trick |
| Blocked / Allowed | The domain is on your block or allow list |
| Unverified | A bare link (`https://example.com`) on an unknown domain, or a link on a well-known site (for example a shared document) that can still be abused. The address alone carries too little signal, so the app asks for another check instead of guessing |
| Looks fine / Safe | Low model score, or a bare link on a well-known domain |

## How it works

1. Links are extracted from the summary, description and comments, including links hidden in rich text and defanged text such as `hxxp` and `[.]`.
2. A rule layer handles the cases a URL model cannot judge (bare links, look-alikes, `user@host`, punycode, well-known sites).
3. Links with a path are scored by a hybrid model: a character-level BiLSTM and a word-level Transformer over the host, path and query tokens, with the site's own name masked so the model learns structure instead of memorising brands.
4. The trained network (1.36 million weights) was ported to plain JavaScript and is checked against the original TensorFlow model: scores agree to better than 1e-6.

Model results on domains never seen in training: 95.9% accuracy, AUC 0.992. Training code, data description and experiments are in the model repository: https://github.com/abhijithvpillai2004/phishing-url-detection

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
src/rovo.js             Rovo agent and MCP tool actions
src/graph.js            Teamwork Graph connector
src/frontend/           panel and admin page (UI Kit)
src/ml/                 tokenizer, model, rules, weights
tools/                  scripts that exported the trained weights from TensorFlow
tests/                  reference cases
```

## Privacy and terms

See [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md).

## Licence

MIT. The popular-domain list in `src/ml/popular.js` was written for this project.
