'use strict';

const RSSParser = require('rss-parser');

const TIMEOUT_MS = 12000;
const FEED_URL = 'https://status.azure.com/en-us/status/feed/';

function isResolved(title) {
  const t = title.toLowerCase();
  return (
    t.startsWith('[resolved]') ||
    t.includes('\u2013 resolved') ||
    t.includes('- resolved') ||
    t.includes('rca -') ||
    t.startsWith('rca \u2013')
  );
}

async function fetchAzureStatus() {
  try {
    const parser = new RSSParser({
      timeout: TIMEOUT_MS,
      headers: { 'User-Agent': 'cloud-status-dashboard/1.0' },
    });
    const feed = await parser.parseURL(FEED_URL);
    const active = (feed.items || []).filter((item) => !isResolved(item.title || ''));

    return { raw: { active }, fetchedAt: Date.now() };
  } catch (err) {
    return { raw: null, error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchAzureStatus;
