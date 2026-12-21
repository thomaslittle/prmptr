import type { ResponseEntry, SessionConfig } from "@/lib/types";
import { sessionModelLabel } from "@/lib/model-display";
import { activeNotes, personaBrief, type RoomPrefs } from "@/lib/stores/room-store";
import { isSilence, type TeamInput } from "./team";
import type { Guidance, RoomLine, RoomVoice } from "./types";

/** Everything one pass of the team needs, from the user's current choices. */
export function teamInput(prefs: RoomPrefs, lines: RoomLine[], voices: RoomVoice[], extra: Partial<TeamInput> = {}): TeamInput {
    return {
        lines,
        voices,
        persona: personaBrief(prefs),
        form: prefs.form,
        samples: prefs.samples,
        goal: prefs.goal,
        privateNotes: activeNotes(prefs),
        ...extra,
    };
}

/**
 * What goes into history and the overlay. Only the steer and the words: Gut's
 * and Memory's notes can hold private things, so they stay on the panel.
 */
export function guidanceEntry(g: Guidance, session: SessionConfig): ResponseEntry {
    const silent = isSilence(g.say);
    return {
        id: `resp-${Date.now()}`,
        content: `${g.hold}\n\n**Say this**\n${silent ? "Nothing. Let it sit." : g.say}`,
        spoken: silent ? g.hold : g.say,
        timestamp: new Date().toISOString(),
        model: sessionModelLabel(session),
        type: "analysis",
    };
}

