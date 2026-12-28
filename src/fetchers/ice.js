'use strict';

// ICE Mortgage Technology. Two unauthenticated sources:
//  1. Summary JSON: flags each platform with a live systemStatus
//     ("Systems Affected" / "Critical Issue") and lists scheduled maintenance.
//  2. Per-platform RSS (status-center/rss/<platform-id>): the incident text.
//     Fetched only for flagged platforms, so each poll costs 1 + N requests.

const Parser = require('rss-parser');

const TIMEOUT_MS = 12000;
const SUMMARY_URL = 'https://www.ice.com/api/notifications/public/status-center/ice/summary';
const RSS_BASE = 'https://www.ice.com/api/notifications/public/status-center/rss/';
// ICE's posts have no link of their own; the feed points at ICE's status page.
const STATUS_PAGE = 'https://www.ice.com/status';
const USER_AGENT = 'cloud-status-dashboard/1.0';

const SEVERITY = {
  'Critical Issue': 'outage',
  'Systems Affected': 'degraded',
};
// ICE also posts real incidents under "Informational Message" (e.g. the
// Encompass HUD service outage), next to routine notices such as new PPE
// programs. These platforms are read like the others, but only feed items that
// survive the filters below count, and the label alone never raises an incident.
const INFORMATIONAL_LABEL = 'Informational Message';
const MAX_FEEDS = 10;
const DETAIL_CHARS = 280;
const RECENT_MS = 72 * 60 * 60 * 1000;
// A post within this long of the feed's header item belongs to the current alert.
const ALERT_MATCH_MS = 5 * 60 * 1000;
const RESOLVED_RE = /\bresolved\b/i;
const INFORMATIONAL_RE = /\bnew\b.*(\bprograms?\s+added\b|\bloan limits\b)/i;
// Under an "Informational Message", an item only counts as an incident when
// its title or text reads like one. Tips and how-to notes (e.g. "FHLB - How
// To Get Cash Spec Pricing For Your Bank") are left out.
const INCIDENT_RE = /\b(outages?|down|unavailable|degraded|disruptions?|interruptions?|intermittent(ly)?|errors?|fail(ure|ures|ing|ed)?|delay(s|ed)?|latency|slow(ness)?|investigating|impact(ed|ing)?|unable|not (working|loading|available|responding))\b/i;

const rss = new Parser({ timeout: TIMEOUT_MS, headers: { 'User-Agent': USER_AGENT } });

function stripTags(text) {
  return String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function trimDetail(text) {
  const t = stripTags(text);
  return t.length > DETAIL_CHARS ? `${t.slice(0, DETAIL_CHARS).trimEnd()}…` : t;
}

async function getJson(url) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// The feed is a history, so keep items that look live: not RESOLVED, and
// either updated in the last 72h or posted with ICE's current alert. ICE
// keeps a platform's alert flagged without re-dating its post, so a days-old
// post (e.g. "Luxury Mortgage 12/23/26") can still be the live one. The feed's
// header item, titled with the platform name, carries the alert's time. Of those, routine notices ("new programs", "loan
// limits", and anything on an Informational Message platform that isn't
// worded like an incident) become notices; the rest are incidents.
// These title rules are heuristics.
async function fetchPlatformItems(platform) {
  const feed = await rss.parseURL(RSS_BASE + platform.uniqueId);
  const name = platform.name.trim().toLowerCase();
  const cutoff = Date.now() - RECENT_MS;
  const source = feed.link || STATUS_PAGE;
  const header = (feed.items || []).find((item) => (item.title || '').trim().toLowerCase() === name);
  const alertTime = header ? new Date(header.pubDate || header.isoDate).getTime() : NaN;
  const isCurrentAlert = (ms) => Number.isFinite(alertTime) && Math.abs(ms - alertTime) <= ALERT_MATCH_MS;
  const incidents = [];
  const notices = [];

  for (const item of feed.items || []) {
    const t = (item.title || '').trim();
    const lower = t.toLowerCase();
    if (!t || lower === name || lower === `${name} - systems affected`) continue;
    if (RESOLVED_RE.test(t)) continue;
    const when = item.pubDate || item.isoDate;
    if (!when) continue;
    const ms = new Date(when).getTime();
    if (ms < cutoff && !isCurrentAlert(ms)) continue;

    const text = `${t} ${stripTags(item.contentSnippet || item.content)}`;
    const isNotice = INFORMATIONAL_RE.test(t) || (platform.informational && !INCIDENT_RE.test(text));
    if (isNotice) {
      notices.push({
        id: `${platform.uniqueId}|${t}`,
        title: t,
        services: [platform.name],
        posted: when,
        url: item.link || source,
      });
    } else {
      incidents.push({
        id: `${platform.uniqueId}|${t}`,
        title: t,
        services: [platform.name],
        updated: when,
        detail: trimDetail(item.contentSnippet || item.content),
        severity: platform.severity,
        url: item.link || source,
      });
    }
  }
  return { incidents, notices };
}

async function fetchICE() {
  try {
    const data = await getJson(SUMMARY_URL);
    const unit = (data.majorBusinessUnits || []).find((b) => b.uniqueId === 'mortgage-technology');
    if (!unit) throw new Error('Mortgage Technology section missing');

    const flagged = [];
    for (const seg of unit.segments || []) {
      for (const p of seg.platforms || []) {
        const label = p.systemStatus?.severity?.label;
        const severity = label && SEVERITY[label];
        if (severity) {
          flagged.push({ uniqueId: p.uniqueId, name: p.name, severity, label });
        } else if (label === INFORMATIONAL_LABEL) {
          flagged.push({ uniqueId: p.uniqueId, name: p.name, severity: 'degraded', label, informational: true });
        }
      }
    }

    // A failed feed still reports the platform as affected, so an RSS error
    // cannot hide a live issue.
    // Real severities first, so informational platforms never crowd them out.
    flagged.sort((a, b) => Number(Boolean(a.informational)) - Number(Boolean(b.informational)));
    const feeds = await Promise.allSettled(
      flagged.slice(0, MAX_FEEDS).map((p) => fetchPlatformItems(p))
    );

    const incidents = [];
    const notices = [];
    feeds.forEach((res, i) => {
      const p = flagged[i];
      if (res.status === 'fulfilled') notices.push(...res.value.notices);
      if (res.status === 'fulfilled' && res.value.incidents.length > 0) {
        incidents.push(...res.value.incidents);
      } else if (!p.informational) {
        incidents.push({
          id: `${p.uniqueId}|${p.label}`,
          title: `${p.name}: ${p.label}`,
          services: [p.name],
          updated: null,
          detail: null,
          severity: p.severity,
          url: STATUS_PAGE,
        });
      }
    });

    const now = Date.now();
    const maintenances = (unit.maintenanceAlerts || [])
      .filter((a) => a.endDate > now)
      .sort((a, b) => a.startDate - b.startDate)
      .map((a) => ({
        id: `${a.segmentName}|${a.startDate}`,
        title: `${a.segmentName}: ${a.subject}`,
        starts: new Date(a.startDate).toISOString(),
        ends: new Date(a.endDate).toISOString(),
        affected: a.affectedPlatforms || [],
      }));

    return { raw: { incidents, notices, maintenances }, fetchedAt: Date.now() };
  } catch (err) {
    return { raw: null, error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchICE;
