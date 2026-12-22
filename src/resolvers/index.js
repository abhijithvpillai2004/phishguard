import Resolver from '@forge/resolver';
import {
  scanRequest, checkText, getLists, saveLists, getSettings, saveSettings, getStats, isJiraAdmin,
} from '../scan';
import {
  getConfluenceConfig, saveConfluenceConfig, publishHelpPage, publishReport,
} from '../confluence';

const resolver = new Resolver();

// The request key comes from the platform context, never from the browser, so a user
// cannot ask for a request they are not looking at.
function requestKeyFrom(req) {
  const ext = (req.context && req.context.extension) || {};
  if (ext.request && ext.request.key) return { key: ext.request.key, publicOnly: true };   // customer portal
  if (ext.issue && ext.issue.key) return { key: ext.issue.key, publicOnly: false };        // agent view
  return null;
}

resolver.define('scan', async (req) => {
  const found = requestKeyFrom(req);
  if (!found) return { error: 'This panel could not find the request it belongs to.' };
  try {
    return await scanRequest(found.key, found.publicOnly);
  } catch (e) {
    console.error('scan failed', e);
    return { error: 'The links in this request could not be checked right now. Please try again.' };
  }
});

// ---- admin page ----
async function requireAdmin() {
  if (!(await isJiraAdmin())) throw new Error('Only Jira administrators can do this.');
}

resolver.define('adminLoad', async () => {
  await requireAdmin();
  return { lists: await getLists(), settings: await getSettings(), stats: await getStats() };
});

resolver.define('saveLists', async (req) => {
  await requireAdmin();
  const { allow, block } = req.payload || {};
  return saveLists(allow, block);
});

resolver.define('saveSettings', async (req) => {
  await requireAdmin();
  return saveSettings(req.payload || {});
});

resolver.define('checkText', async (req) => {
  await requireAdmin();
  const text = String((req.payload && req.payload.text) || '').slice(0, 5000);
  return checkText(text);
});

// ---- Confluence pages (admin only) ----
resolver.define('confluenceLoad', async () => {
  await requireAdmin();
  return getConfluenceConfig();
});

resolver.define('confluenceSave', async (req) => {
  await requireAdmin();
  return saveConfluenceConfig(req.payload || {});
});

resolver.define('publishHelp', async () => {
  await requireAdmin();
  return publishHelpPage();
});

resolver.define('publishReport', async () => {
  await requireAdmin();
  return publishReport();
});

export const handler = resolver.getDefinitions();
