// Actions the Rovo agent can call. The agent turns the returned object into a plain-language answer.
import api, { route } from '@forge/api';
import { checkText, scanRequest, getStats, LABEL, PROPERTY_KEY } from './scan';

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

// Aggregate totals for requests the calling user can see, read directly from Jira
// (entity property phishguard-scan / label phishguard-flagged) so results match across
// Jira, Confluence, Rovo and external MCP clients despite per-context KVS isolation.
export async function securitySummary() {
  try {
    const jql = `issue.property[${PROPERTY_KEY}].status IN ("flagged", "clean") OR labels = "${LABEL}"`;
    let requestsScanned = 0;
    let linksChecked = 0;
    let linksFlagged = 0;
    let nextPageToken;

    do {
      const body = { jql, maxResults: 100, fields: [], properties: [PROPERTY_KEY] };
      if (nextPageToken) body.nextPageToken = nextPageToken;
      const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      for (const issue of data.issues || []) {
        const p = (issue.properties && issue.properties[PROPERTY_KEY]) || {};
        requestsScanned += 1;
        linksChecked += Number(p.total) || 0;
        linksFlagged += Number(p.flagged) || (p.status === 'flagged' ? 1 : 0);
      }
      nextPageToken = data.nextPageToken;
    } while (nextPageToken);

    if (requestsScanned > 0) {
      return {
        requests_scanned: requestsScanned,
        links_checked: linksChecked,
        links_flagged: linksFlagged,
      };
    }
  } catch (e) {
    console.warn(`securitySummary Jira lookup failed, falling back to KVS: ${e.message}`);
  }
  const s = await getStats();
  return {
    requests_scanned: s.requests,
    links_checked: s.links,
    links_flagged: s.flagged,
  };
}
