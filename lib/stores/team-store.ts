import { create } from "zustand";
import { runTeam, type MemberState, type ModelCall, type TeamInput, type TeamMember } from "@/lib/room/team";
import type { Guidance, GutNotes, MemoryNotes, OutputForm } from "@/lib/room/types";

const RESTING: Record<TeamMember, MemberState> = { gut: "waiting", memory: "waiting", mouth: "waiting" };

export interface TeamRun {
    input: TeamInput;
    models: { listener: ModelCall; mouth: ModelCall };
    /** Called once with the finished words. */
    onDone?: (guidance: Guidance) => void;
}

interface TeamStore {
    members: Record<TeamMember, MemberState>;
    gut: GutNotes | null;
    memory: MemoryNotes | null;
    guidance: Guidance | null;
    form: OutputForm;
    running: boolean;
    error: unknown;
    /** Last line the current guidance took into account. */
    readUpTo: string | null;
    lastRunAt: number;
    run: (run: TeamRun) => Promise<void>;
    /** Show finished guidance without a model (the practice scenes). */
    show: (v: { gut: GutNotes; memory: MemoryNotes; guidance: Guidance; readUpTo: string }) => void;
    stop: () => void;
    clear: () => void;
}

const TIMEOUT_MS = 45_000;
const SLOW = "The model took longer than 45 seconds. Try again, or pick a quicker one.";

let current: AbortController | null = null;

const EMPTY = {
    members: RESTING,
    gut: null,
    memory: null,
    guidance: null,
    form: "say" as OutputForm,
    running: false,
    error: null,
    readUpTo: null,
};

/** One team, one run at a time. A new run replaces the one in flight. */
export const useTeamStore = create<TeamStore>()((set) => ({
    ...EMPTY,
    lastRunAt: 0,
    run: async ({ input, models, onDone }) => {
        current?.abort();
        const mine = new AbortController();
        current = mine;
        const live = (patch: Partial<TeamStore> | ((s: TeamStore) => Partial<TeamStore>)) => {
            if (current === mine) set(patch);
        };
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            mine.abort();
        }, TIMEOUT_MS);
        set((s) => ({
            running: true,
            error: null,
            lastRunAt: Date.now(),
            readUpTo: input.lines.at(-1)?.id ?? null,
            members: input.reuse ? { ...s.members, mouth: "working" } : { gut: "working", memory: "working", mouth: "waiting" },
        }));
        try {
            const { guidance } = await runTeam(
                input,
                models,
                {
                    onMember: (who, state) => live((s) => ({ members: { ...s.members, [who]: state } })),
                    onGut: (gut) => live({ gut }),
                    onMemory: (memory) => live({ memory }),
                    onGuidance: (guidance) => live({ guidance, form: input.form }),
                },
                mine.signal
            );
            live({ running: false, lastRunAt: Date.now() });
            if (current === mine) onDone?.(guidance);
        } catch (error) {
            if (mine.signal.aborted && !timedOut) return;
            // Never leave half a line up as if it were finished.
            // `readUpTo` stays put, so auto waits for something new before retrying.
            live({ running: false, error: timedOut ? new Error(SLOW) : error, guidance: null });
        } finally {
            clearTimeout(timer);
        }
    },
    show: ({ gut, memory, guidance, readUpTo }) => {
        current?.abort();
        current = null;
        set({ ...EMPTY, members: { gut: "done", memory: "done", mouth: "done" }, gut, memory, guidance, readUpTo });
    },
    stop: () => {
        current?.abort();
        current = null;
        set((s) => ({
            running: false,
            members: { gut: s.gut ? "done" : "waiting", memory: s.memory ? "done" : "waiting", mouth: "waiting" },
        }));
    },
    clear: () => {
        current?.abort();
        current = null;
        set(EMPTY);
    },
}));
