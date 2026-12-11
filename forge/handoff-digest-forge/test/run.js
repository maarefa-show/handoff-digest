'use strict';

const assert = require('assert');
const { normalizeIssue, buildNote, textOf } = require('../src/handoff');
const { t, dirOf, STRINGS } = require('../src/frontend/i18n');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('  ok  ' + name);
}

const NOW = Date.parse('2026-12-11T00:00:00Z');

function issue(overrides) {
  const base = {
    key: 'HD-12',
    fields: {
      summary: 'Ship the handoff panel',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      assignee: { displayName: 'Maarefa' },
      reporter: { displayName: 'Reviewer' },
      priority: { name: 'High' },
      duedate: '2026-12-20',
      labels: ['handoff', 'jira'],
      components: [{ name: 'Panel' }],
      fixVersions: [],
      description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Context for the next person.' }] }] },
      subtasks: [
        { key: 'HD-13', fields: { summary: 'Write tests', status: { name: 'To Do', statusCategory: { key: 'new' } } } },
        { key: 'HD-14', fields: { summary: 'Ship docs', status: { name: 'Done', statusCategory: { key: 'done' } } } },
      ],
      issuelinks: [
        { type: { name: 'Blocks' }, inwardIssue: { key: 'HD-9', fields: { summary: 'Deploy pipeline', status: { name: 'To Do', statusCategory: { key: 'new' } } } } },
      ],
      comment: { comments: [{ author: { displayName: 'Sam' }, created: '2026-12-09T10:00:00Z', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Left the API part open.' }] }] } }] },
      created: '2026-12-01T00:00:00Z',
      updated: '2026-12-09T00:00:00Z',
      customfield_10016: 3,
    },
  };
  const merged = Object.assign({}, base, overrides || {});
  merged.fields = Object.assign({}, base.fields, (overrides && overrides.fields) || {});
  return merged;
}

check('ADF text extraction keeps paragraph text', () => {
  assert.strictEqual(textOf({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }] }), 'hello');
});

check('note names the blocker and the open subtask', () => {
  const note = buildNote(normalizeIssue(issue()), NOW);
  assert.deepStrictEqual(note.blockers, ['HD-9']);
  assert.deepStrictEqual(note.openSubtasks, ['HD-13']);
  assert.strictEqual(note.next.code, 'unblock');
  assert.strictEqual(note.next.args.keys, 'HD-9');
});

check('missing assignee blocks the handoff first', () => {
  const note = buildNote(normalizeIssue(issue({ fields: { assignee: null } })), NOW);
  assert.strictEqual(note.assignee, null);
  assert.strictEqual(note.next.code, 'assignOwner');
  assert.ok(note.missing.indexOf('assignee') !== -1);
});

check('overdue work is called out before subtasks', () => {
  const late = issue({ fields: { duedate: '2026-12-01', issuelinks: [] } });
  const note = buildNote(normalizeIssue(late), NOW);
  assert.strictEqual(note.next.code, 'overdue');
  assert.strictEqual(note.overdueDays, 10);
});

check('empty description is reported, not invented', () => {
  const note = buildNote(normalizeIssue(issue({ fields: { description: null, issuelinks: [], subtasks: [] } })), NOW);
  assert.strictEqual(note.next.code, 'describe');
  assert.ok(note.missing.indexOf('description') !== -1);
});

check('a finished issue has nothing pending', () => {
  const note = buildNote(normalizeIssue(issue({ fields: { status: { name: 'Done', statusCategory: { key: 'done' } } } })), NOW);
  assert.strictEqual(note.next.code, 'done');
});

check('the same issue always produces the same note', () => {
  const a = buildNote(normalizeIssue(issue()), NOW);
  const b = buildNote(normalizeIssue(issue()), NOW);
  assert.deepStrictEqual(a, b);
});

check('all six languages translate every section title', () => {
  Object.keys(STRINGS).forEach((lang) => {
    ['title', 'where', 'owner', 'open', 'next', 'missing'].forEach((k) => {
      const s = t(lang, k);
      assert.ok(s && s !== k, lang + '.' + k + ' missing');
    });
  });
  assert.strictEqual(dirOf('ar'), 'rtl');
  assert.strictEqual(dirOf('ur'), 'rtl');
  assert.strictEqual(dirOf('en'), 'ltr');
});

check('placeholders are filled', () => {
  assert.strictEqual(t('en', 'overdueBy', { n: 3 }), 'Overdue by 3 day(s)');
});

console.log('\n' + passed + ' checks passed');
