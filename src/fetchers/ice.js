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
const USER_AGENT = 'cloud-status-dashboard/1.0';

const SEVERITY = {
  'Critical Issue': 'outage',
  'Systems Affected': 'degraded',
};
const MAX_FEEDS = 10;
const DETAIL_CHARS = 280;
const RECENT_MS = 72 * 60 * 60 * 1000;
const RESOLVED_RE = /\bresolved\b/i;
const INFORMATIONAL_RE = /\bnew\b.*(\bprograms?\s+added\b|\bloan limits\b)/i;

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

// The feed is a history, so keep items that look live: not RESOLVED, not an
// informational "new programs / loan limits" notice, and updated in the last 72h.
// These title rules are heuristics.
async function fetchPlatformIncidents(platform) {
  const feed = await rss.parseURL(RSS_BASE + platform.uniqueId);
  const name = platform.name.trim().toLowerCase();
  const cutoff = Date.now() - RECENT_MS;

  return (feed.items || [])
    .filter((item) => {
      const t = (item.title || '').trim();
      const lower = t.toLowerCase();
      if (!t || lower === name || lower === `${name} - systems affected`) return false;
      if (RESOLVED_RE.test(t) || INFORMATIONAL_RE.test(t)) return false;
      const when = item.pubDate || item.isoDate;
      return when ? new Date(when).getTime() >= cutoff : false;
    })
    .map((item) => ({
      id: `${platform.uniqueId}|${item.title.trim()}`,
      title: item.title.trim(),
      services: [platform.name],
      updated: item.pubDate || item.isoDate || null,
      detail: trimDetail(item.contentSnippet || item.content),
      severity: platform.severity,
      url: item.link || null,
    }));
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
        if (severity) flagged.push({ uniqueId: p.uniqueId, name: p.name, severity, label });
      }
    }

    // A failed feed still reports the platform as affected, so an RSS error
    // cannot hide a live issue.
    const feeds = await Promise.allSettled(
      flagged.slice(0, MAX_FEEDS).map((p) => fetchPlatformIncidents(p))
    );

    const incidents = [];
    feeds.forEach((res, i) => {
      const p = flagged[i];
      if (res.status === 'fulfilled' && res.value.length > 0) {
        incidents.push(...res.value);
      } else {
        incidents.push({
          id: `${p.uniqueId}|${p.label}`,
          title: `${p.name}: ${p.label}`,
          services: [p.name],
          updated: null,
          detail: null,
          severity: p.severity,
          url: null,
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

    return { raw: { incidents, maintenances }, fetchedAt: Date.now() };
  } catch (err) {
    return { raw: null, error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchICE;
