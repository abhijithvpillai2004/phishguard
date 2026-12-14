import React from 'react';
import { Box, Inline, Lozenge, SectionMessage, Stack, Text, Code, Strong } from '@forge/react';

// How each verdict is shown. "appearance" is a Lozenge colour.
const VERDICTS = {
  likely_phishing: { label: 'Likely phishing', appearance: 'removed' },
  suspicious: { label: 'Suspicious', appearance: 'moved' },
  blocked: { label: 'Blocked', appearance: 'removed' },
  unverified: { label: 'Unverified', appearance: 'default' },
  ok: { label: 'Looks fine', appearance: 'success' },
  safe: { label: 'Safe', appearance: 'success' },
  allowed: { label: 'Allowed', appearance: 'success' },
};

export const VerdictBadge = ({ verdict }) => {
  const v = VERDICTS[verdict] || { label: verdict, appearance: 'default' };
  return <Lozenge appearance={v.appearance} isBold>{v.label}</Lozenge>;
};

// One row per link: badge, the link as plain text (never clickable), and the reason.
export const LinkRow = ({ r }) => (
  <Box padding="space.100" backgroundColor="color.background.neutral">
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="center">
        <VerdictBadge verdict={r.verdict} />
        {r.score !== null && r.score !== undefined ? <Text>model score {r.score}</Text> : null}
      </Inline>
      <Code>{r.display}</Code>
      <Text>{r.reason}</Text>
      {r.source ? <Text>found in: {r.source}</Text> : null}
    </Stack>
  </Box>
);

export const Banner = ({ summary }) => {
  if (!summary || summary.total === 0) {
    return <SectionMessage appearance="information" title="No links found"><Text>This request does not contain any links.</Text></SectionMessage>;
  }
  if (summary.flagged > 0) {
    return (
      <SectionMessage appearance="error" title={`${summary.flagged} of ${summary.total} link(s) look dangerous`}>
        <Text>Do not click flagged links or enter any password or payment details on them.</Text>
      </SectionMessage>
    );
  }
  if (summary.unverified > 0) {
    return (
      <SectionMessage appearance="warning" title="No dangerous links found, but some could not be verified">
        <Text><Strong>{summary.unverified}</Strong> link(s) point to a site the model cannot judge from its address alone. Check them before clicking.</Text>
      </SectionMessage>
    );
  }
  return (
    <SectionMessage appearance="success" title={`All ${summary.total} link(s) look fine`}>
      <Text>No signs of phishing were found.</Text>
    </SectionMessage>
  );
};
