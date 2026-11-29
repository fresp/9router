import { getCustomModels } from "@/lib/localDb";
import REGISTRY from "open-sse/providers/registry/index.js";

/**
 * Upstream selector of a custom System One model (registered via /api/models/custom with an
 * `upstreamModelId`, e.g. a Cloudflare decision model). Returns null for registry models and
 * when the DB cannot be read, so callers fall back to static registry metadata.
 *
 * @param {string} provider - Resolved provider id or alias
 * @param {string} model - Model id without the provider prefix
 * @returns {Promise<string|null>}
 */
export async function getCustomSystemoneUpstreamId(provider, model) {
  try {
    const entry = REGISTRY.find((r) => r.id === provider || r.alias === provider);
    const acceptedAliases = new Set([provider, entry?.id, entry?.alias, entry?.uiAlias, ...(entry?.aliases || [])].filter(Boolean));
    const customModels = await getCustomModels();
    const hit = customModels.find(
      (c) => c && c.type === "systemone" && acceptedAliases.has(c.providerAlias) && c.id === model
        && typeof c.upstreamModelId === "string" && c.upstreamModelId.trim()
    );
    return hit ? hit.upstreamModelId.trim() : null;
  } catch {
    return null;
  }
}
