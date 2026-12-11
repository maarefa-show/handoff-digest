'use strict';

// Handoff Digest: deterministic, rule-based conversion of a Jira issue into a
// handoff note. No model writes the note; every value comes from a field, and a
// field the issue does not carry is reported as "not recorded" instead of guessed.

function textOf(adf) {
  if (!adf) return '';
  if (typeof adf === 'string') return adf.trim();
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'text' && node.text) out.push(node.text);
    if (node.type === 'hardBreak') out.push('\n');
    if (node.type === 'mention' && node.attrs && node.attrs.text) out.push(node.attrs.text);
    if (Array.isArray(node.content)) node.content.forEach(walk);
    if (['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'tableRow'].includes(node.type)) out.push('\n');
  };
  walk(adf);
  return out.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function categoryKey(status) {
  return (status && status.statusCategory && status.statusCategory.key) || 'undefined';
}

function normalizeIssue(raw) {
  const f = (raw && raw.fields) || {};
  const status = f.status || null;
  const assignee = f.assignee || null;
  const reporter = f.reporter || null;

  const subtasks = (f.subtasks || []).map((s) => {
    const sf = s.fields || {};
    return {
      key: s.key,
      summary: sf.summary || '',
      status: (sf.status && sf.status.name) || '',
      done: categoryKey(sf.status) === 'done',
    };
  });

  const links = [];
  (f.issuelinks || []).forEach((l) => {
    const type = (l.type && l.type.name) || '';
    if (l.outwardIssue) {
      const of = l.outwardIssue.fields || {};
      links.push({
        relation: 'outward',
        type,
        key: l.outwardIssue.key,
        summary: of.summary || '',
        status: (of.status && of.status.name) || '',
        done: categoryKey(of.status) === 'done',
      });
    }
    if (l.inwardIssue) {
      const inf = l.inwardIssue.fields || {};
      links.push({
        relation: 'inward',
        type,
        key: l.inwardIssue.key,
        summary: inf.summary || '',
        status: (inf.status && inf.status.name) || '',
        done: categoryKey(inf.status) === 'done',
      });
    }
  });

  const comments = (((f.comment || {}).comments) || []).map((c) => ({
    author: (c.author && c.author.displayName) || '',
    created: c.created || '',
    body: textOf(c.body),
  }));

  const description = textOf(f.description);

  return {
    key: (raw && raw.key) || '',
    summary: f.summary || '',
    statusName: (status && status.name) || '',
    statusCategory: categoryKey(status),
    assignee: assignee ? (assignee.displayName || assignee.accountId || '') : null,
    reporter: reporter ? (reporter.displayName || reporter.accountId || '') : null,
    priority: (f.priority && f.priority.name) || null,
    dueDate: f.duedate || null,
    labels: f.labels || [],
    components: (f.components || []).map((c) => c.name).filter(Boolean),
    fixVersions: (f.fixVersions || []).map((v) => v.name).filter(Boolean),
    parent: (f.parent && { key: f.parent.key, summary: (f.parent.fields || {}).summary || '' }) || null,
    created: f.created || null,
    updated: f.updated || null,
    description,
    hasDescription: description.length > 0,
    subtasks,
    links,
    comments,
    storyPoints: typeof f.customfield_10016 === 'number' ? f.customfield_10016 : null,
    timeEstimate: typeof f.timeestimate === 'number' ? f.timeestimate : null,
    timeSpent: typeof f.timespent === 'number' ? f.timespent : null,
  };
}

const DAY = 24 * 60 * 60 * 1000;

function daysBetween(fromIso, toMs) {
  if (!fromIso) return null;
  const t = Date.parse(fromIso);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((toMs - t) / DAY));
}

function isBlocking(link) {
  const t = (link.type || '').toLowerCase();
  if (!t.includes('block')) return false;
  return link.relation === 'inward';
}

function buildNote(facts, nowMs) {
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const openSubtasks = facts.subtasks.filter((s) => !s.done);
  const blockers = facts.links.filter((l) => isBlocking(l) && !l.done);
  const overdueDays = facts.dueDate && facts.statusCategory !== 'done'
    ? Math.max(0, Math.floor((now - Date.parse(facts.dueDate)) / DAY))
    : 0;
  const updatedDays = daysBetween(facts.updated, now);
  const lastComment = facts.comments.length ? facts.comments[facts.comments.length - 1] : null;

  const missing = [];
  if (!facts.assignee) missing.push('assignee');
  if (!facts.hasDescription) missing.push('description');
  if (!facts.dueDate) missing.push('dueDate');
  if (!facts.priority) missing.push('priority');
  if (!facts.storyPoints) missing.push('storyPoints');

  let next;
  if (facts.statusCategory === 'done') {
    next = { code: 'done' };
  } else if (!facts.assignee) {
    next = { code: 'assignOwner' };
  } else if (overdueDays > 0) {
    next = { code: 'overdue', args: { days: overdueDays, date: facts.dueDate } };
  } else if (blockers.length) {
    next = { code: 'unblock', args: { keys: blockers.map((b) => b.key).join(', ') } };
  } else if (openSubtasks.length) {
    next = { code: 'subtask', args: { key: openSubtasks[0].key, summary: openSubtasks[0].summary } };
  } else if (!facts.hasDescription) {
    next = { code: 'describe' };
  } else if (/review|verify|qa|test/i.test(facts.statusName)) {
    next = { code: 'review' };
  } else if (lastComment) {
    next = { code: 'continue', args: { author: lastComment.author } };
  } else {
    next = { code: 'continue', args: { author: '' } };
  }

  return {
    key: facts.key,
    summary: facts.summary,
    statusName: facts.statusName,
    statusCategory: facts.statusCategory,
    assignee: facts.assignee,
    reporter: facts.reporter,
    priority: facts.priority,
    dueDate: facts.dueDate,
    overdueDays,
    updatedDays,
    parent: facts.parent,
    openSubtasks: openSubtasks.map((s) => s.key),
    subtaskCount: facts.subtasks.length,
    blockers: blockers.map((b) => b.key),
    openLinks: facts.links.filter((l) => !l.done && l.relation === 'outward').map((l) => l.key),
    commentCount: facts.comments.length,
    lastCommentAuthor: lastComment ? lastComment.author : null,
    lastCommentAt: lastComment ? lastComment.created : null,
    labels: facts.labels,
    components: facts.components,
    fixVersions: facts.fixVersions,
    storyPoints: facts.storyPoints,
    missing,
    next,
  };
}

module.exports = { textOf, normalizeIssue, buildNote, categoryKey };
