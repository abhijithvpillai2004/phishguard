// Publishes two pages to Confluence: a "how to spot a phishing link" help page and a report of
// the requests PhishGuard flagged in the last 7 days. Both are written as plain Confluence pages.
// Nothing here talks to an outside service.
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { LABEL, getStats, scanRequest, FLAGGED } from './scan';

export const HELP_TITLE = 'How to spot a phishing link (PhishGuard)';

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------------------------------------------------------- settings
export async function getConfluenceConfig() {
  const c = (await kvs.get('confluence')) || {};
  return { spaceKey: c.spaceKey || '', weekly: !!c.weekly };
}

export async function saveConfluenceConfig(input) {
  const spaceKey = String((input && input.spaceKey) || '').trim().replace(/[^A-Za-z0-9~]/g, '').slice(0, 40);
  const config = { spaceKey, weekly: !!(input && input.weekly) };
  await kvs.set('confluence', config);
  return config;
}

// ---------------------------------------------------------------- Confluence calls
class ConfluenceError extends Error {}

function explain(status) {
  if (status === 401 || status === 403) {
    return 'PhishGuard is not allowed to use Confluence on this site. Install PhishGuard in Confluence too (and check that the space allows it).';
  }
  if (status === 404) return 'Confluence was not found on this site, or the page or space does not exist.';
  return `Confluence returned an error (HTTP ${status}).`;
}

async function call(client, path, options) {
  const res = await client.requestConfluence(path, {
    ...(options || {}),
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...((options && options.headers) || {}) },
  });
  if (!res.ok) {
    console.warn(`Confluence call failed: HTTP ${res.status}`);
    throw new ConfluenceError(explain(res.status));
  }
  return res.json();
}

async function resolveSpace(client) {
  const config = await getConfluenceConfig();
  const data = config.spaceKey
    ? await call(client, route`/wiki/api/v2/spaces?keys=${config.spaceKey}&limit=1`)
    : await call(client, route`/wiki/api/v2/spaces?type=global&status=current&limit=1`);
  const space = data.results && data.results[0];
  if (!space) throw new ConfluenceError('No Confluence space was found. Enter a space key on this page and try again.');
  return space;
}

// Create the page, or update it if a page with the same title already exists in the space.
async function upsertPage(client, space, title, html) {
  const found = await call(client,
    route`/wiki/api/v2/pages?space-id=${space.id}&title=${title}&limit=1`);
  const existing = found.results && found.results[0];
  const body = { representation: 'storage', value: html };
  let page;
  if (existing) {
    const version = (existing.version && existing.version.number) || 1;
    page = await call(client, route`/wiki/api/v2/pages/${existing.id}`, {
      method: 'PUT',
      body: JSON.stringify({ id: existing.id, status: 'current', title, body, version: { number: version + 1 } }),
    });
  } else {
    page = await call(client, route`/wiki/api/v2/pages`, {
      method: 'POST',
      body: JSON.stringify({ spaceId: space.id, status: 'current', title, body }),
    });
  }
  const links = page._links || {};
  const url = links.webui ? `${links.base || ''}${links.webui}` : '';
  return { title, space: space.key || space.name, url, updated: !!existing };
}

// ---------------------------------------------------------------- page content
export function helpPageHtml() {
  const row = (a, b) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`;
  return [
    '<p>Phishing links copy a trusted site to steal passwords or payment details. Use this page together with the PhishGuard panel on a request.</p>',
    '<p><strong>Rule one: never click a link that PhishGuard has flagged, and never enter a password or card details on it.</strong></p>',
    '<h2>Signs of a phishing link</h2>',
    '<ul>',
    '<li><strong>Look-alike names.</strong> paypa1-secure-login.com or micros0ft-support.com copy a brand with small changes.</li>',
    '<li><strong>A trusted name in the wrong place.</strong> In example.com@evil.top the real site is evil.top. Only the part before the first single slash counts.</li>',
    '<li><strong>Odd characters.</strong> Addresses that start with xn-- hide letters from other alphabets that look like English ones.</li>',
    '<li><strong>Urgent, login-style pages.</strong> "Verify now", "account suspended" and similar words, on a site you do not know.</li>',
    '<li><strong>Hidden destinations.</strong> Shortened links, or link text that shows one address while the link goes to another.</li>',
    '<li><strong>Unusual endings</strong> such as .top or .xyz are not proof by themselves, but they are common in attacks.</li>',
    '</ul>',
    '<h2>What PhishGuard verdicts mean</h2>',
    '<table><tbody>',
    '<tr><th>Verdict</th><th>What to do</th></tr>',
    row('Likely phishing', 'The model score is above the threshold. Do not click. Report it to your security team.'),
    row('Suspicious', 'It copies a well-known brand, hides the real host, or uses odd characters. Treat it as dangerous.'),
    row('Blocked', 'The domain is on your block list. Do not click.'),
    row('Unverified', 'The address alone is not enough to judge (a bare link, or a shared link on a well-known site). Check who sent it.'),
    row('Looks fine / Safe', 'Low risk by the address. It is a second opinion, not a guarantee.'),
    row('Allowed', 'The domain is on your allow list.'),
    '</tbody></table>',
    '<h2>If you already clicked</h2>',
    '<ul>',
    '<li>Do not enter anything. Close the page.</li>',
    '<li>If you typed a password, change it at once on the real site and tell your security team.</li>',
    '<li>Tell the service desk so the request can be reviewed.</li>',
    '</ul>',
    '<p><em>PhishGuard shows flagged links defanged (hxxp, [.]) so they cannot be opened by accident. It reads link text only and never visits a link.</em></p>',
  ].join('');
}

async function flaggedLastWeek(client, limit) {
  const jql = `labels = "${LABEL}" AND updated >= -7d ORDER BY updated DESC`;
  const res = await client.requestJira(
    route`/rest/api/3/search/jql?jql=${jql}&fields=summary,status&maxResults=${limit}`);
  if (!res.ok) throw new ConfluenceError(`Could not search Jira requests (HTTP ${res.status}).`);
  const data = await res.json();
  return data.issues || [];
}

export async function reportHtml(jiraClient) {
  const stats = await getStats();
  const issues = await flaggedLastWeek(jiraClient, 25);
  const rows = [];
  for (const issue of issues) {
    let flagged = [];
    try {
      flagged = (await scanRequest(issue.key, false)).results.filter((r) => FLAGGED.has(r.verdict));
    } catch (e) {
      console.warn(`report: could not scan ${issue.key}`);
    }
    const links = flagged.map((r) => `<li><code>${esc(r.display)}</code> - ${esc(r.reason)}</li>`).join('');
    rows.push(`<tr><td>${esc(issue.key)}</td><td>${esc(issue.fields.summary)}</td>`
      + `<td>${esc(issue.fields.status && issue.fields.status.name)}</td><td><ul>${links || '<li>-</li>'}</ul></td></tr>`);
  }
  const today = new Date().toISOString().slice(0, 10);
  return [
    `<p>Report created on ${today}. It lists requests labelled <code>${LABEL}</code> that changed in the last 7 days.</p>`,
    '<h2>Totals since PhishGuard was installed</h2>',
    `<ul><li>Requests scanned: <strong>${stats.requests}</strong></li>`
      + `<li>Links checked: <strong>${stats.links}</strong></li>`
      + `<li>Links flagged: <strong>${stats.flagged}</strong></li></ul>`,
    `<h2>Flagged requests, last 7 days (${issues.length})</h2>`,
    issues.length
      ? `<table><tbody><tr><th>Request</th><th>Summary</th><th>Status</th><th>Flagged links and reason</th></tr>${rows.join('')}</tbody></table>`
      : '<p>No requests were flagged in the last 7 days.</p>',
    '<p><em>Links are shown defanged (hxxp, [.]) so they cannot be opened by accident. Do not click them.</em></p>',
  ].join('');
}

// ---------------------------------------------------------------- entry points
function failure(e) {
  if (e instanceof ConfluenceError) return { error: e.message };
  console.error('confluence failed', e);
  return { error: 'Could not publish to Confluence right now. Please try again.' };
}

// Called from the admin page: runs as the administrator who clicked the button.
export async function publishHelpPage() {
  try {
    const client = api.asUser();
    const space = await resolveSpace(client);
    return await upsertPage(client, space, HELP_TITLE, helpPageHtml());
  } catch (e) { return failure(e); }
}

export async function publishReport() {
  try {
    const client = api.asUser();
    const space = await resolveSpace(client);
    const html = await reportHtml(client);
    const title = `PhishGuard flagged links report ${new Date().toISOString().slice(0, 10)}`;
    return await upsertPage(client, space, title, html);
  } catch (e) { return failure(e); }
}

// Weekly scheduled trigger: runs as the app, only when an administrator turned it on.
export async function weeklyReport() {
  try {
    const config = await getConfluenceConfig();
    if (!config.weekly || !config.spaceKey) return;
    const client = api.asApp();
    const space = await resolveSpace(client);
    const html = await reportHtml(client);
    const title = `PhishGuard flagged links report ${new Date().toISOString().slice(0, 10)}`;
    const page = await upsertPage(client, space, title, html);
    console.log(`weekly report published: ${page.title}`);
  } catch (e) {
    console.warn(`weekly report not published: ${e.message}`);
  }
}
