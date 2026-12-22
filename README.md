# PhishGuard for Jira Service Management

PhishGuard checks every link in a service request and tells the agent, and the customer, which ones look like phishing. It runs a BiLSTM-Transformer model **inside the Forge app**: link text never leaves Atlassian, there is no server to host, and nothing needs to be configured to start.

Built for the Atlassian Codegeist 2026 hackathon. Category: Apps for Business Teams. Also entered for the Rovo agent, MCP app and Teamwork Graph bonus prizes.

## Install

**Installation link:** [Install PhishGuard](https://developer.atlassian.com/console/install/ce51c337-2ed5-4369-a15a-d59c39f0849c?signature=AYABeDBt8TxwlBS5wlfkoHNKQpcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBBM5xx7OeiEDl4q0KBqGSAQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMA8XlJbrUDFz5NF6wIBEIA7uEmc%2F8kR%2FBbkmboy%2BUT22gJDEB98p3NzmnQeVRVUjO9mUYAOMyTgZkpZDpdcZwT8Tp4%2B%2F9RUVXsHTOAAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGhkWQS7z2rLUUTVgcT%2B31jAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMlQrUg%2BPQ53SJ5OS5AgEQgDuLxzlGHXg5t%2BJGEn4k%2Bnl%2BIrnQwanxSm0KHcoBruvZhSKjuH1Sog3QykO%2BLW%2BGCsFJimeKP5Oz9JoStQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAb5rkczE3p1uR5tDggzFOIAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAx3tgWcF%2FDHNHLhv0MCARCAO1yfBf3eLQleN%2BuI3KJFTIXqLxgPakSDGuoRIsSp6fqIe6K9gU2YhntK2Spjh2hYP7njQvUdzkqu2vyrAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPBeav2WwzNbkd71YZw23zL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJWQSF01bDCZsbZjIFOuWgUgwbdsZot6NAhaBnLWtlbgEAjYpE6CRpnj%2BjLUOkwoce%2FxMtdPSn54nyQNjytj4d%2BHkc%3D&product=jira&product=confluence)

1. Open the link and click **Get app**.
2. Choose your Jira Service Management site (and Confluence too if you want the help page and weekly report) and click **Install**.
3. That is all: the panels appear on requests, and **PhishGuard** appears under **Jira settings → Apps**.

Try it (do not open the link in the request, it is only text for the test):

1. Open the customer portal and create a request with this description: `Please verify my account here: paypa1-secure-login.com/verify`
2. On the portal, the request shows a **Link safety check** panel: "1 of 1 link(s) look dangerous".
3. In the agent view the request has the **PhishGuard link check** panel, an internal comment listing the defanged link, and the label `phishguard-flagged`.
4. Open **Jira settings → Apps → PhishGuard** to see the overview, allow and block lists, automation switches, a box to test any pasted message, and the **Confluence** tab.

Permissions requested: `read:jira-work` and `write:jira-work` (read the request text, add the internal comment, label and property), `storage:app` (allow/block lists, automation/Confluence settings, counters), the Jira object scopes (`read:object:jira`, `write:object:jira`, `delete:object:jira`) used by the Teamwork Graph connector, and Confluence scopes (`read:space:confluence`, `read:page:confluence`, `write:page:confluence`) used by the optional Confluence help page and weekly report. The app makes no calls to outside services and is eligible for **Runs on Atlassian**.

## What it does

| Where | What you get |
| --- | --- |
| Request in the agent view | A **PhishGuard link check** panel: a verdict and a reason for each link |
| Request on the customer portal | The same check for the customer (internal comments are never scanned for this view) |
| Automatically, on create / comment / description edit | An internal comment listing the dangerous links, the label `phishguard-flagged`, and a searchable request property |
| Jira administration → PhishGuard | Overview of scans, allow list and block list, automation switches, a box to test any pasted message, and Confluence publishing controls |
| Confluence (optional) | One-click **How to spot a phishing link** help page, a **flagged links report** (last 7 days, defanged table), and an optional weekly auto-publish trigger |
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
| `security-summary` | Totals only: requests scanned, links checked and links flagged. No request content is returned |

`list-flagged-requests` and `security-summary` query Jira as the calling user, so they only count and show requests that person can see. MCP support in Forge is in preview and must be enabled by a site admin under **Atlassian Administration → Apps → Sites → Connected apps → PhishGuard → Tools → Expose tools to MCP-compatible apps**.

External MCP endpoint (verified with MCP Inspector over OAuth): `https://mcp.atlassian.com/forge/ce51c337-2ed5-4369-a15a-d59c39f0849c`

## Confluence pages and weekly report

If PhishGuard is also installed in Confluence on the same site, open **Jira settings → Apps → PhishGuard → Confluence** to:

- Enter a Confluence **space key** (e.g. `SEC`, or leave blank to use the first global space).
- Publish (or update) **How to spot a phishing link (PhishGuard)**, a plain-language guide covering phishing signs and verdicts.
- Publish (or update) a **PhishGuard flagged links report** listing requests labelled `phishguard-flagged` updated in the last 7 days with defanged links.
- Turn on **Publish the report automatically every week** (runs via Forge `scheduledTrigger`, `interval: week`; requires a space key).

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
src/confluence.js       Confluence help page, report and weekly trigger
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
