"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PickableModel } from "@/components/model-picker";
import { modelDisplayName } from "@/lib/model-display";
import { fetchProviderModels, type ProviderModel } from "@/lib/provider-models";
import { useSettingsStore } from "@/lib/stores/settings-store";
import { MODELS, type LLMProvider } from "@/lib/types";
import { useLocalAiModels } from "@/lib/use-local-ai-models";

/**
 * Every model the user could pick right now, for any model picker.
 *
 * Scanning installed AI apps spawns probes, so that only happens once a
 * picker is opened (`onOpen`) or a local-ai model is already in use.
 */
export function useModelChoices(configuredProviders: LLMProvider[], current: LLMProvider) {
    const settings = useSettingsStore((s) => s.settings);
    const providersToFetch = useMemo(
        // Your AI apps has its own lazily-enabled query below.
        () => Array.from(new Set<LLMProvider>(["lmstudio", ...configuredProviders])).filter((p) => p !== "local-ai"),
        [configuredProviders]
    );
    const [localAiRequested, setLocalAiRequested] = useState(false);
    const localAiQuery = useLocalAiModels(localAiRequested || current === "local-ai");
    const onOpen = useCallback(() => setLocalAiRequested(true), []);

    const { data: providerModels } = useQuery({
        queryKey: [
            "provider-models",
            providersToFetch.join("|"),
            settings.apiKeys.anthropic || "",
            settings.apiKeys.openai || "",
            settings.apiKeys.groq || "",
            settings.apiKeys.cerebras || "",
            settings.apiKeys.zen || "",
            settings.lmstudioUrl || "",
        ],
        queryFn: async () => {
            const entries = await Promise.all(
                providersToFetch.map(async (provider) => {
                    const body: { provider: LLMProvider; apiKey?: string; baseUrl?: string } = { provider };
                    if (provider === "lmstudio") {
                        body.baseUrl = settings.lmstudioUrl;
                    } else {
                        const key = settings.apiKeys[provider as keyof typeof settings.apiKeys];
                        if (!key) return [provider, []] as const;
                        body.apiKey = key;
                    }
                    const models = await fetchProviderModels(body);
                    return [provider, models] as const;
                })
            );
            const out: Partial<Record<LLMProvider, ProviderModel[]>> = {};
            for (const [provider, models] of entries) {
                out[provider] = [...models];
            }
            return out;
        },
        staleTime: 60_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: false,
        // Live-refresh so newly-added models (e.g. new Claude / OpenAI
        // models) appear in the picker without a reload.
        refetchInterval: 5 * 60_000,
    });

    const models = useMemo(() => {
        const providers = Array.from(new Set<LLMProvider>(["lmstudio", ...configuredProviders]));
        const seen = new Set<string>();
        const merged: PickableModel[] = [];

        // Remote models first (live from each provider that answered)
        for (const provider of providers) {
            for (const m of providerModels?.[provider] ?? []) {
                const key = `${provider}:${m.id}`;
                if (seen.has(key)) continue;
                seen.add(key);
                merged.push({ id: m.id, name: m.name ?? modelDisplayName(m.id, provider), provider });
            }
        }

        // Static catalog entries for providers that returned nothing
        // (e.g. LM Studio not running, or a fetch failure) so their
        // defaults don't vanish from the dropdown. Keyed identically to the
        // remote loop above so a static entry never duplicates a live one.
        for (const m of MODELS) {
            if (!providers.includes(m.provider)) continue;
            const key = `${m.provider}:${m.id}`;
            if (!seen.has(key)) {
                seen.add(key);
                merged.push({ id: m.id, name: m.name, provider: m.provider });
            }
        }

        // Your AI apps (OriginLM): ids are only unique per route.
        for (const m of localAiQuery.data ?? []) {
            const key = `local-ai:${m.localAi?.routeId ?? ""}:${m.id}`;
            if (seen.has(key)) continue;
            seen.add(key);
            merged.push({ id: m.id, name: m.name ?? m.id, provider: "local-ai", group: m.group, localAi: m.localAi });
        }
        return merged;
    }, [configuredProviders, providerModels, localAiQuery.data]);

    return { models, onOpen, localAiScanning: localAiQuery.isFetching && !localAiQuery.data?.length };
}
