// How a smart combo picked its first member, and why the router gave no decision.
// Shared by the per-combo usage stats and the per-request detail view.

export const ROUTE_OUTCOME_LABELS = {
  routed: "routed",
  kept: "kept (session model)",
  low_confidence: "low confidence",
  router_failed: "router failed",
  default: "default order",
};

// Reasons recorded by resolveSmartChoice / handleComboChat
export const ROUTER_FAIL_LABELS = {
  http_429: "rate limited (429)",
  timeout: "timeout",
  no_prompt: "no prompt text",
  no_credentials: "no credentials",
  router_cooldown: "router on cooldown",
  router_model_unknown: "unknown router model",
  invalid_response: "invalid response",
  invalid_choice: "choice not a member",
  upstream_error: "upstream error",
  no_decision: "no decision",
  error: "error",
};

export function routerFailLabel(reason) {
  if (ROUTER_FAIL_LABELS[reason]) return ROUTER_FAIL_LABELS[reason];
  const http = /^http_(\d{3})$/.exec(reason);
  return http ? `HTTP ${http[1]}` : reason;
}

export function routeOutcomeLabel(route) {
  return ROUTE_OUTCOME_LABELS[route] || route;
}
