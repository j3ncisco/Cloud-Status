'use strict';

const AZURE_REGIONS = require('./azure-regions');

// ── Emoji + score helpers ─────────────────────────────────────────────────────

const STATUS_EMOJI = {
  operational: '😊',
  degraded:    '😐',
  outage:      '😟',
  unknown:     '❓',
};

const STATUS_SCORE = {
  operational: 1.0,
  degraded:    0.5,
  outage:      0.0,
  unknown:     0.5,
};

function worstOf(statuses) {
  if (statuses.includes('outage'))   return 'outage';
  if (statuses.includes('degraded')) return 'degraded';
  if (statuses.includes('unknown'))  return 'unknown';
  return 'operational';
}

function makeRegion(id, label, status, incidents = []) {
  return { id, label, status, emoji: STATUS_EMOJI[status] || '❓', activeIncidents: incidents };
}

// ── AWS ───────────────────────────────────────────────────────────────────────

// AWS status codes: 0=operational, 1=informational, 2=degraded, 3=outage
function awsCodeToStatus(code) {
  if (code >= 3) return 'outage';
  if (code >= 2) return 'degraded';
  return 'operational';
}

function normaliseAWS(fetched) {
  if (!fetched.raw) {
    return buildProvider('aws', 'Amazon Web Services', 'unknown', [], []);
  }

  const { issues, regionMap } = fetched.raw;
  const regions = [];

  if (fetched.source === 'json') {
    for (const [regionId, items] of Object.entries(regionMap)) {
      const status = worstOf(items.map((i) => i.status));
      const incidents = items.map((i) => ({ title: i.title, url: null }));
      regions.push(makeRegion(regionId, regionId, status, incidents));
    }
  }

  const activeIncidents = fetched.source === 'json'
    ? issues
        .filter((s) => s.status >= 2) // 1 = informational, not an incident
        .map((s) => {
          const match = (s.service_name || '').match(/\(([^)]+)\)$/);
          return {
            id: s.service || s.service_name || s.summary,
            title: s.summary || s.service_name,
            status: awsCodeToStatus(s.status),
            affectedRegions: match ? [match[1]] : [],
            startedAt: s.date ? Number(s.date) * 1000 || null : null,
            url: null,
          };
        })
    : issues.map((item) => ({
        id: item.guid || item.link || item.title,
        title: item.title,
        status: 'degraded',
        affectedRegions: [],
        startedAt: item.isoDate ? new Date(item.isoDate).getTime() : null,
        url: item.link || null,
      }));

  // Overall must consider incidents too: RSS never yields regions, and JSON
  // issues may lack a parseable region.
  const allStatuses = [
    ...regions.map((r) => r.status),
    ...activeIncidents.map((i) => i.status),
  ];
  const overall = allStatuses.length > 0 ? worstOf(allStatuses) : 'operational';

  return buildProvider('aws', 'Amazon Web Services', overall, regions, activeIncidents, fetched.fetchedAt);
}

// ── GCP ───────────────────────────────────────────────────────────────────────

const GCP_IMPACT_MAP = {
  SERVICE_OUTAGE: 'outage',
  SERVICE_DISRUPTION: 'degraded',
  SERVICE_INFORMATION: 'degraded',
};

function normaliseGCP(fetched) {
  if (!fetched.raw) {
    return buildProvider('gcp', 'Google Cloud', 'unknown', [], []);
  }

  const { active } = fetched.raw;
  const regionSet = {};

  const activeIncidents = active.map((i) => {
    const impact = i['status-impact'] || '';
    const status = GCP_IMPACT_MAP[impact] || 'degraded';
    const regions = extractGCPRegions(i);

    for (const r of regions) {
      if (!regionSet[r]) regionSet[r] = { status, incidents: [] };
      else if (status === 'outage') regionSet[r].status = 'outage';
      regionSet[r].incidents.push(i.external_desc || i.id);
    }

    return {
      id: String(i.number || i.id),
      title: i.external_desc || i.id,
      status,
      affectedRegions: regions,
      startedAt: i.begin ? new Date(i.begin).getTime() : null,
      url: i.uri || null,
    };
  });

  const regions = Object.entries(regionSet).map(([id, { status, incidents }]) =>
    makeRegion(id, id, status, incidents.map((t) => ({ title: t, url: null })))
  );

  const overall = activeIncidents.length > 0 ? worstOf(activeIncidents.map((i) => i.status)) : 'operational';

  return buildProvider('gcp', 'Google Cloud', overall, regions, activeIncidents, fetched.fetchedAt);
}

function extractGCPRegions(incident) {
  const regions = new Set();
  const locations = incident.currently_affected_locations || incident['affected-locations'] || [];
  for (const loc of locations) {
    const id = loc.id || loc.title || '';
    if (id) regions.add(id);
  }
  return [...regions];
}

// ── Azure ─────────────────────────────────────────────────────────────────────

const AZURE_REGION_RE = new RegExp(
  Object.keys(AZURE_REGIONS)
    .sort((a, b) => b.length - a.length) // longest first to avoid partial matches
    .map((r) => r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|'),
  'gi'
);

function normaliseAzure(fetched) {
  if (!fetched.raw) {
    return buildProvider('azure', 'Microsoft Azure', 'unknown', [], []);
  }

  const { active } = fetched.raw;
  const regionSet = {};

  const activeIncidents = active.map((item) => {
    const summary = item.contentSnippet || item.summary || '';
    const regions = extractAzureRegions(item.title + ' ' + summary);

    for (const r of regions) {
      if (!regionSet[r]) regionSet[r] = { status: 'degraded', incidents: [] };
      regionSet[r].incidents.push(item.title);
    }

    return {
      id: item.guid || item.link || item.title,
      title: item.title,
      status: 'degraded',
      affectedRegions: regions.map((r) => AZURE_REGIONS[r] || r),
      startedAt: item.isoDate ? new Date(item.isoDate).getTime() : null,
      url: item.link || null,
    };
  });

  const regions = Object.entries(regionSet).map(([displayName, { status, incidents }]) =>
    makeRegion(
      AZURE_REGIONS[displayName] || displayName.toLowerCase().replace(/\s+/g, ''),
      displayName,
      status,
      incidents.map((t) => ({ title: t, url: null }))
    )
  );

  const overall = activeIncidents.length > 0 ? 'degraded' : 'operational';

  return buildProvider('azure', 'Microsoft Azure', overall, regions, activeIncidents, fetched.fetchedAt);
}

function extractAzureRegions(text) {
  const found = new Set();
  let match;
  const re = new RegExp(AZURE_REGION_RE.source, 'gi');
  while ((match = re.exec(text)) !== null) {
    // Normalise capitalisation to match our keys
    const key = Object.keys(AZURE_REGIONS).find(
      (k) => k.toLowerCase() === match[0].toLowerCase()
    );
    if (key) found.add(key);
  }
  return [...found];
}

// ── Cloudflare ────────────────────────────────────────────────────────────────

function normaliseCloudflare(fetched) {
  if (!fetched.raw) {
    return buildProvider('cloudflare', 'Cloudflare', 'unknown', [], []);
  }

  const { components, incidents } = fetched.raw;

  // Use components with non-operational status as "regions"
  const affected = components.filter((c) => c.status !== 'operational');
  const regions = components
    .filter((c) => c.group) // only grouped components (geographic)
    .reduce((acc, c) => {
      const existing = acc.find((r) => r.id === (c.group || c.name));
      if (existing) {
        if (c.status === 'outage') existing.status = 'outage';
        else if (c.status === 'degraded' && existing.status === 'operational') existing.status = 'degraded';
      } else {
        acc.push(makeRegion(c.group || c.id, c.group || c.name, c.status));
      }
      return acc;
    }, []);

  const activeIncidents = incidents.map((i) => ({
    id: i.id,
    title: i.name,
    status: affected.length > 0 ? 'degraded' : 'operational',
    affectedRegions: [],
    startedAt: i.created_at ? new Date(i.created_at).getTime() : null,
    updatedAt: i.updated_at ? new Date(i.updated_at).getTime() : null,
    url: i.shortlink || null,
  }));

  const allStatuses = components.map((c) => c.status);
  const overall = worstOf(allStatuses);

  return buildProvider('cloudflare', 'Cloudflare', overall, regions, activeIncidents, fetched.fetchedAt);
}

// ── Shared builder ────────────────────────────────────────────────────────────

function buildProvider(id, name, status, regions, activeIncidents, fetchedAt = Date.now()) {
  return {
    id,
    name,
    status,
    emoji: STATUS_EMOJI[status] || '❓',
    score: STATUS_SCORE[status] ?? 0.5,
    regions,
    activeIncidents,
    lastChecked: fetchedAt,
  };
}

// ── Overall health banner ─────────────────────────────────────────────────────

// A provider whose status is unknown (its feed failed or changed) is neutral:
// it is left out of both the score and the overall status, and counted in
// unknownCount so the banner can say so. With nothing known, the score is null.
function computeOverall(providers) {
  const known = providers.filter((p) => p.status !== 'unknown');
  const unknownCount = providers.length - known.length;
  if (known.length === 0) {
    return { score: null, status: 'unknown', label: 'Unknown', emoji: STATUS_EMOJI.unknown, unknownCount };
  }
  const score = known.reduce((sum, p) => sum + p.score, 0) / known.length;
  const status = worstOf(known.map((p) => p.status));
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return { score: Math.round(score * 100) / 100, status, label, emoji: STATUS_EMOJI[status] || '❓', unknownCount };
}

// ── Main export ───────────────────────────────────────────────────────────────

// ── Statuspage (Snapdocs, Blend) ─────────────────────────────────────────────
// Planned maintenance is listed separately and does not change health.

const STATUSPAGE_COMPONENT = {
  operational: 'operational',
  under_maintenance: 'operational',
  degraded_performance: 'degraded',
  partial_outage: 'degraded',
  major_outage: 'outage',
};

const STATUSPAGE_IMPACT = { critical: 'outage', major: 'outage', minor: 'degraded', none: 'degraded' };

function normaliseStatuspage(id, name) {
  return (fetched) => {
    if (!fetched.raw) return buildProvider(id, name, 'unknown', [], [], fetched.fetchedAt);

    const { components, incidents, maintenances } = fetched.raw;
    const activeIncidents = incidents.map((i) => ({
      id: String(i.id),
      title: i.name,
      status: STATUSPAGE_IMPACT[i.impact] || 'degraded',
      affectedRegions: i.components || [],
      startedAt: i.created ? new Date(i.created).getTime() : null,
      updatedAt: i.updated ? new Date(i.updated).getTime() : null,
      url: i.url || null,
    }));

    const componentStatuses = components.map((c) => STATUSPAGE_COMPONENT[c.status] || 'operational');
    const overall = worstOf([...activeIncidents.map((i) => i.status), ...componentStatuses]);

    return {
      ...buildProvider(id, name, overall, [], activeIncidents, fetched.fetchedAt),
      maintenance: maintenances.map((m) => ({
        id: String(m.id), title: m.name, starts: m.starts, ends: m.ends, url: m.url,
      })),
    };
  };
}

// ── Microsoft 365 ────────────────────────────────────────────────────────────
// One public post for business Microsoft 365. "Available" means no
// widespread incident. The other values the page uses aren't documented, so
// they are read like Graph's service health states; anything unrecognised
// shows as degraded so an incident is never hidden.

const M365_OK = new Set(['available', 'operational', 'servicerestored', 'falsepositive',
  'postincidentreviewpublished', 'resolved']);
const M365_OUTAGE = new Set(['serviceinterruption', 'unavailable', 'outage', 'down']);
const M365_URL = 'https://status.cloud.microsoft/';

function m365Status(value) {
  const v = String(value || '').toLowerCase().replace(/[^a-z]/g, '');
  if (M365_OK.has(v)) return 'operational';
  if (M365_OUTAGE.has(v)) return 'outage';
  return 'degraded';
}

function normaliseM365(fetched) {
  if (!fetched.raw) return buildProvider('m365', 'Microsoft 365', 'unknown', [], [], fetched.fetchedAt);

  const activeIncidents = fetched.raw.posts
    .filter((p) => m365Status(p.status) !== 'operational')
    .map((p) => {
      const text = p.title || p.message || 'Microsoft 365 service issue';
      return {
        id: p.id || `m365-${p.authored || p.updated || 'post'}`,
        title: text.length > 160 ? `${text.slice(0, 157)}…` : text,
        status: m365Status(p.status),
        affectedRegions: [],
        startedAt: p.authored ? new Date(p.authored).getTime() : null,
        updatedAt: p.updated ? new Date(p.updated).getTime() : null,
        url: M365_URL,
      };
    });

  const status = worstOf(activeIncidents.map((i) => i.status));
  return buildProvider('m365', 'Microsoft 365', status, [], activeIncidents, fetched.fetchedAt);
}

// ── Xactus (credit only) ─────────────────────────────────────────────────────
// Xactus, a mortgage credit reporting company, groups its Statuspage
// components into Credit, Income, Identity, Property and Platform & Access.
// Only credit matters here: the Credit group's components (including each
// bureau connection, e.g. "Credit - Experian"), plus incidents and
// maintenance tagged with one of them or, when untagged, naming credit or a
// bureau. Everything else on the page is ignored.

const CREDIT_WORDS = /\b(credit|equifax|experian|trans\s?union)\b/i;

function normaliseXactus(fetched) {
  const name = 'Xactus (Credit)';
  if (!fetched.raw) return buildProvider('xactus', name, 'unknown', [], [], fetched.fetchedAt);

  const { components, incidents, maintenances } = fetched.raw;
  const credit = components.filter((c) =>
    (c.group ? /^credit$/i.test(c.group) : false) || /^credit\b/i.test(c.name));
  // No credit components: Xactus changed its page, so don't claim "operational".
  if (credit.length === 0) return buildProvider('xactus', name, 'unknown', [], [], fetched.fetchedAt);

  const creditNames = new Set(credit.map((c) => c.name));
  const isCredit = (item) => {
    const tags = item.components || [];
    return tags.length > 0 ? tags.some((t) => creditNames.has(t)) : CREDIT_WORDS.test(item.name || '');
  };

  const activeIncidents = incidents.filter(isCredit).map((i) => ({
    id: String(i.id),
    title: i.name,
    status: STATUSPAGE_IMPACT[i.impact] || 'degraded',
    affectedRegions: (i.components || []).filter((t) => creditNames.has(t)),
    startedAt: i.created ? new Date(i.created).getTime() : null,
    updatedAt: i.updated ? new Date(i.updated).getTime() : null,
    url: i.url || null,
  }));

  const componentStatuses = credit.map((c) => STATUSPAGE_COMPONENT[c.status] || 'operational');
  const status = worstOf([...componentStatuses, ...activeIncidents.map((i) => i.status)]);

  return {
    ...buildProvider('xactus', name, status, [], activeIncidents, fetched.fetchedAt),
    maintenance: maintenances.filter(isCredit).map((m) => ({
      id: String(m.id), title: m.name, starts: m.starts, ends: m.ends, url: m.url,
    })),
  };
}

// ── Cotality (CoreLogic) ─────────────────────────────────────────────────────

const COTALITY_URL = 'https://platformstatus.corelogic.com/';

function normaliseCotality(fetched) {
  if (!fetched.raw) return buildProvider('cotality', 'Cotality (CoreLogic)', 'unknown', [], [], fetched.fetchedAt);

  const { overall, components, maintenances } = fetched.raw;
  const issues = components.filter((c) => c.status === 'degraded' || c.status === 'outage');

  const activeIncidents = issues.map((c) => ({
    id: c.name,
    // Use the page's own wording, e.g. "Mercury Network: Degraded performance".
    title: `${c.name}: ${c.label || (c.status === 'outage' ? 'Outage' : 'Degraded performance')}`,
    status: c.status,
    affectedRegions: [c.name],
    startedAt: null,
    url: COTALITY_URL,
  }));

  const headline = overall === 'maintenance' ? 'operational' : overall;
  const status = worstOf([headline, ...activeIncidents.map((i) => i.status)]);

  return {
    ...buildProvider('cotality', 'Cotality (CoreLogic)', status, [], activeIncidents, fetched.fetchedAt),
    maintenance: maintenances.map((m) => ({ id: m.title, title: m.title, starts: null, ends: null })),
  };
}

// ── ICE Mortgage Technology ──────────────────────────────────────────────────

// ICE lists one alert per segment, so the same window appears once for each
// segment (e.g. Customer Acquisition and Loan Manufacturing). Merge windows
// that share a start and end time into one row.
function mergeWindows(windows) {
  const byWindow = new Map();
  for (const m of windows) {
    const key = `${m.starts}|${m.ends}`;
    const [segment, ...rest] = m.title.split(': ');
    const subject = rest.join(': ') || m.title;
    if (!byWindow.has(key)) {
      byWindow.set(key, { id: key, starts: m.starts, ends: m.ends, subject, segments: [], affected: [] });
    }
    const entry = byWindow.get(key);
    if (!entry.segments.includes(segment)) entry.segments.push(segment);
    for (const a of m.affected || []) if (!entry.affected.includes(a)) entry.affected.push(a);
  }
  return [...byWindow.values()].map((e) => ({
    id: e.id,
    title: `${e.segments.join(' · ')}: ${e.subject}`,
    starts: e.starts,
    ends: e.ends,
    affected: e.affected,
  }));
}

function normaliseICE(fetched) {
  if (!fetched.raw) return buildProvider('ice', 'ICE Mortgage Technology', 'unknown', [], [], fetched.fetchedAt);

  const activeIncidents = fetched.raw.incidents.map((i) => ({
    id: i.id,
    title: i.title,
    status: i.severity,
    affectedRegions: i.services,
    startedAt: i.updated ? new Date(i.updated).getTime() : null,
    url: i.url,
    detail: i.detail,
  }));

  const overall = activeIncidents.length > 0
    ? worstOf(activeIncidents.map((i) => i.status))
    : 'operational';

  return {
    ...buildProvider('ice', 'ICE Mortgage Technology', overall, [], activeIncidents, fetched.fetchedAt),
    maintenance: mergeWindows(fetched.raw.maintenances),
    // Routine vendor notices (tips, new programs): shown under Informational,
    // never counted as incidents. Newest first.
    notices: (fetched.raw.notices || [])
      .map((n) => ({
        id: n.id,
        title: n.title,
        posted: n.posted ? new Date(n.posted).getTime() : null,
        url: n.url || null,
      }))
      .sort((a, b) => (b.posted || 0) - (a.posted || 0)),
  };
}

const NORMALISERS = [
  { id: 'aws',        fn: normaliseAWS },
  { id: 'gcp',        fn: normaliseGCP },
  { id: 'azure',      fn: normaliseAzure },
  { id: 'm365',       fn: normaliseM365 },
  { id: 'cloudflare', fn: normaliseCloudflare },
  { id: 'snapdocs',   fn: normaliseStatuspage('snapdocs', 'Snapdocs') },
  { id: 'cotality',   fn: normaliseCotality },
  { id: 'blend',      fn: normaliseStatuspage('blend', 'Blend') },
  { id: 'ice',        fn: normaliseICE },
  { id: 'xactus',     fn: normaliseXactus },
];

function normalise(rawResults) {
  // Each provider is isolated: a malformed payload from one provider marks
  // only that provider "unknown" instead of failing the whole poll.
  const providers = NORMALISERS.map(({ id, fn }) => {
    let provider;
    try {
      provider = fn(rawResults[id] || { raw: null });
    } catch (err) {
      console.error(`[normaliser] ${id} failed:`, err.message);
      provider = fn({ raw: null });
    }
    // Say why a provider is unknown (e.g. a timeout), without stack traces.
    const error = rawResults[id]?.error;
    if (provider.status === 'unknown' && error) provider.error = String(error).slice(0, 200);
    return provider;
  });

  return {
    overall: computeOverall(providers),
    providers,
    polledAt: Date.now(),
  };
}

// ── Hidden incidents (marked by the user as not affecting them) ──────────────

function incidentKey(provider, incidentId) {
  return `${provider}:${incidentId}`;
}

/**
 * Remove hidden incidents from a normalised result and recompute health, so
 * there is a single, dynamic Overall Cloud Health Status. With nothing hidden
 * the result is identical to the provider-reported health.
 *
 * A provider's status is only recomputed when at least one of its incidents is
 * hidden; it then becomes the worst of its remaining incidents (or operational
 * if none remain). Unknown stays unknown. The input is not mutated.
 *
 * @param {object} result   output of normalise()
 * @param {Map<string, number>} hidden  incidentKey → hiddenAt timestamp
 */
// An open incident the vendor hasn't updated in this long is probably
// forgotten on their status page. It stays listed, labelled, but is left out
// of the provider's status and Overall Cloud Health.
const STALE_AFTER_MS = 10 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function markStale(inc, now) {
  const updated = Number(inc.updatedAt);
  if (!updated || now - updated < STALE_AFTER_MS) return inc;
  return { ...inc, stale: true, daysSinceUpdate: Math.floor((now - updated) / DAY_MS) };
}

// Health as the user sees it: hidden incidents ("doesn't affect me") and
// stale incidents don't count. Hidden ones are listed separately so the
// dashboard can show them greyed out with Unhide.
function excludeHidden(result, hidden = new Map(), now = Date.now()) {
  let hiddenCount = 0;
  let staleCount = 0;
  const hiddenIncidents = [];

  const providers = result.providers.map((p) => {
    const incidents = p.activeIncidents.map((inc) => markStale(inc, now));
    const visible = incidents.filter((inc) => !hidden.has(incidentKey(p.id, inc.id)));
    const removed = incidents.length - visible.length;
    const counted = visible.filter((inc) => !inc.stale);
    const stale = visible.length - counted.length;
    if (removed === 0 && stale === 0) return p;

    hiddenCount += removed;
    staleCount += stale;
    for (const inc of incidents) {
      const hiddenAt = hidden.get(incidentKey(p.id, inc.id));
      if (hiddenAt !== undefined) {
        hiddenIncidents.push({ ...inc, provider: p.id, providerName: p.name, hiddenAt });
      }
    }

    const status = p.status === 'unknown'
      ? 'unknown'
      : (counted.length > 0 ? worstOf(counted.map((i) => i.status)) : 'operational');

    return {
      ...p,
      status,
      emoji: STATUS_EMOJI[status] || '❓',
      score: STATUS_SCORE[status] ?? 0.5,
      activeIncidents: visible,
    };
  });

  return {
    overall: computeOverall(providers),
    hiddenCount,
    staleCount,
    hiddenIncidents,
    providers,
    polledAt: result.polledAt,
  };
}

// Every provider the dashboard knows about. Routes validate against this so a
// new provider can be hidden and filtered without touching each route.
const PROVIDER_IDS = NORMALISERS.map((n) => n.id);

module.exports = { normalise, excludeHidden, STALE_AFTER_MS, incidentKey, STATUS_EMOJI, STATUS_SCORE, worstOf, PROVIDER_IDS };
