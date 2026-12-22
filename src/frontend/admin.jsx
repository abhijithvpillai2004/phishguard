import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Heading, Inline, SectionMessage, Spinner, Stack, Tab, TabList, TabPanel, Tabs,
  Text, TextArea, Textfield, Toggle, Label, Strong, Link,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { Banner, LinkRow } from './ui';

const toLines = (arr) => (arr || []).join('\n');
const fromLines = (text) => String(text || '').split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);

const Overview = ({ stats }) => (
  <Stack space="space.200">
    <Inline space="space.400">
      <Stack><Heading size="large">{stats.requests}</Heading><Text>requests scanned</Text></Stack>
      <Stack><Heading size="large">{stats.links}</Heading><Text>links checked</Text></Stack>
      <Stack><Heading size="large">{stats.flagged}</Heading><Text>links flagged</Text></Stack>
    </Inline>
    <Heading size="small">Recently flagged</Heading>
    {(stats.recent || []).length === 0 ? <Text>Nothing flagged yet.</Text> : (stats.recent || []).map((r) => (
      <Text key={r.key + r.at}><Strong>{r.key}</Strong> - {r.count} flagged link(s), e.g. {r.first} ({new Date(r.at).toLocaleString()})</Text>
    ))}
  </Stack>
);

const Lists = ({ lists, onSaved }) => {
  const [allow, setAllow] = useState(toLines(lists.allow));
  const [block, setBlock] = useState(toLines(lists.block));
  const [msg, setMsg] = useState('');
  const save = () => invoke('saveLists', { allow: fromLines(allow), block: fromLines(block) })
    .then((l) => { setAllow(toLines(l.allow)); setBlock(toLines(l.block)); setMsg('Saved.'); onSaved(l); })
    .catch((e) => setMsg(`Could not save: ${e.message || 'error'}`));
  return (
    <Stack space="space.200">
      <Text>One domain per line. A link on a domain in the block list is always flagged; a link on the allow list is never flagged.</Text>
      <Label labelFor="allow">Allow list (trusted domains)</Label>
      <TextArea id="allow" value={allow} onChange={(e) => setAllow(e.target.value)} placeholder="intranet.example.com" />
      <Label labelFor="block">Block list (always flag)</Label>
      <TextArea id="block" value={block} onChange={(e) => setBlock(e.target.value)} placeholder="bad-site.example" />
      <Inline space="space.150" alignBlock="center"><Button appearance="primary" onClick={save}>Save lists</Button><Text>{msg}</Text></Inline>
    </Stack>
  );
};

const Settings = ({ settings, onSaved }) => {
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState('');
  const update = (patch) => {
    const next = { ...s, ...patch };
    setS(next);
    invoke('saveSettings', next).then((v) => { onSaved(v); setMsg('Saved.'); }).catch(() => setMsg('Could not save.'));
  };
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Toggle id="autoComment" isChecked={s.autoComment} onChange={() => update({ autoComment: !s.autoComment })} />
        <Label labelFor="autoComment">Add an internal comment when a request contains dangerous links</Label>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Toggle id="autoLabel" isChecked={s.autoLabel} onChange={() => update({ autoLabel: !s.autoLabel })} />
        <Label labelFor="autoLabel">Add the label "phishguard-flagged" to those requests</Label>
      </Inline>
      <Text>{msg}</Text>
    </Stack>
  );
};

const Tester = () => {
  const [text, setText] = useState('');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = () => { setBusy(true); invoke('checkText', { text }).then(setRes).catch(() => setRes({ results: [], summary: { total: 0 } })).finally(() => setBusy(false)); };
  return (
    <Stack space="space.200">
      <Text>Paste an email or message. Links are only checked as text, they are never opened.</Text>
      <TextArea value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text containing links here" />
      <Inline space="space.100" alignBlock="center"><Button appearance="primary" onClick={run} isDisabled={busy || !text.trim()}>Check links</Button>{busy ? <Spinner size="small" /> : null}</Inline>
      {res ? <Stack space="space.150"><Banner summary={res.summary} />{res.results.map((r) => <LinkRow key={r.url} r={r} />)}</Stack> : null}
    </Stack>
  );
};

// Publishes pages to Confluence. Needs PhishGuard installed in Confluence on the same site.
const ConfluencePages = () => {
  const [config, setConfig] = useState(null);
  const [spaceKey, setSpaceKey] = useState('');
  const [weekly, setWeekly] = useState(false);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    invoke('confluenceLoad').then((c) => { setConfig(c); setSpaceKey(c.spaceKey); setWeekly(c.weekly); })
      .catch(() => setConfig({ spaceKey: '', weekly: false }));
  }, []);

  const save = (patch) => {
    const next = { spaceKey, weekly, ...patch };
    return invoke('confluenceSave', next).then((c) => { setSpaceKey(c.spaceKey); setWeekly(c.weekly); setMsg('Saved.'); return c; })
      .catch(() => setMsg('Could not save.'));
  };

  const publish = (kind) => {
    setBusy(kind); setResult(null);
    save({}).then(() => invoke(kind))
      .then(setResult)
      .catch(() => setResult({ error: 'Could not publish right now.' }))
      .finally(() => setBusy(''));
  };

  if (!config) return <Spinner />;
  return (
    <Stack space="space.200">
      <Text>Publish a "how to spot a phishing link" help page, or a report of the requests flagged in the last 7 days, as Confluence pages. This needs PhishGuard to be installed in Confluence on this site.</Text>
      <Label labelFor="spaceKey">Confluence space key (leave empty to use the first space)</Label>
      <Textfield id="spaceKey" value={spaceKey} onChange={(e) => setSpaceKey(e.target.value)} placeholder="SEC" />
      <Inline space="space.100" alignBlock="center">
        <Toggle id="weekly" isChecked={weekly} onChange={() => { const next = !weekly; setWeekly(next); save({ weekly: next }); }} />
        <Label labelFor="weekly">Publish the report automatically every week (needs a space key)</Label>
      </Inline>
      <Inline space="space.150" alignBlock="center">
        <Button appearance="primary" onClick={() => publish('publishHelp')} isDisabled={!!busy}>Publish help page</Button>
        <Button onClick={() => publish('publishReport')} isDisabled={!!busy}>Publish report now</Button>
        {busy ? <Spinner size="small" /> : null}
        <Text>{msg}</Text>
      </Inline>
      {result && result.error ? <SectionMessage appearance="error" title="Not published"><Text>{result.error}</Text></SectionMessage> : null}
      {result && !result.error ? (
        <SectionMessage appearance="success" title={result.updated ? 'Page updated' : 'Page created'}>
          <Text>{result.title} (space {result.space})</Text>
          {result.url ? <Text><Link href={result.url} openNewTab>Open the page in Confluence</Link></Text> : null}
        </SectionMessage>
      ) : null}
    </Stack>
  );
};

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { invoke('adminLoad').then(setData).catch((e) => setError(e.message || 'Could not load.')); }, []);
  if (error) return <SectionMessage appearance="error" title="Not available"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner />;
  return (
    <Box padding="space.200">
      <Stack space="space.200">
        <Heading size="large">PhishGuard</Heading>
        <Tabs id="admin-tabs">
          <TabList><Tab>Overview</Tab><Tab>Allow / block lists</Tab><Tab>Automation</Tab><Tab>Test a message</Tab><Tab>Confluence</Tab></TabList>
          <TabPanel><Box padding="space.200"><Overview stats={data.stats} /></Box></TabPanel>
          <TabPanel><Box padding="space.200"><Lists lists={data.lists} onSaved={() => {}} /></Box></TabPanel>
          <TabPanel><Box padding="space.200"><Settings settings={data.settings} onSaved={() => {}} /></Box></TabPanel>
          <TabPanel><Box padding="space.200"><Tester /></Box></TabPanel>
          <TabPanel><Box padding="space.200"><ConfluencePages /></Box></TabPanel>
        </Tabs>
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
