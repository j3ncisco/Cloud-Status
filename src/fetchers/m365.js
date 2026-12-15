'use strict';

// Microsoft 365 public status (https://status.cloud.microsoft/). The page's
// JSON comes from an undocumented API: /api/posts/mac is the single post for
// business Microsoft 365, which Microsoft updates only for widespread
// incidents, especially ones that keep admins out of Service health in the
// admin center. Tenant-specific health needs the Microsoft Graph Service
// Communications API and an admin-approved app, which this does not use.

const TIMEOUT_MS = 12000;
const PAGE_URL = 'https://status.cloud.microsoft/';
const POST_URL = 'https://status.cloud.microsoft/api/posts/mac';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };

function stripTags(html) {
  return String(html || '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e) => ENTITIES[e])
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchM365() {
  try {
    const res = await fetch(POST_URL, {
      headers: { Accept: 'application/json', 'User-Agent': 'cloud-status-dashboard/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    // One post object (an array is accepted too, should Microsoft list several).
    const posts = (Array.isArray(data) ? data : [data]).filter((p) => p && typeof p.Status === 'string');
    if (posts.length === 0) throw new Error('Unexpected response');

    return {
      raw: {
        posts: posts.map((p) => ({
          id: p.Id || null,
          status: p.Status,
          title: stripTags(p.Title),
          message: stripTags(p.Message),
          authored: p.AuthoredDateTime || null,
          updated: p.LastUpdatedTime || null,
        })),
      },
      fetchedAt: Date.now(),
    };
  } catch (err) {
    return { raw: null, error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchM365;
module.exports.PAGE_URL = PAGE_URL;
module.exports.POST_URL = POST_URL;
