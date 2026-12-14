import { processRequest } from './scan';

// Runs when a request is created, commented on, or its description edited.
// The manifest filter ignores changes made by this app itself, so our own warning
// comment can never start a loop.
export async function onIssueEvent(event) {
  const key = event && event.issue && event.issue.key;
  if (!key) return;

  // For "updated" events only react when the description changed.
  if (event.eventType === 'avi:jira:updated:issue') {
    const items = (event.changelog && event.changelog.items) || [];
    if (!items.some((i) => i.field === 'description')) return;
  }
  try {
    const scan = await processRequest(key);
    console.log(`scanned ${key}: ${scan.summary.total} links, ${scan.summary.flagged} flagged`);
  } catch (e) {
    console.error(`could not process ${key}`, e);
  }
}
