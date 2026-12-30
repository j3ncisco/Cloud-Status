// Turns a vendor's incident title into the team's summary wording, e.g.
//   "Blend Support Chat Temporarily Unavailable" →
//   "Blend has reported that its support chat service is temporarily
//    unavailable. Their team is actively working to resolve the issue and
//    will provide updates as additional information becomes available."
// Plain rules, no AI: anything they can't read falls back to quoting the
// vendor's title, and the person can still edit the text before copying.

export const SUMMARY_CLOSING = 'Their team is actively working to resolve the issue '
  + 'and will provide updates as additional information becomes available.';

// Everyday words in status titles. Only these are lowercased when a Title
// Case heading becomes part of a sentence; anything else (Durable Objects,
// Freddie Mac, Encompass, HTTP) keeps the vendor's capitals.
const COMMON = new Set(`
  a an the and or of in on at to for with from by across into some few multiple all any
  is are be being not currently temporarily intermittent intermittently partial major minor
  increased elevated high slow slower reduced degraded unavailable down offline delayed
  latency errors error issues issue problems problem disruption disruptions outage outages
  delays delay failures failure timeouts timeout response responses times time performance
  network service services system systems support chat login logins sign-in email emails
  sending setup access connectivity loading load page pages website portal dashboard api
  apis requests request processing delivery transfer orders order reports report credit
  reissue reissues pulls pull submission submissions upload uploads downloads download
  documents document data sync users user customers customer some locations location region
  regions datacenter datacenters data center centers real-time metrics features feature
  functionality integrations integration launching search payments payment notifications
  affecting impacting affected impacted experiencing receiving returning producing
  maintenance scheduled update updates mobile app apps web incorrect geo downstream pricing
`.trim().split(/\s+/));

// Head nouns that take "a"/"an" when singular: "a login issue".
const SINGULAR_HEADS = new Set(['issue', 'disruption', 'outage', 'error', 'problem',
  'incident', 'delay', 'failure', 'slowdown', 'interruption']);
const COMPLEMENT_START = /^(in|for|with|affecting|impacting|across|at|on|when|during|to|from)$/i;

// Cotality-style component states: "Mercury Network: Partial outage".
const COMPONENT_STATE = [
  [/^degraded( performance)?$/i, 'is experiencing degraded performance'],
  [/^partial outage$/i, 'is experiencing a partial outage'],
  [/^major outage$/i, 'is experiencing a major outage'],
  [/^(systems? affected|issues?)$/i, 'is experiencing issues'],
  [/^(scheduled )?maintenance$/i, 'is undergoing maintenance'],
  [/^under maintenance$/i, 'is undergoing maintenance'],
];

const lc = (w) => (COMMON.has(w.toLowerCase()) ? w.toLowerCase() : w);
// Sentence-case a heading word by word, keeping names and acronyms.
const sentenceCase = (s) => s.split(/(\s+)/).map((w) => (/^\s+$/.test(w) ? w : lc(w))).join('');
const withArticle = (s) => (/^[aeiou]/i.test(s) ? `an ${s}` : `a ${s}`);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The names the team uses in emails.
const SHORT_NAMES = { 'Amazon Web Services': 'AWS', 'ICE Mortgage Technology': 'ICE' };

/** "Cotality (CoreLogic)" → "Cotality"; "Amazon Web Services" → "AWS". */
export function vendorName(incident) {
  const name = String(incident.providerName || incident.provider || 'The vendor')
    .replace(/\s*\([^)]*\)\s*$/, '').trim();
  return SHORT_NAMES[name] || name;
}

// Drop the vendor's own name from the front: "Blend Support Chat" → "Support Chat".
function stripVendor(text, vendor, aliases) {
  for (const v of [vendor, ...aliases]) {
    const m = new RegExp(`^${escapeRe(v)}\\s+`, 'i').exec(text);
    if (m) return { text: text.slice(m[0].length), stripped: true };
  }
  return { text, stripped: false };
}

// "a login issue", "issues", "a Freddie Mac credit reissue disruption".
function nounPhrase(text) {
  const words = sentenceCase(text).split(/\s+/);
  let head = words.findIndex((w) => COMPLEMENT_START.test(w));
  head = head === -1 ? words.length - 1 : head - 1;
  const phrase = words.join(' ');
  return SINGULAR_HEADS.has((words[head] || '').toLowerCase()) ? withArticle(phrase) : phrase;
}

/**
 * The clause after "<Vendor> has reported that", or null when the title
 * isn't one these rules can read. `subject` is who it happens to: "it" (the
 * vendor) or a product named in the title.
 */
function clause(text, { subject, vendor, aliases }) {
  const t = text.replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim();
  if (!t) return null;

  // "<X> (is) temporarily unavailable (in Y)"
  let m = /^(.+?)\s+(?:is\s+|are\s+)?((?:currently|temporarily|intermittently)\s+)?(unavailable|down|offline|degraded|delayed)\b(.*)$/i.exec(t);
  if (m) {
    const { text: rest, stripped } = stripVendor(m[1], vendor, aliases);
    let who;
    if (stripped) {
      const generic = rest.split(/\s+/).every((w) => COMMON.has(w.toLowerCase()));
      const name = generic ? rest.toLowerCase() : rest;
      who = `its ${name}${generic && !/services?$/i.test(name) ? ' service' : ''}`;
    } else {
      who = sentenceCase(rest).replace(/^\w/, (c) => (COMMON.has(rest.split(' ')[0].toLowerCase()) ? c.toLowerCase() : c));
    }
    const verb = /s$/i.test(who) && !/(service|access|status)$/i.test(who) ? 'are' : 'is';
    return `${who} ${verb} ${(m[2] || '').toLowerCase()}${m[3].toLowerCase()}${sentenceCase(m[4])}`;
  }

  // Already a sentence: "<X> experiencing issues", "<X> returning 503 errors",
  // "Changes to Workers are not producing events".
  m = /^(.+?)\s+((?:is|are)\s+(?:not\s+)?)?(experiencing|returning|receiving|producing|seeing|reporting|failing)\b(.*)$/i.exec(t);
  if (m && m[1].split(/\s+/).length <= 8) {
    const who = sentenceCase(m[1]).replace(/^(Changes|Some|Users|Customers)\b/, (w) => w.toLowerCase());
    const aux = m[2] ? m[2].toLowerCase() : `${/s$/i.test(m[1]) && !/(service|access|status)$/i.test(m[1]) ? 'are' : 'is'} `;
    return `${who} ${aux}${m[3].toLowerCase()}${sentenceCase(m[4])}`;
  }

  // "Error Send Docs to Partner Flow" → "errors with Send Docs to Partner Flow"
  m = /^errors?\s+(?!in\b|for\b|with\b|on\b)(.+)$/i.exec(t);
  if (m) return `${subject} is experiencing errors with ${m[1]}`;

  // Headings naming a problem: "Increased HTTP Response Times",
  // "Encompass Login Issue", "Issues affecting eNote ...".
  const { text: rest } = stripVendor(t, vendor, aliases);
  if (/\b(issues?|errors?|latency|disruptions?|outages?|delays?|failures?|problems?|incorrect|increased|elevated|degraded|slow(ness)?|timeouts?|interruptions?)\b/i.test(rest)) {
    return `${subject} is experiencing ${nounPhrase(rest)}`;
  }
  if (/^(scheduled\s+)?maintenance$/i.test(rest)) return `${subject} is undergoing maintenance`;
  return null;
}

/**
 * The opening sentence and the closing one, ready for the email's Summary.
 * incident: { provider, providerName, title, affectedRegions }
 */
export function writeSummary(incident) {
  const vendor = vendorName(incident);
  const aliases = [String(incident.provider || '')].filter((a) => a && a.length > 2);
  let title = String(incident.title || '').replace(/^service impact:\s*/i, '').trim();
  let opening = null;

  // "Product: State" (Cotality) — a component and its state.
  const colon = /^([^:]{2,60}):\s*(.{2,80})$/.exec(title);
  if (colon) {
    const [, product, state] = colon;
    const known = COMPONENT_STATE.find(([re]) => re.test(state.trim()));
    if (known) opening = `${product.trim()} ${known[1]}`;
    else opening = clause(state, { subject: product.trim(), vendor, aliases });
  }

  // "Product - Detail" (ICE): the last part says what's wrong.
  if (!opening && / - /.test(title)) {
    const parts = title.split(/\s+-\s+/);
    const product = parts[0].trim();
    let detail = parts[parts.length - 1].replace(/\s+\d{1,2}\/\d{1,2}\/\d{2,4}$/, '').trim();
    detail = detail.replace(new RegExp(`^${escapeRe(product)}\\s+`, 'i'), '');
    opening = clause(detail, { subject: product, vendor, aliases })
      || `${product} is experiencing an issue affecting ${detail}`;
  }

  if (!opening) opening = clause(title, { subject: 'it', vendor, aliases });

  const first = opening
    ? `${vendor} has reported that ${opening}.`
    : `${vendor} has reported an issue: ${title.replace(/[.\s]+$/, '')}.`;
  return `${first} ${SUMMARY_CLOSING}`;
}
