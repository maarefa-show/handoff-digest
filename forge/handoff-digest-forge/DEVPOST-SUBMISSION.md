# Codegeist 2026 submission copy (draft, English)

## Project name
Handoff Digest for Jira

## Elevator line (tagline)
Turn any Jira issue into a documented handoff note inside the issue view, in six languages.

## Category
Apps for Software Teams

## Bonus prizes
None claimed. (No rovo:agent, no rovo:mcp, no Teamwork Graph module, not on Marketplace.)

## Inspiration
Work changes hands constantly: someone goes on leave, a sprint ends, an on-call engineer
picks up a stalled ticket. Jira holds the facts, but the next person still has to read the
description, the comments, the subtasks and the links to work out where the issue stands and
what to do first. Handoff Digest writes that note for them, inside the issue view.

## What it does
Handoff Digest adds an issue panel to Jira. It reads the issue through the Jira REST API and
produces a handoff note with four fixed sections:

- Where it stands: status and status category, plus how long since the last update.
- Who owns it: the assignee, or "not recorded" when the issue has none.
- What is still open: open subtasks, blocking links, due date and overdue days, comment count
  and the last commenter.
- First next step: one rule-selected action, in priority order. No assignee means assign an
  owner. An overdue date means deal with the date. A blocker means clear the blocker. Open
  subtasks mean start with the first one. A missing description means write it. A review-type
  status means answer the review. Otherwise continue from the last update.

Anything the issue does not carry is listed as not recorded. The note never guesses.

The note and the panel switch together between English, Arabic, French, Spanish, Turkish and
Urdu, with Arabic and Urdu laid out right to left. The note can be copied or downloaded as
Markdown for a comment, a Slack message or a ticket handover.

## How it is built (technology requirement)
- Atlassian Forge app, deployed to the production environment.
- One Forge module: `jira:issuePanel`, rendered with Custom UI (a bundled ES module) and served
  by a Forge resolver function on the nodejs22 runtime.
- The resolver calls the Jira Cloud REST API (`/rest/api/3/issue/{key}`) as the app to read
  summary, status, assignee, reporter, description (ADF), labels, due date, priority, issue
  links, subtasks, parent, components, fix versions, story points and comments.
- Scopes requested: `read:jira-work`, `read:jira-user`. The app only reads.
- No model writes the note. The rules are deterministic and covered by unit tests, so the same
  issue always produces the same note.

## What is not in it
No write access, no data storage, no external service, no third-party SDK, no LLM call at
runtime. Nothing leaves the Jira site.

## Try it
Installation link (for judges): see the submission form field.
Test steps: install the app on a Jira Cloud site, open any issue, and the Handoff Digest panel
appears in the issue view. Change the issue's assignee, due date or blockers and press Refresh
in the panel to see the note change.

## Repo
https://github.com/maarefa-show/handoff-digest (Forge app in `forge/handoff-digest-forge`)

## Video
Under 5 minutes, public on YouTube.
