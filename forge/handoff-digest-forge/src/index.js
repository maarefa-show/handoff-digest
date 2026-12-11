'use strict';

const Resolver = require('@forge/resolver').default;
const api = require('@forge/api').default;
const { route } = require('@forge/api');
const { normalizeIssue } = require('./handoff');

const FIELDS = [
  'summary', 'status', 'assignee', 'reporter', 'description', 'labels', 'duedate',
  'priority', 'issuelinks', 'subtasks', 'created', 'updated', 'comment', 'parent',
  'components', 'fixVersions', 'timeestimate', 'timespent', 'customfield_10016',
].join(',');

const resolver = new Resolver();

resolver.define('getHandoff', async (req) => {
  const context = (req && req.context) || {};
  const issueKey = context.extension && context.extension.issue && context.extension.issue.key;
  if (!issueKey) {
    return { error: 'No issue in context.' };
  }

  try {
    const res = await api
      .asApp()
      .requestJira(route`/rest/api/3/issue/${issueKey}?fields=${FIELDS}`, {
        headers: { Accept: 'application/json' },
      });

    if (!res.ok) {
      return { error: `Jira returned ${res.status} for ${issueKey}.` };
    }

    const data = await res.json();
    return {
      issueKey,
      facts: normalizeIssue(data),
      generatedAt: new Date().toISOString(),
    };
  } catch (err) {
    return { error: (err && err.message) || 'Request to Jira failed.' };
  }
});

exports.handler = resolver.getDefinitions();
