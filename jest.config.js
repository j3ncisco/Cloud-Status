'use strict';

module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  collectCoverageFrom: ['src/**/*.js'],
  coverageThreshold: {
    global: { lines: 75, functions: 75 },
  },
  setupFilesAfterFramework: ['./tests/setup.js'],
};
