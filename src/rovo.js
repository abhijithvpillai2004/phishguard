// Actions the Rovo agent can call. The agent turns the returned object into a plain-language answer.
import api, { route } from '@forge/api';
import { checkText, scanRequest, getStats, LABEL } from './scan';

function plain(scan) {
  return {
    links_found: scan.summary.total,
    links_flagged: scan.summary.flagged,
    links_unverified: scan.summary.unverified,
    links: scan.results.map((r) => ({
      link: r.display,
      verdict: r.verdict,
      reason: r.reason,
      model_score: r.score,
    })),
    note: 'Flagged links are shown defanged. Never tell the user to open a flagged link.',
  };
}

// Check any text the user pastes into the chat.
export async function checkLinks(payload) {
  const text = String((payload && payload.text) || '').slice(0, 5000);
  if (!text.trim()) return { error: 'No text was provided.' };
  return plain(await checkText(text));
}

// Check the request the user is looking at. The key comes from the page context.
export async function scanThisRequest(payload) {
  const key = payload && payload.context && payload.context.jira && payload.context.jira.issueKey;
  if (!key) return { error: 'Open a request first, then ask me to check it.' };
  return plain(await scanRequest(key, false));
}

// Requests that PhishGuard has flagged (found through the label it adds).
// Runs as the calling user, so people only see requests they are allowed to see.
export async function listFlaggedRequests() {
  const jql = `labels = "${LABEL}" ORDER BY updated DESC`;
  const res = await api.asUser().requestJira(
    route`/rest/api/3/search/jql?jql=${jql}&fields=summary,status&maxResults=20`);
  if (!res.ok) return { error: `Could not search requests (HTTP ${res.status}).` };
  const data = await res.json();
  const requests = (data.issues || []).map((i) => ({
    key: i.key,
    summary: i.fields.summary,
    status: i.fields.status && i.fields.status.name,
  }));
  return { flagged_requests: requests, count: requests.length };
}

// Aggregate totals only (no request keys or links), recorded by the automatic scan.
export async function securitySummary() {
  const s = await getStats();
  return {
    requests_scanned: s.requests,
    links_checked: s.links,
    links_flagged: s.flagged,
  };
}
