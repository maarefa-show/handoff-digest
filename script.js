// Page script: the site's own operations live here, so the page and the assistant share them.
// Everything is local: the digest is computed in the browser from what the visitor pastes.

export class App {
  static page = new App();

  constructor() {
    this.issue = null;
    this.digest = null;
    this.history = loadHistory();
  }

  /** Read the page state as plain JSON. */
  getState() {
    return {
      hasIssue: Boolean(this.issue),
      issue: this.issue,
      digest: this.digest,
      recentDigests: this.history.map((h) => ({ key: h.key, summary: h.summary, savedAt: h.savedAt })),
      note: "The page reads a Jira issue export pasted by the visitor. Nothing is sent anywhere to build the digest.",
    };
  }

  /** Parse a pasted Jira issue export. Refuses bad input without changing anything. */
  setIssue(rawText) {
    const text = String(rawText || "").trim();
    if (!text) {
      return { ok: false, reason: "The box is empty. Paste a Jira issue export first." };
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, reason: "That is not valid JSON. Paste the issue export exactly as Jira copies it." };
    }
    const fields = parsed && parsed.fields ? parsed.fields : parsed;
    if (!fields || typeof fields !== "object") {
      return { ok: false, reason: "That JSON has no issue fields." };
    }
    const summary = typeof fields.summary === "string" ? fields.summary.trim() : "";
    if (!summary) {
      return { ok: false, reason: "The export has no summary, so there is nothing to hand off." };
    }
    this.issue = {
      key: typeof parsed.key === "string" ? parsed.key : "not recorded",
      summary,
      status: valueOf(fields.status),
      assignee: valueOf(fields.assignee),
      priority: valueOf(fields.priority),
      updated: typeof fields.updated === "string" ? fields.updated : "not recorded",
      description: typeof fields.description === "string" ? fields.description : "",
      labels: Array.isArray(fields.labels) ? fields.labels.slice() : [],
      comments: Array.isArray(fields.comment && fields.comment.comments) ? fields.comment.comments : [],
    };
    this.digest = null;
    return { ok: true, state: this.getState() };
  }

  /** Build the handoff digest from the parsed issue. */
  formatDigest() {
    if (!this.issue) {
      return { ok: false, reason: "There is no issue on the page yet. Paste an export first." };
    }
    this.digest = buildDigest(this.issue);
    this.history = remember(this.issue, this.digest, this.history);
    return { ok: true, digest: this.digest, saved: true };
  }
}

const HISTORY_KEY = "handoff-digest-history-v1";
const HISTORY_LIMIT = 5;

function loadHistory() {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

function remember(issue, digest, history) {
  const entry = { key: issue.key, summary: issue.summary, digest, savedAt: new Date().toISOString() };
  const next = [entry, ...history.filter((h) => !(h.key === entry.key && h.summary === entry.summary))].slice(0, HISTORY_LIMIT);
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // A full or blocked storage keeps the note on the page; the history is a convenience only.
  }
  return next;
}

function valueOf(field) {
  if (!field) return "not recorded";
  if (typeof field === "string") return field;
  if (typeof field.name === "string") return field.name;
  if (typeof field.displayName === "string") return field.displayName;
  return "not recorded";
}

/** Turn one issue into the handoff text. Pure: same input, same output. */
export function buildDigest(issue) {
  const lines = [];
  lines.push(`Handoff: ${issue.key} - ${issue.summary}`);
  lines.push(`Status: ${issue.status}`);
  lines.push(`Assignee: ${issue.assignee}`);
  lines.push(`Priority: ${issue.priority}`);
  lines.push(`Last updated: ${issue.updated}`);
  const open = issue.comments.filter((c) => !/resolved|done|closed/i.test(String(c && c.body ? c.body : "")));
  lines.push(`Comments: ${issue.comments.length} total, ${open.length} still open`);
  lines.push("");
  lines.push("What is still open:");
  if (open.length === 0) {
    lines.push("- Nothing in the comments is still open. Check the description before closing.");
  } else {
    open.slice(0, 5).forEach((c) => {
      const author = c && c.author ? valueOf(c.author) : "someone";
      const body = c && typeof c.body === "string" ? c.body.replace(/\s+/g, " ").slice(0, 140) : "no text";
      lines.push(`- ${author}: ${body}`);
    });
    if (open.length > 5) lines.push(`- and ${open.length - 5} more comments`);
  }
  lines.push("");
  lines.push("First thing the next person should do:");
  if (issue.status === "not recorded") {
    lines.push("- The export has no status, so ask the reporter where this stands.");
  } else if (open.length > 0) {
    lines.push(`- Read the open comment from ${valueOf(open[0].author)} and answer it.`);
  } else {
    lines.push("- Re-read the description against the summary, then move it forward.");
  }
  if (issue.labels.length) {
    lines.push("");
    lines.push(`Labels: ${issue.labels.join(", ")}`);
  }
  return lines.join("\n");
}

if (typeof window !== "undefined") {
  window.HandoffApp = App;
}
