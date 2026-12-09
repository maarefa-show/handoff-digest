// Focused tests for the Handoff Digest site and its agent bundle.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { App, buildDigest } from "../script.js";

const sample = JSON.stringify({
  key: "OPS-12",
  fields: {
    summary: "Upload fails for large files",
    status: { name: "In Progress" },
    assignee: { displayName: "Sara" },
    priority: { name: "High" },
    updated: "2026-12-09",
    labels: ["upload"],
    comment: {
      comments: [
        { author: { displayName: "Omar" }, body: "Reproduced on staging" },
        { author: { displayName: "Sara" }, body: "Resolved the timeout, needs review" },
      ],
    },
  },
});

test("the page refuses empty, invalid and summary-less input without changing state", () => {
  const app = new App();
  assert.equal(app.setIssue("").ok, false);
  assert.equal(app.setIssue("not json").ok, false);
  assert.equal(app.setIssue('{"fields":{"status":{"name":"Open"}}}').ok, false);
  assert.equal(app.getState().hasIssue, false);
});

test("a valid export fills the page and the digest names the open comment", () => {
  const app = new App();
  app.setLang("en");
  const result = app.setIssue(sample);
  assert.equal(result.ok, true);
  const digest = app.formatDigest();
  assert.equal(digest.ok, true);
  assert.match(digest.digest, /Handoff: OPS-12 - Upload fails for large files/);
  assert.match(digest.digest, /Comments: 2 total, 1 still open/);
  assert.match(digest.digest, /Omar: Reproduced on staging/);
  assert.doesNotMatch(digest.digest, /Sara: Resolved the timeout/);
});

test("English is the default, Arabic one click away, and مش مسجل instead of inventing a field", () => {
  const app = new App();
  assert.equal(app.getState().lang, "en");
  app.setLang("ar");
  app.setIssue(JSON.stringify({ key: "OPS-31", fields: { summary: "Checkout page 500s on retry" } }));
  const digest = app.formatDigest();
  assert.equal(digest.ok, true);
  assert.match(digest.digest, /تسليم: OPS-31/);
  assert.match(digest.digest, /الحالة: مش مسجل/);
  app.setLang("en");
  assert.match(app.getState().digest, /Status: not recorded/);
});

test("missing fields are reported as not recorded, never invented", () => {
  const text = buildDigest({
    key: "not recorded",
    summary: "Thing",
    status: "not recorded",
    assignee: "not recorded",
    priority: "not recorded",
    updated: "not recorded",
    description: "",
    labels: [],
    comments: [],
  });
  assert.match(text, /Status: not recorded/);
  assert.match(text, /The export has no status/);
});

test("formatting with no issue on the page is refused with a reason", () => {
  const app = new App();
  const result = app.formatDigest();
  assert.equal(result.ok, false);
  assert.match(result.reason, /Paste an export first/);
});

test("no action description or schema still holds a TODO", () => {
  const source = readFileSync(new URL("../site-actions.js", import.meta.url), "utf8");
  assert.ok(!/TODO/.test(source), "site-actions.js still has a TODO");
  const hocon = readFileSync(new URL("../handoff_digest.hocon", import.meta.url), "utf8");
  assert.ok(!/TODO/.test(hocon), "the network still has a TODO");
});

test("the assistant mount and the runtime are in place", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="agent-app"/);
  assert.match(html, /data-ns-slot="chat"/);
  assert.match(html, /site\.js/);
  const site = readFileSync(new URL("../site.js", import.meta.url), "utf8");
  const greeting = site.match(/static GREETING = "(.*)";/);
  assert.ok(greeting && !greeting[1].includes("TODO"), "GREETING is not filled in");
  const manifest = JSON.parse(readFileSync(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  assert.deepEqual(manifest.actions.agentTools, ["get_site_state", "paste_issue", "format_digest"]);
  assert.equal(manifest.networks[0].name, "handoff_digest");
});

test("the page still works without the assistant: its own buttons call the same functions", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /#paste-button/);
  assert.match(html, /#digest-button/);
  assert.match(html, /App\.page\.setIssue/);
  assert.match(html, /App\.page\.formatDigest/);
});
