'use strict';

// Global fetch mock — Node 18+ has native fetch, but we mock it for tests.
// Individual test files override global.fetch per-test with jest.fn().
beforeEach(() => {
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
});
