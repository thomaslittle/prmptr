import { providerNeedsApiKey } from "@/lib/llm-client";
import { DEFAULT_MODEL_BY_PROVIDER } from "@/lib/model-migration";
import type { AppSettings, SessionConfig } from "@/lib/types";
import type { ModelCall } from "./team";
import type { ModelChoice } from "./types";

/** Turn a choice into something callable, or say what's missing. */
function callFor(choice: ModelChoice, settings: Pick<AppSettings, "apiKeys" | "lmstudioUrl">): ModelCall | string {
    const { provider, model, localAi } = choice;
    if (!model) return "Pick a model first.";
    if (provider === "local-ai" && !localAi?.routeId) return "Pick a model from your AI apps first.";
    const apiKey = settings.apiKeys[provider as keyof AppSettings["apiKeys"]];
    if (providerNeedsApiKey(provider) && !apiKey) return "That model needs an API key. Add it in Settings.";
    return { provider, model, localAi, apiKey, baseUrl: provider === "lmstudio" ? settings.lmstudioUrl : undefined };
}

/**
 * Mouth uses the model the user picked. Gut and Memory use a quick one from
 * the same provider unless they chose otherwise, to keep each pass cheap.
 */
export function teamModels(
    session: Pick<SessionConfig, "provider" | "model" | "localAi">,
    listener: ModelChoice | null,
    settings: Pick<AppSettings, "apiKeys" | "lmstudioUrl">
): { listener: ModelCall; mouth: ModelCall } | { missing: string } {
    const mouth = callFor(session, settings);
    if (typeof mouth === "string") return { missing: mouth };
    const quick = DEFAULT_MODEL_BY_PROVIDER[session.provider];
    const own = listener ? callFor(listener, settings) : null;
    if (own && typeof own !== "string") return { listener: own, mouth };
    const keep = !quick || session.provider === "lmstudio" || session.provider === "local-ai";
    return { listener: keep ? mouth : { ...mouth, model: quick }, mouth };
}
