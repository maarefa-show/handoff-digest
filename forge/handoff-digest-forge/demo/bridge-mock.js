'use strict';
// Local demo build only: replaces @forge/bridge so the real panel code can run
// in a plain browser with a sample issue. Not part of the deployed app.
const { normalizeIssue } = require('../src/handoff.js');
const fixture = require('./fixture.json');

function invoke(name) {
  if (name === 'getHandoff') {
    return Promise.resolve({
      issueKey: fixture.key,
      facts: normalizeIssue(fixture),
      generatedAt: new Date().toISOString(),
    });
  }
  return Promise.resolve(null);
}

module.exports = { invoke, default: { invoke } };
