# PhishGuard Privacy Policy

Last updated: 22 December 2026

PhishGuard is a Forge app for Jira Service Management that checks links in service requests and shows a verdict for each link.

## What the app processes

- **Request content.** The app reads the summary, description and comments of a request to find links. It scans the links with a model that runs inside the app.
- **Scan results.** The verdict, score and reason for each link are saved as an issue property on the request, and flagged requests get the label `phishguard-flagged`.
- **App settings.** Allow list, block list, automation switches and optional Confluence space/schedule settings are saved in Forge storage.
- **Confluence (optional).** If an administrator installs PhishGuard in Confluence and publishes pages from the **Confluence** tab (or enables the weekly report), the app creates or updates a phishing help page and a 7-day report of flagged requests containing only defanged links.
- **Teamwork Graph (optional).** If the PhishGuard connector is enabled by an administrator, a short record of each flagged request (request key and defanged links) is sent to Teamwork Graph in the same Atlassian organization.

## What the app does not do

- It makes no calls to external servers. Link content is never fetched or opened.
- It does not send data outside Atlassian infrastructure. The app runs on Atlassian Forge ("Runs on Atlassian").
- It does not sell, share or use data for advertising or model training.

## Data location and retention

All data stays in the Atlassian site where the app is installed. Data is removed when the app is uninstalled, in line with Atlassian's Forge data handling.

## Contact

Questions: https://github.com/abhijithvpillai2004/phishguard/issues
