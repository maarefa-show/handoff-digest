'use strict';

const { invoke } = require('@forge/bridge');
const { buildNote } = require('../handoff');
const { t, dirOf, STRINGS } = require('./i18n');

const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'العربية' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'ur', label: 'اردو' },
];

const state = { lang: 'en', note: null, facts: null, error: null, generatedAt: null, busy: true };

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    Object.keys(attrs).forEach((k) => {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
  }
  (children || []).forEach((c) => { if (c) node.appendChild(c); });
  return node;
}

function fmtDate(iso, lang) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : lang, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch (e) {
    return d.toISOString().slice(0, 10);
  }
}

function section(title, body) {
  return el('section', { class: 'hd-section' }, [
    el('h3', { class: 'hd-section-title', text: title }),
    body,
  ]);
}

function statusLine(note, lang) {
  const cat = 'category.' + (note.statusCategory || 'undefined');
  const status = note.statusName || t(lang, 'category.undefined');
  const catText = t(lang, cat);
  return `${status} (${catText})`;
}

function ownerLine(note, lang) {
  return note.assignee || t(lang, 'notRecorded');
}

function openItems(note, lang) {
  const items = [];
  if (note.openSubtasks.length) {
    items.push(t(lang, 'openSubtasks', { keys: note.openSubtasks.join(', ') }));
  } else if (note.subtaskCount) {
    items.push(t(lang, 'noSubtasks'));
  }
  if (note.blockers.length) items.push(t(lang, 'blockedBy', { keys: note.blockers.join(', ') }));
  if (note.overdueDays > 0) items.push(t(lang, 'overdueBy', { n: note.overdueDays }));
  else if (note.dueDate) items.push(t(lang, 'due', { date: fmtDate(note.dueDate, lang) }));
  if (note.commentCount) {
    items.push(t(lang, 'comments', { n: note.commentCount, author: note.lastCommentAuthor || t(lang, 'notRecorded') }));
  }
  return items.length ? items : [t(lang, 'notBlocked')];
}

function nextLine(note, lang) {
  const n = note.next || {};
  switch (n.code) {
    case 'assignOwner': return t(lang, 'assignOwner');
    case 'unblock': return t(lang, 'unblock', n.args || {});
    case 'subtask': return t(lang, 'subtaskNext', n.args || {});
    case 'describe': return t(lang, 'describe');
    case 'review': return t(lang, 'review');
    case 'overdue': {
      const a = n.args || {};
      return t(lang, 'overdueBy', Object.assign({}, a, { n: a.days != null ? a.days : a.n }));
    }
    case 'done': return t(lang, 'doneNext');
    default: return t(lang, 'continueNext');
  }
}

function markdown(note, lang) {
  const lines = [];
  lines.push(`# ${t(lang, 'title')}: ${note.key} - ${note.summary}`);
  lines.push('');
  lines.push(`**${t(lang, 'where')}:** ${statusLine(note, lang)}${note.updatedDays != null ? ' - ' + (note.updatedDays === 0 ? t(lang, 'updatedToday') : t(lang, 'updatedAgo', { n: note.updatedDays })) : ''}`);
  lines.push(`**${t(lang, 'owner')}:** ${ownerLine(note, lang)}`);
  lines.push('');
  lines.push(`**${t(lang, 'open')}:**`);
  openItems(note, lang).forEach((i) => lines.push(`- ${i}`));
  lines.push('');
  lines.push(`**${t(lang, 'next')}:** ${nextLine(note, lang)}`);
  if (note.missing.length) {
    const fields = note.missing.map((f) => t(lang, 'fields.' + f)).join(', ');
    lines.push('');
    lines.push(`**${t(lang, 'missing')}:** ${t(lang, 'missingLine', { fields })}`);
  }
  lines.push('');
  lines.push(`_${t(lang, 'generated', { time: new Date(state.generatedAt || Date.now()).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' })}_`);
  return lines.join('\n');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}

function download(text, filename) {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function render() {
  const lang = state.lang;
  const root = document.getElementById('app');
  root.setAttribute('dir', dirOf(lang));
  root.innerHTML = '';

  const header = el('header', { class: 'hd-header' }, [
    el('div', { class: 'hd-brand' }, [
      el('span', { class: 'hd-logo', text: 'HD' }),
      el('div', {}, [
        el('h1', { class: 'hd-title', text: t(lang, 'title') }),
        el('p', { class: 'hd-sub', text: state.note ? `${state.note.key} - ${state.note.summary}` : '' }),
      ]),
    ]),
  ]);

  const select = el('select', { class: 'hd-select', 'aria-label': t(lang, 'language') });
  LANGS.forEach((l) => {
    const opt = el('option', { value: l.code, text: l.label });
    if (l.code === lang) opt.selected = true;
    select.appendChild(opt);
  });
  select.addEventListener('change', (e) => {
    state.lang = e.target.value;
    try { localStorage.setItem('hd-lang', state.lang); } catch (err) { /* ignore */ }
    render();
  });
  header.appendChild(select);
  root.appendChild(header);

  if (state.busy) {
    root.appendChild(el('div', { class: 'hd-loading', text: t(lang, 'loading') }));
    return;
  }

  if (state.error) {
    root.appendChild(el('div', { class: 'hd-error', text: t(lang, 'error', { msg: state.error }) }));
    return;
  }

  const note = state.note;
  if (!note) return;

  root.appendChild(section(t(lang, 'where'), el('p', { class: 'hd-line', text: statusLine(note, lang) + (note.updatedDays != null ? ' - ' + (note.updatedDays === 0 ? t(lang, 'updatedToday') : t(lang, 'updatedAgo', { n: note.updatedDays })) : '') })));
  root.appendChild(section(t(lang, 'owner'), el('p', { class: 'hd-line hd-owner', text: ownerLine(note, lang) })));

  const list = el('ul', { class: 'hd-list' });
  openItems(note, lang).forEach((i) => list.appendChild(el('li', { text: i })));
  root.appendChild(section(t(lang, 'open'), list));

  root.appendChild(section(t(lang, 'next'), el('p', { class: 'hd-line hd-next', text: nextLine(note, lang) })));

  if (note.missing.length) {
    const fields = note.missing.map((f) => t(lang, 'fields.' + f)).join(', ');
    root.appendChild(section(t(lang, 'missing'), el('p', { class: 'hd-line hd-missing', text: t(lang, 'missingLine', { fields }) })));
  }

  const actions = el('div', { class: 'hd-actions' });
  const copyBtn = el('button', { class: 'hd-btn hd-btn-primary', text: t(lang, 'copy') });
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(markdown(note, lang));
    copyBtn.textContent = ok ? t(lang, 'copied') : t(lang, 'copy');
    setTimeout(() => { copyBtn.textContent = t(lang, 'copy'); }, 1800);
  });
  const dlBtn = el('button', { class: 'hd-btn', text: t(lang, 'download') });
  dlBtn.addEventListener('click', () => download(markdown(note, lang), `handoff-${note.key}.md`));
  const refreshBtn = el('button', { class: 'hd-btn', text: t(lang, 'refresh') });
  refreshBtn.addEventListener('click', () => { state.busy = true; render(); load(); });
  actions.appendChild(copyBtn);
  actions.appendChild(dlBtn);
  actions.appendChild(refreshBtn);
  root.appendChild(actions);

  root.appendChild(el('p', {
    class: 'hd-foot',
    text: t(lang, 'generated', { time: new Date(state.generatedAt || Date.now()).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' }),
  }));
}

async function load() {
  try {
    const res = await invoke('getHandoff');
    if (!res || res.error) {
      state.error = (res && res.error) || 'Empty response';
    } else {
      state.facts = res.facts;
      state.note = buildNote(res.facts);
      state.generatedAt = res.generatedAt;
      state.error = null;
    }
  } catch (e) {
    state.error = (e && e.message) || String(e);
  }
  state.busy = false;
  render();
}

try {
  const saved = localStorage.getItem('hd-lang');
  if (saved && STRINGS[saved]) state.lang = saved;
} catch (e) { /* ignore */ }

render();
load();
