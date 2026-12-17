'use strict';

const { formatLocalTime } = require('../../src/notifications/email');

describe('formatLocalTime', () => {
  it('writes winter times in Pacific time with no zone label', () => {
    expect(formatLocalTime('2026-12-17T01:45:00Z')).toBe('December 16, 2026 5:45 PM');
  });

  it('follows daylight saving time in summer', () => {
    expect(formatLocalTime('2026-07-01T19:30:00Z')).toBe('July 1, 2026 12:30 PM');
  });
});
