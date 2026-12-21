"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { teamModels } from "@/lib/room/models";
import { useRoomStore } from "@/lib/stores/room-store";
import { useSessionStore } from "@/lib/stores/session-store";
import { useSettingsStore } from "@/lib/stores/settings-store";
import { fetchLmstudioModels, isTauri } from "@/lib/tauri";

/**
 * The models the team would run on right now, or what's missing.
 *
 * LM Studio is the default because it needs no account, which also means it's
 * picked on machines that don't have it. So ask whether it's really there.
 */
export function useTeamModels() {
    const session = useSessionStore((s) => s.config);
    const listener = useRoomStore((s) => s.listener);
    const settings = useSettingsStore((s) => s.settings);
    const local = session.provider === "lmstudio";
    const { data: loaded } = useQuery({
        queryKey: ["lmstudio-up", settings.lmstudioUrl],
        queryFn: () => fetchLmstudioModels(settings.lmstudioUrl).then((m) => m.length > 0, () => false),
        enabled: local && isTauri(),
        staleTime: 10_000,
        refetchInterval: (q) => (q.state.data ? 60_000 : 10_000),
    });
    return useMemo(() => {
        if (local && loaded === false) return { missing: "LM Studio isn't running here with a model loaded." };
        return teamModels(session, listener, settings);
    }, [local, loaded, session, listener, settings]);
}
