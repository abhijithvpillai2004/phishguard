// Teamwork Graph connector: publishes a short "flagged links" record for each flagged request,
// so Rovo and Atlassian search can answer questions about phishing findings.
// Only the request key and defanged links are shared. Request titles and text are not.
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { graph } from '@forge/teamwork-graph';

const CONNECTION_KEY = 'tg-connection';

// Called by Atlassian when an admin connects, changes or removes the connector.
export async function onConnectionChange(request) {
  try {
    if (request.action === 'DELETED') {
      await kvs.delete(CONNECTION_KEY);
    } else {
      await kvs.set(CONNECTION_KEY, { connectionId: request.connectionId, name: request.name });
    }
    return { success: true, message: `Connection ${request.action} handled successfully` };
  } catch (e) {
    console.error(`connection change failed: ${e.message}`);
    return { success: false, message: 'Connection change failed.' };
  }
}

// Best effort: a problem here must never stop the scan itself.
export async function publishFinding(issueKey, flagged) {
  try {
    const conn = await kvs.get(CONNECTION_KEY);
    if (!conn || !conn.connectionId) return;

    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=created`);
    if (!res.ok) return;
    const issue = await res.json();
    const site = new URL(issue.self).origin;
    const now = new Date().toISOString();
    // Jira dates look like 2026-12-16T22:03:35.000+0000; the graph needs ISO 8601 with a colon or Z.
    const parsed = new Date((issue.fields && issue.fields.created) || now);
    const created = Number.isNaN(parsed.getTime()) ? now : parsed.toISOString();

    const text = [
      `PhishGuard flagged ${flagged.length} link(s) in request ${issueKey}.`,
      ...flagged.map((r) => `${r.display} - ${r.verdict.replace('_', ' ')}: ${r.reason}`),
    ].join('\n');

    const doc = {
      schemaVersion: '1.0',
      id: `phishguard-${issueKey}`,
      updateSequenceNumber: Date.now(),
      displayName: `Phishing links flagged in ${issueKey}`,
      url: `${site}/browse/${issueKey}`,
      createdAt: created,
      lastUpdatedAt: now,
      permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }],
      'atlassian:document': {
        type: { category: 'DOCUMENT' },
        content: { mimeType: 'text/plain', text },
      },
    };
    const out = await graph.setObjects({ objects: [doc], connectionId: conn.connectionId });
    if (!out.success) console.warn(`graph.setObjects failed for ${issueKey}: ${out.error}`);
  } catch (e) {
    console.warn(`graph publish skipped for ${issueKey}: ${e.message}`);
  }
}
