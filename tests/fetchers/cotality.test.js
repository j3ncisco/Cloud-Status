'use strict';

const fetchCotality = require('../../src/fetchers/cotality');
const { normalise } = require('../../src/normaliser');

// Trimmed from the live page: a group heading wraps its name in an icon link
// and an inline <script>, which must not end up in the component name.
const GROUP = (name, state, label) => `
  <h3>
    <span id="c308"><a class="toggle-components-link" data-component-id="c308"><svg><rect/></svg></a>
      <script >
        document.addEventListener('DOMContentLoaded', function() {
          var selector = '.toggle-components-link[data-component-id="c308"]'
        });
      </script>
    </span>
    ${name}  </h3>
  <h4 class="status-title ${state}">${label}</h4>`;

const PAGE = `
  <div class="overall-status notice"><h1>Warnings in some systems</h1></div>
  ${GROUP('Mercury Network', 'notice', 'Degraded performance')}
  <h3>Customer Login </h3><h4 class="status-title ok">Operational</h4>
  <h3>Integrations: PDS / Quality &amp; Valuation Products <span class="tooltip question-mark" data-tooltip-content="#component_7d2c">?</span></h3>
  <h4 class="status-title error">Major outage</h4>`;

function mockPage(html) {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => html });
}

afterEach(() => { delete global.fetch; });

describe('fetchCotality', () => {
  test('component names leave out inline scripts and icons', async () => {
    mockPage(PAGE);
    const { raw } = await fetchCotality();
    expect(raw.overall).toBe('degraded');
    expect(raw.components).toEqual([
      { name: 'Mercury Network', status: 'degraded', label: 'Degraded performance' },
      { name: 'Customer Login', status: 'operational', label: 'Operational' },
      { name: 'Integrations: PDS / Quality & Valuation Products', status: 'outage', label: 'Major outage' },
    ]);
  });

  test('a changed layout shows as an error, not operational', async () => {
    mockPage('<html><body>new design</body></html>');
    const result = await fetchCotality();
    expect(result.raw).toBeNull();
    expect(result.error).toMatch(/layout/);
  });
});

describe('Cotality incidents', () => {
  test('read like the status page and link to it', async () => {
    mockPage(PAGE);
    const fetched = await fetchCotality();
    const cotality = normalise({ cotality: fetched }).providers.find((p) => p.id === 'cotality');
    expect(cotality.status).toBe('outage');
    expect(cotality.activeIncidents.map((i) => i.title)).toEqual([
      'Mercury Network: Degraded performance',
      'Integrations: PDS / Quality & Valuation Products: Major outage',
    ]);
    expect(cotality.activeIncidents[0].url).toBe('https://platformstatus.corelogic.com/');
  });
});
