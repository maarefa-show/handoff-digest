# Handoff Digest for Jira

A Forge app for Codegeist 2026 (Apps for Software Teams). It adds an issue panel to the Jira
issue view that turns the issue into a documented handoff note: where it stands, who owns it,
what is still open, and the first next step. No model writes the note; the rules are
deterministic and unit tested.

## What is in here

- `manifest.yml`: one `jira:issuePanel` module, scopes `read:jira-work` and `read:jira-user`.
- `src/index.js`: the resolver. Reads the issue through the Jira REST API as the app.
- `src/handoff.js`: `normalizeIssue` and `buildNote`, the deterministic rules.
- `src/frontend/`: the Custom UI panel (six languages, Arabic and Urdu right to left).
- `static/app/`: the built panel (`npm run build` regenerates `main.js`).
- `test/run.js`: 9 checks (`npm test`).
- `demo/`: a local harness that runs the same panel code in a plain browser with a sample
  issue, used to record the demo video. Not part of the deployed app.

## Run it

```
npm install
npm test
npm run build
forge deploy -e production
forge install --upgrade -e production --site <your-site> --product Jira
```

### Seeing the panel (important)

Jira does not place an issue panel on an issue by itself. After installing the app:

1. Open any issue.
2. Open the apps menu in the issue view (the Handoff Digest icon in the issue actions, or the
   more-actions **...** menu then **Apps**).
3. Choose **Handoff Digest** to add it to this issue. The panel is added above the Activity
   section.

Jira administrators can also use **Show for all work items** in the panel menu so every issue
gets the panel without a per-issue click.

## Note

This app only reads. It writes nothing to Jira and sends nothing anywhere.
