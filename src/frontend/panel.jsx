import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Inline, Spinner, Stack, Text, SectionMessage } from '@forge/react';
import { invoke } from '@forge/bridge';
import { Banner, LinkRow } from './ui';

// Panel shown on the request, both in the customer portal and in the agent view.
const App = () => {
  const [state, setState] = useState({ loading: true });

  const run = () => {
    setState({ loading: true });
    invoke('scan')
      .then((data) => setState({ loading: false, data }))
      .catch(() => setState({ loading: false, data: { error: 'The check could not be completed.' } }));
  };
  useEffect(run, []);

  if (state.loading) {
    return <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text>Checking links...</Text></Inline>;
  }
  const data = state.data || {};
  if (data.error) {
    return (
      <Stack space="space.100">
        <SectionMessage appearance="warning" title="Link check unavailable"><Text>{data.error}</Text></SectionMessage>
        <Button onClick={run}>Try again</Button>
      </Stack>
    );
  }
  return (
    <Stack space="space.150">
      <Banner summary={data.summary} />
      {data.results.map((r) => <LinkRow key={r.url} r={r} />)}
      <Inline space="space.100" alignBlock="center">
        <Button onClick={run} appearance="subtle">Check again</Button>
        <Text>Checked {new Date(data.scannedAt).toLocaleString()}</Text>
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
