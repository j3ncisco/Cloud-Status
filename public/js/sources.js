// Where each provider's status comes from: the official public status page
// (for people) and the feed the dashboard reads (see src/fetchers/). Keep
// the feed URLs in step with the fetchers when either changes. A provider
// without an official page of its own carries a short note saying whose page
// stands in for it.

import { el, clear } from './ui.js';

export const SOURCES = {
  aws: {
    name: 'Amazon Web Services',
    page: 'https://health.aws.amazon.com/health/status',
    feeds: ['https://status.aws.amazon.com/data.json', 'https://status.aws.amazon.com/rss/all.rss'],
  },
  gcp: {
    name: 'Google Cloud',
    page: 'https://status.cloud.google.com/',
    feeds: ['https://status.cloud.google.com/incidents.json'],
  },
  azure: {
    name: 'Microsoft Azure',
    page: 'https://azure.status.microsoft/en-us/status/',
    feeds: ['https://status.azure.com/en-us/status/feed/'],
  },
  m365: {
    name: 'Microsoft 365',
    page: 'https://status.cloud.microsoft/',
    feeds: ['https://status.cloud.microsoft/api/posts/mac'],
    note: 'Widespread incidents only. Your tenant\u2019s Service health is in the Microsoft 365 admin center.',
  },
  cloudflare: {
    name: 'Cloudflare',
    page: 'https://www.cloudflarestatus.com/',
    feeds: ['https://www.cloudflarestatus.com/api/v2/summary.json'],
  },
  snapdocs: {
    name: 'Snapdocs',
    page: 'https://status.snapdocs.com/',
    feeds: ['https://status.snapdocs.com/api/v2/summary.json'],
  },
  cotality: {
    name: 'Cotality (CoreLogic)',
    page: 'https://platformstatus.corelogic.com/',
    feeds: ['https://platformstatus.corelogic.com/'],
  },
  blend: {
    name: 'Blend',
    page: 'https://status.blend.com/',
    feeds: ['https://status.blend.com/api/v2/summary.json'],
  },
  ice: {
    name: 'ICE Mortgage Technology',
    page: 'https://www.ice.com/status',
    feeds: [
      'https://www.ice.com/api/notifications/public/status-center/ice/summary',
      'https://www.ice.com/api/notifications/public/status-center/rss/<platform>',
    ],
  },
  // The bureaus have no public status pages; Xactus reports its connection to each.
  equifax: {
    name: 'Equifax (via Xactus)',
    page: 'https://status.xactus.com/',
    feeds: ['https://status.xactus.com/api/v2/summary.json'],
    note: 'No public status page. Shows Xactus\u2019s connection to this bureau.',
  },
  experian: {
    name: 'Experian (via Xactus)',
    page: 'https://status.xactus.com/',
    feeds: ['https://status.xactus.com/api/v2/summary.json'],
    note: 'No public status page. Shows Xactus\u2019s connection to this bureau.',
  },
  transunion: {
    name: 'TransUnion (via Xactus)',
    page: 'https://status.xactus.com/',
    feeds: ['https://status.xactus.com/api/v2/summary.json'],
    note: 'No public status page. Shows Xactus\u2019s connection to this bureau.',
  },
};

/** A link to the provider's official status page, opening in a new tab. */
export function statusPageLink(id, label, cls = '') {
  const src = SOURCES[id];
  if (!src) return el('span', { class: cls }, label);
  return el('a', {
    class: `source-link ${cls}`.trim(),
    href: src.page,
    target: '_blank',
    rel: 'noopener',
    title: `Open ${src.name}'s official status page`,
  }, label, el('span', { class: 'ext', 'aria-hidden': 'true' }, ' ↗'));
}

/** Fill the Sources reference table. */
export function render() {
  const body = document.getElementById('sources-body');
  if (!body) return;
  clear(body);

  const feedCell = (feeds) => el('td', { class: 'src-feeds', 'data-label': 'Dashboard reads' },
    ...feeds.map((f) => el('div', {},
      f.includes('<') ? el('code', {}, f) : el('a', { href: f, target: '_blank', rel: 'noopener' }, el('code', {}, f)))));

  body.appendChild(el('table', { class: 'sources-table' },
    el('thead', {}, el('tr', {},
      el('th', { scope: 'col' }, 'Provider'),
      el('th', { scope: 'col' }, 'Official status page'),
      el('th', { scope: 'col' }, 'Dashboard reads'))),
    el('tbody', {}, ...Object.entries(SOURCES).map(([, s]) => el('tr', {},
      el('td', { class: 'src-provider' }, s.name,
        s.note ? el('div', { class: 'src-note' }, s.note) : null),
      el('td', { 'data-label': 'Status page' },
        el('a', { href: s.page, target: '_blank', rel: 'noopener' }, s.page.replace(/^https:\/\//, '').replace(/\/$/, ''), ' ↗')),
      feedCell(s.feeds),
    ))),
  ));
}
