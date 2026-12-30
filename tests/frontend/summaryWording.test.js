// The email Summary wording (public/js/summaryWording.js is a browser ES
// module, so it is run in a child Node process).
const { execFileSync } = require('child_process');
const path = require('path');

const MODULE = path.join(__dirname, '../../public/js/summaryWording.js');

function summaries(incidents) {
  const script = `import { writeSummary } from ${JSON.stringify(MODULE)};
    const list = JSON.parse(process.argv[1]);
    process.stdout.write(JSON.stringify(list.map((i) => writeSummary(i))));`;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script, JSON.stringify(incidents)],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out).map((s) => s.replace(/ Their team is actively working.*$/, ''));
}

const CLOSING = 'Their team is actively working to resolve the issue and will provide updates as additional information becomes available.';

const CASES = [
  [{ provider: 'blend', providerName: 'Blend', title: 'Blend Support Chat Temporarily Unavailable' },
    'Blend has reported that its support chat service is temporarily unavailable.'],
  [{ provider: 'cotality', providerName: 'Cotality (CoreLogic)', title: 'Mercury Network: Partial outage' },
    'Cotality has reported that Mercury Network is experiencing a partial outage.'],
  [{ provider: 'cotality', providerName: 'Cotality (CoreLogic)', title: 'UCDP: Degraded performance' },
    'Cotality has reported that UCDP is experiencing degraded performance.'],
  [{ provider: 'ice', providerName: 'ICE Mortgage Technology', title: 'Encompass - Encompass Login Issue' },
    'ICE has reported that Encompass is experiencing a login issue.'],
  [{ provider: 'ice', providerName: 'ICE Mortgage Technology', title: 'ICE Product and Pricing Engine - Gateway - Pricing Currently Unavailable in ICE PPE' },
    'ICE has reported that pricing is currently unavailable in ICE PPE.'],
  [{ provider: 'ice', providerName: 'ICE Mortgage Technology', title: 'Encompass - DUO users receiving an error message when trying to login to Encompass' },
    'ICE has reported that DUO users are receiving an error message when trying to login to Encompass.'],
  [{ provider: 'cloudflare', providerName: 'Cloudflare', title: 'Increased HTTP Response Times' },
    'Cloudflare has reported that it is experiencing increased HTTP response times.'],
  [{ provider: 'cloudflare', providerName: 'Cloudflare', title: 'Cloudflare Email Sending Setup Issues' },
    'Cloudflare has reported that it is experiencing email sending setup issues.'],
  [{ provider: 'xactus', providerName: 'Xactus (Credit)', title: 'Freddie Mac Credit Reissue Disruption' },
    'Xactus has reported that it is experiencing a Freddie Mac credit reissue disruption.'],
  [{ provider: 'aws', providerName: 'Amazon Web Services', title: 'Service impact: Amazon Connect Real-Time Metrics Issue in EU-CENTRAL-1 Region' },
    'AWS has reported that it is experiencing an Amazon Connect real-time metrics issue in EU-CENTRAL-1 region.'],
  // Titles the rules can't read quote the vendor's title.
  [{ provider: 'gcp', providerName: 'Google Cloud', title: 'Vertex AI Gemini API' },
    'Google Cloud has reported an issue: Vertex AI Gemini API.'],
];

describe('email Summary wording', () => {
  const results = summaries(CASES.map(([incident]) => incident));
  test.each(CASES.map(([incident, expected], n) => [incident.title, expected, n]))('%s', (_title, expected, n) => {
    expect(results[n]).toBe(expected);
  });

  test('always ends with the team\'s closing sentence', () => {
    const script = `import { writeSummary } from ${JSON.stringify(MODULE)};
      process.stdout.write(writeSummary({ provider: 'blend', providerName: 'Blend', title: 'Anything' }));`;
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
    expect(out.endsWith(CLOSING)).toBe(true);
  });
});
