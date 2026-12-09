// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.pasteIssueAction());
    actions.register(SiteActions.formatDigestAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description:
        "Read what is on the page now: whether an issue has been pasted, its fields, and the last digest. Call it before answering anything about the issue on the page, and again in each turn that needs it: the visitor can also use the page directly.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.readState,
    };
  }

  static readState() {
    return App.page.getState();
  }

  static pasteIssueAction() {
    return {
      name: "paste_issue",
      description:
        "Put a Jira issue export on the page. Pass the exact JSON the visitor pasted, unchanged. Refuses with a reason when the text is empty, not JSON, or has no summary. This only fills the page; call website_format_digest after it to build the handoff.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["rawText"],
        properties: {
          rawText: {
            type: "string",
            minLength: 1,
            maxLength: 20000,
            description: "The issue export exactly as the visitor gave it, as JSON text.",
          },
        },
      },
      execute: SiteActions.pasteIssue,
    };
  }

  static pasteIssue(args) {
    return App.page.setIssue(args.rawText);
  }

  static formatDigestAction() {
    return {
      name: "format_digest",
      description:
        "Build the handoff note from the issue that is on the page and show it. Refuses with a reason when no issue has been pasted. Returns the digest text.",
      effect: "write",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.formatDigest,
    };
  }

  static formatDigest() {
    return App.page.formatDigest();
  }
}

export const registerActions = SiteActions.registerActions;
