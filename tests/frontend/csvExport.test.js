// Resolved Incidents CSV (public/js/csvExport.js is a browser ES module, so
// it is run in a child Node process with the Pacific time zone).
const { execFileSync } = require('child_process');
const path = require('path');

const MODULE = path.join(__dirname, '../../public/js/csvExport.js');

function run(expr, data) {
  const script = `import * as m from ${JSON.stringify(MODULE)};
    const data = JSON.parse(process.argv[1]);
    process.stdout.write(JSON.stringify(${expr}));`;
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script, JSON.stringify(data)],
    { encoding: 'utf8', env: { ...process.env, TZ: 'America/Los_Angeles' }, stdio: ['ignore', 'pipe', 'ignore'] }));
}

const INCIDENT = {
  provider: 'blend', title: 'Issues affecting "eNote"', status: 'degraded',
  affectedRegions: ['Blend Close', 'Lending Platform'],
  startedAt: Date.UTC(2026, 11, 12, 0, 52), resolvedAt: Date.UTC(2026, 11, 15, 0, 52),
  hiddenAt: null, url: 'https://stspg.io/x',
};

describe('Resolved Incidents CSV', () => {
  test('one row per incident under the header, with names, local times and quotes escaped', () => {
    const lines = run('m.toCsv(data, { blend: "Blend" }).trim().split("\\r\\n")', [INCIDENT]);
    expect(lines).toEqual([
      '"Provider","Incident","Services affected","Severity","Started","Resolved","Duration","Affects me","Link"',
      '"Blend","Issues affecting ""eNote""","Blend Close; Lending Platform","Degraded","2026-12-11 4:52 PM","2026-12-14 4:52 PM","3d","Yes","https://stspg.io/x"',
    ]);
  });

  test('an incident marked "doesn\'t affect me" exports as No', () => {
    const lines = run('m.toCsv(data).trim().split("\\r\\n")', [{ ...INCIDENT, hiddenAt: 1 }]);
    expect(lines[1]).toMatch(/,"No","https:/);
  });

  test('a title that looks like a spreadsheet formula is not run as one', () => {
    const lines = run('m.toCsv(data).trim().split("\\r\\n")', [{ ...INCIDENT, title: '=HYPERLINK("x")' }]);
    expect(lines[1]).toContain('"\'=HYPERLINK(""x"")"');
  });

  test('no incidents: just the header', () => {
    expect(run('m.toCsv(data).trim().split("\\r\\n").length', [])).toBe(1);
  });

  test('the file name names the filters', () => {
    expect(run('m.csvFileName(data, new Date(2026, 11, 30))', { provider: 'blend', affects: 'me' }))
      .toBe('resolved-incidents-blend-affects-me-2026-12-30.csv');
    expect(run('m.csvFileName(data, new Date(2026, 11, 30))', {})).toBe('resolved-incidents-2026-12-30.csv');
  });
});
