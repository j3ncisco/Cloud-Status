'use strict';

// Cotality (formerly CoreLogic) Platforms. Server-rendered HTML with no public
// JSON API, so this reads the overall-status class and each component's
// status class. If the markup changes the fetch fails and the provider shows
// as unknown rather than a false "operational".

const TIMEOUT_MS = 12000;
const PAGE_URL = 'https://platformstatus.corelogic.com/';

const STATUS_CLASS = {
  ok: 'operational',
  maintenance: 'maintenance',
  notice: 'degraded',
  warning: 'degraded',
  partial: 'degraded',
  error: 'outage',
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };

// Group headings carry an inline <script> and icon markup, and some names have
// a "?" tooltip, so drop those whole before removing tags, then decode the
// common entities.
function stripTags(html) {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<span class="tooltip[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e) => ENTITIES[e])
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchCotality() {
  try {
    const res = await fetch(PAGE_URL, {
      headers: { Accept: 'text/html', 'User-Agent': 'cloud-status-dashboard/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();

    const overall = html.match(/class="overall-status (\w+)"/);
    if (!overall || !(overall[1] in STATUS_CLASS)) throw new Error('Unexpected page layout');

    // Each component: <h3>…Name…</h3> … <h4 class="status-title <state>">Label</h4>
    const components = [];
    const componentRe = /<h3>([\s\S]*?)<\/h3>[\s\S]*?<h4 class="status-title (\w+)">([\s\S]*?)<\/h4>/g;
    let m;
    while ((m = componentRe.exec(html)) !== null) {
      const name = stripTags(m[1]);
      if (name) components.push({ name, status: STATUS_CLASS[m[2]] || 'unknown', label: stripTags(m[3]) });
    }

    // Scheduled maintenance notices
    const maintenances = [];
    const maintRe = /<h5 class="update-title">([\s\S]*?)<\/h5>/g;
    while ((m = maintRe.exec(html)) !== null) {
      maintenances.push({ title: stripTags(m[1]) });
    }

    return {
      raw: { overall: STATUS_CLASS[overall[1]], components, maintenances },
      fetchedAt: Date.now(),
    };
  } catch (err) {
    return { raw: null, error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchCotality;
module.exports.PAGE_URL = PAGE_URL;
module.exports.stripTags = stripTags;
