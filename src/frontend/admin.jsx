import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Heading, Inline, SectionMessage, Spinner, Stack, Tab, TabList, TabPanel, Tabs,
  Text, TextArea, Toggle, Label, Strong,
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
          <TabList><Tab>Overview</Tab><Tab>Allow / block lists</Tab><Tab>Automation</Tab><Tab>Test a message</Tab></TabList>
          <TabPanel><Box padding="space.200"><Overview stats={data.stats} /></Box></TabPanel>
          <TabPanel><Box padding="space.200"><Lists lists={data.lists} onSaved={() => {}} /></Box></TabPanel>
          <TabPanel><Box padding="space.200"><Settings settings={data.settings} onSaved={() => {}} /></Box></TabPanel>
          <TabPanel><Box padding="space.200"><Tester /></Box></TabPanel>
        </Tabs>
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
