// Actions the Rovo agent can call. The agent turns the returned object into a plain-language answer.
import { checkText, scanRequest } from './scan';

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
