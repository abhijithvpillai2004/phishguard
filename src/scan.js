// Core logic shared by the panels, the automatic trigger, the admin page and the Rovo agent.
// Nothing here talks to an outside service: the model runs inside this app.
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';

import { Pipeline, extractUrls, textFromAdf } from './ml/pipeline';
import { registeredDomain } from './ml/tokenize';
import { publishFinding } from './graph';

// Verdicts that mean "do not click".
export const FLAGGED = new Set(['likely_phishing', 'suspicious', 'blocked']);

export const DEFAULT_SETTINGS = { autoComment: true, autoLabel: true };
export const LABEL = 'phishguard-flagged';
export const PROPERTY_KEY = 'phishguard-scan';

// ---------------------------------------------------------------- storage
export async function getLists() {
  const lists = (await kvs.get('lists')) || {};
  return { allow: lists.allow || [], block: lists.block || [] };
}

export async function saveLists(allow, block) {
  const clean = (arr) => [...new Set((arr || []).map(normaliseDomain).filter(Boolean))].slice(0, 500);
  const lists = { allow: clean(allow), block: clean(block) };
  await kvs.set('lists', lists);
  return lists;
}

export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...((await kvs.get('settings')) || {}) };
}

export async function saveSettings(s) {
  const settings = { autoComment: !!s.autoComment, autoLabel: !!s.autoLabel };
  await kvs.set('settings', settings);
  return settings;
}

// Accepts "Example.com", "https://www.example.com/x" or "example.com" and returns "example.com".
export function normaliseDomain(value) {
  const v = String(value || '').trim().toLowerCase();
  if (!v) return '';
  return registeredDomain(v);
}

export async function getStats() {
  return (await kvs.get('stats')) || { requests: 0, links: 0, flagged: 0, recent: [] };
}

async function recordStats(key, results) {
  const s = await getStats();
  const flagged = results.filter((r) => FLAGGED.has(r.verdict));
  s.requests += 1;
  s.links += results.length;
  s.flagged += flagged.length;
  if (flagged.length) {
    s.recent = [{ key, at: new Date().toISOString(), count: flagged.length, first: flagged[0].display }]
      .concat(s.recent || []).slice(0, 15);
  }
  await kvs.set('stats', s);
}

// ---------------------------------------------------------------- scanning
// Make a link harmless to display: hxxp and [.] stop it being clickable.
export function defang(url) {
  return String(url).replace(/^http/i, 'hxxp').replace(/\./g, '[.]');
}

export async function makePipeline() {
  const lists = await getLists();
  return new Pipeline({ allow: lists.allow, block: lists.block });
}

// Scan a list of {source, text} items and return one result per distinct link.
export async function scanItems(items) {
  const pipeline = await makePipeline();
  const seen = new Set();
  const results = [];
  for (const item of items) {
    for (const url of extractUrls(item.text)) {
      const k = url.toLowerCase().replace(/\/+$/, '');
      if (seen.has(k) || results.length >= 20) continue;
      seen.add(k);
      const r = pipeline.check(url);
      r.source = item.source;
      r.display = FLAGGED.has(r.verdict) ? defang(url) : url;
      results.push(r);
    }
  }
  return results;
}

export function summarise(results) {
  const flagged = results.filter((r) => FLAGGED.has(r.verdict)).length;
  const unverified = results.filter((r) => r.verdict === 'unverified').length;
  return { total: results.length, flagged, unverified };
}

// Read a request (summary, description, comments) with the app's own permissions.
// publicOnly = true hides internal comments (used for the customer portal).
export async function fetchRequestText(issueKey, publicOnly) {
  const res = await api.asApp().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,comment`);
  if (!res.ok) throw new Error(`Could not read ${issueKey} (HTTP ${res.status})`);
  const data = await res.json();
  const f = data.fields || {};
  const items = [];
  if (f.summary) items.push({ source: 'summary', text: f.summary });
  if (f.description) items.push({ source: 'description', text: textFromAdf(f.description) });
  for (const c of (f.comment && f.comment.comments) || []) {
    if (publicOnly && c.jsdPublic === false) continue;
    const who = (c.author && c.author.displayName) || 'comment';
    items.push({ source: `comment by ${who}`, text: textFromAdf(c.body) });
  }
  return items;
}

export async function scanRequest(issueKey, publicOnly) {
  const items = await fetchRequestText(issueKey, publicOnly);
  const results = await scanItems(items);
  return { key: issueKey, scannedAt: new Date().toISOString(), summary: summarise(results), results };
}

// ---------------------------------------------------------------- actions on a request
async function getProperty(issueKey) {
  const res = await api.asApp().requestJira(
    route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`);
  if (!res.ok) return null;
  return (await res.json()).value || null;
}

async function setProperty(issueKey, value) {
  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
}

// Internal comment (only agents see it). "sd.public.comment" internal=true is how JSM marks it.
async function addInternalComment(issueKey, flagged) {
  const bullets = flagged.map((r) => ({
    type: 'listItem',
    content: [{ type: 'paragraph', content: [
      { type: 'text', text: r.display, marks: [{ type: 'code' }] },
      { type: 'text', text: ` - ${r.reason}` },
    ] }],
  }));
  const body = {
    type: 'doc', version: 1,
    content: [
      { type: 'paragraph', content: [
        { type: 'text', text: `PhishGuard flagged ${flagged.length} link(s) in this request. Do not click them:`, marks: [{ type: 'strong' }] } ] },
      { type: 'bulletList', content: bullets },
      { type: 'paragraph', content: [
        { type: 'text', text: 'Links are shown defanged (hxxp, [.]) so they cannot be opened by accident.' } ] },
    ],
  };
  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, properties: [{ key: 'sd.public.comment', value: { internal: true } }] }),
  });
}

// Label is best effort: the field may not be on every request type's screen.
async function addLabel(issueKey) {
  try {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ update: { labels: [{ add: LABEL }] } }),
    });
    if (!res.ok) console.warn(`label not added to ${issueKey}: HTTP ${res.status}`);
  } catch (e) {
    console.warn(`label not added to ${issueKey}: ${e.message}`);
  }
}

// Called by the trigger: scan everything (internal comments too), store the result on the
// request, and warn the agents once per distinct set of flagged links.
export async function processRequest(issueKey) {
  const scan = await scanRequest(issueKey, false);
  const flagged = scan.results.filter((r) => FLAGGED.has(r.verdict));
  const fingerprint = flagged.map((r) => `${r.verdict}:${r.url}`).sort().join('|');
  const previous = await getProperty(issueKey);
  const settings = await getSettings();

  await setProperty(issueKey, {
    status: flagged.length ? 'flagged' : 'clean',
    flagged: flagged.length,
    total: scan.summary.total,
    fingerprint,
    scannedAt: scan.scannedAt,
  });

  if (flagged.length && (!previous || previous.fingerprint !== fingerprint)) {
    if (settings.autoComment) await addInternalComment(issueKey, flagged);
    if (settings.autoLabel) await addLabel(issueKey);
    await publishFinding(issueKey, flagged);
  }
  await recordStats(issueKey, scan.results);
  return scan;
}

export async function checkText(text) {
  const results = await scanItems([{ source: 'text', text }]);
  return { scannedAt: new Date().toISOString(), summary: summarise(results), results };
}

// Admin check used before any write that changes settings.
export async function isJiraAdmin() {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  if (!res.ok) return false;
  const data = await res.json();
  return !!(data.permissions && data.permissions.ADMINISTER && data.permissions.ADMINISTER.havePermission);
}
