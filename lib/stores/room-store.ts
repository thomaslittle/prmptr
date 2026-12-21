import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { botVoice, privateNotes, type BotImport, type ImportedTrait } from "@/lib/room/bot-import";
import { BOT_PERSONA_ID, CUSTOM_PERSONA_ID, PERSONAS, personaById } from "@/lib/room/personas";
import type { PersonaBrief } from "@/lib/room/team";
import type { Dials, ModelChoice, OutputForm } from "@/lib/room/types";

const PLAIN_DIALS: Dials = { swearing: 1, warmth: 1, jokes: 1, push: 1, dirty: 0 };

export interface RoomPrefs {
    view: "room" | "analysis";
    /** Finished or skipped the setup page. */
    setUp: boolean;
    /** When the user said they'd tell people prmptr is listening. */
    agreedAt: string | null;
    personaId: string;
    /** Dials the user has moved, by persona. */
    dials: Record<string, Dials>;
    custom: { name: string; voice: string };
    bot: BotImport | null;
    samples: string;
    goal: string;
    form: OutputForm;
    /** Read the room without being asked. */
    auto: boolean;
    /** The microphone only hears the user. */
    micIsMe: boolean;
    /** Model for Gut and Memory. Empty means a quick one from the same place. */
    listener: ModelChoice | null;
}

interface RoomStore extends RoomPrefs {
    set: (patch: Partial<RoomPrefs>) => void;
    turnDial: (key: keyof Dials, value: 0 | 1 | 2) => void;
    editTrait: (id: string, patch: Partial<Pick<ImportedTrait, "text" | "on">>) => void;
    removeTrait: (id: string) => void;
}

export const DEFAULT_ROOM: RoomPrefs = {
    view: "room",
    setUp: false,
    agreedAt: null,
    personaId: "counselor",
    dials: {},
    custom: { name: "", voice: "" },
    bot: null,
    samples: "",
    goal: "",
    form: "say",
    auto: true,
    micIsMe: true,
    listener: null,
};

export function dialsFor(s: Pick<RoomPrefs, "personaId" | "dials" | "bot">): Dials {
    const base = personaById(s.personaId)?.dials ?? (s.personaId === BOT_PERSONA_ID ? { ...PLAIN_DIALS, ...s.bot?.dials } : PLAIN_DIALS);
    return s.dials[s.personaId] ?? base;
}

/** The persona as the model gets it. */
export function personaBrief(s: RoomPrefs): PersonaBrief {
    const dials = dialsFor(s);
    if (s.personaId === BOT_PERSONA_ID && s.bot) {
        return { name: s.bot.name || "Your bot", dials, ...botVoice(s.bot.name, s.bot.traits) };
    }
    if (s.personaId === CUSTOM_PERSONA_ID && s.custom.voice.trim()) {
        return { name: s.custom.name || "Yours", voice: s.custom.voice.trim().slice(0, 2_000), dials, boundaries: [] };
    }
    const p = personaById(s.personaId) ?? PERSONAS[0];
    return { name: p.name, voice: p.voice, dials, boundaries: [] };
}

/** Private notes only travel with the bot they came from. */
export function activeNotes(s: Pick<RoomPrefs, "bot" | "personaId">): ImportedTrait[] {
    return s.personaId === BOT_PERSONA_ID && s.bot ? privateNotes(s.bot.traits) : [];
}

export const useRoomStore = create<RoomStore>()(
    persist(
        (set) => ({
            ...DEFAULT_ROOM,
            set: (patch) => set(patch),
            turnDial: (key, value) =>
                set((s) => ({ dials: { ...s.dials, [s.personaId]: { ...dialsFor(s), [key]: value } } })),
            editTrait: (id, patch) =>
                set((s) => ({
                    bot: s.bot && { ...s.bot, traits: s.bot.traits.map((t) => (t.id === id ? { ...t, ...patch } : t)) },
                })),
            removeTrait: (id) =>
                set((s) => ({ bot: s.bot && { ...s.bot, traits: s.bot.traits.filter((t) => t.id !== id) } })),
        }),
        { name: "prmptr-room", storage: createJSONStorage(() => localStorage) }
    )
);
