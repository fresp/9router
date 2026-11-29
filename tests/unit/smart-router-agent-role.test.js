import { describe, it, expect, beforeEach, vi } from "vitest";

import {
  extractPromptState,
  extractAgentRole,
  MAX_ROLE_CHARS,
  MAX_STATE_CHARS,
} from "../../open-sse/services/systemoneRouter.js";

const handleSystemoneCore = vi.fn();
vi.mock("../../src/sse/services/model.js", () => ({
  getModelInfo: vi.fn(async () => ({ provider: "opencode", model: "jev-1.13-free" })),
}));
vi.mock("../../src/sse/services/auth.js", () => ({
  getProviderCredentials: vi.fn(async () => ({ apiKey: "test" })),
  markAccountUnavailable: vi.fn(),
  clearAccountError: vi.fn(),
}));
vi.mock("../../src/sse/services/tokenRefresh.js", () => ({
  checkAndRefreshToken: vi.fn(async (_provider, credentials) => credentials),
}));
vi.mock("open-sse/handlers/systemoneCore.js", () => ({
  handleSystemoneCore: (...args) => handleSystemoneCore(...args),
}));
const { resolveSmartChoice } = await import("../../src/sse/services/systemoneRouter.js");

// An autonomous agent run: harness text first, the agent's own role layered after it,
// and a short operational first message.
const HARNESS = "You are an expert coding assistant working in a terminal.\nUse the tools provided.";
const ROLE = "# Security Patch Agent — Instructions\n\n## Role\nYou are a container security patch engineer. You find vulnerabilities in a repository's Docker image with Trivy and remove them with the smallest safe change.";
const agentBody = (system) => ({
  system,
  messages: [{ role: "user", content: "Read issue OCAC-12 with the CLI and do the work." }],
});

describe("extractAgentRole", () => {
  it("picks the last 'You are' paragraph and what follows (the agent role, not the harness)", () => {
    const role = extractAgentRole(agentBody(`${HARNESS}\n\n${ROLE}`));
    expect(role.startsWith("## Role You are a container security patch engineer")).toBe(true);
    expect(role).not.toContain("expert coding assistant");
  });

  it("reads every system prompt shape", () => {
    expect(extractAgentRole({ system: [{ type: "text", text: "You are a reviewer." }] })).toBe("You are a reviewer.");
    expect(extractAgentRole({ messages: [{ role: "system", content: "You are a planner." }, { role: "user", content: "hi" }] })).toBe("You are a planner.");
    expect(extractAgentRole({ messages: [{ role: "developer", content: "You are a tester." }] })).toBe("You are a tester.");
    expect(extractAgentRole({ instructions: "You are a Codex agent.", input: "hi" })).toBe("You are a Codex agent.");
    expect(extractAgentRole({ systemInstruction: { parts: [{ text: "You are a Gemini agent." }] } })).toBe("You are a Gemini agent.");
  });

  it("uses the whole system prompt when no paragraph starts with 'You are', strips injected context, caps length", () => {
    expect(extractAgentRole({ system: "Patch container images.\n\n<system-reminder>ignore me</system-reminder>" })).toBe("Patch container images.");
    expect(extractAgentRole({ system: "x".repeat(5000) }).length).toBe(MAX_ROLE_CHARS);
    expect(extractAgentRole({ messages: [{ role: "user", content: "hi" }] })).toBe("");
  });
});

describe("extractPromptState with includeRole", () => {
  it("is unchanged without the option", () => {
    const body = agentBody(`${HARNESS}\n\n${ROLE}`);
    expect(extractPromptState(body)).toBe("Read issue OCAC-12 with the CLI and do the work.");
    expect(extractPromptState(body, undefined, { includeRole: false })).toBe("Read issue OCAC-12 with the CLI and do the work.");
  });

  it("puts the agent role in front of the request", () => {
    const state = extractPromptState(agentBody(`${HARNESS}\n\n${ROLE}`), undefined, { includeRole: true });
    expect(state.startsWith("Agent role: ## Role You are a container security patch engineer")).toBe(true);
    expect(state.endsWith("\n\nRequest: Read issue OCAC-12 with the CLI and do the work.")).toBe(true);
    expect(state.length).toBeLessThanOrEqual(MAX_STATE_CHARS);
  });

  it("falls back to the request alone when there is no system prompt", () => {
    const body = { messages: [{ role: "user", content: "Rename foo to bar" }] };
    expect(extractPromptState(body, undefined, { includeRole: true })).toBe("Rename foo to bar");
  });
});

describe("resolveSmartChoice routerIncludeRole", () => {
  beforeEach(() => {
    handleSystemoneCore.mockReset();
    handleSystemoneCore.mockResolvedValue({
      success: true,
      response: { json: async () => ({ answers: { route: { choice: "oca-deep", confidence: 0.9 } } }) },
    });
  });

  it("sends the role in the state only when the combo turns it on", async () => {
    const body = agentBody(`${HARNESS}\n\n${ROLE}`);
    const models = ["oca-fast", "oca-deep"];

    await resolveSmartChoice({ body, models });
    expect(handleSystemoneCore.mock.calls[0][0].body.state).toBe("Read issue OCAC-12 with the CLI and do the work.");

    handleSystemoneCore.mockClear();
    await resolveSmartChoice({ body, models, routerIncludeRole: true });
    expect(handleSystemoneCore.mock.calls[0][0].body.state).toMatch(/^Agent role: .*container security patch engineer.*\n\nRequest: Read issue OCAC-12/s);
  });
});
