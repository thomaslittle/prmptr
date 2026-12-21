import { ME, type RoomLine, type RoomVoice } from "./types";

/**
 * Clock: is it your turn? Worked out from timing alone, so it is instant,
 * free, and never waits for a model.
 */
export interface ClockRead {
    state: "idle" | "listen" | "yours" | "open" | "landing";
    text: string;
}

const LANDING_MS = 2_500;
const QUIET_MS = 6_000;

export function speakerName(line: RoomLine, voices: RoomVoice[]): string {
    if (line.confidence === "unsure" || line.voiceId == null) return "";
    return voices.find((v) => v.id === line.voiceId && v.named)?.label ?? "";
}

export function readClock(
    lines: RoomLine[],
    voices: RoomVoice[],
    now: number,
    someoneTalking: boolean
): ClockRead {
    const last = lines.at(-1);
    if (someoneTalking && last) return { state: "listen", text: "Let them finish." };
    if (!last) return { state: "idle", text: "Nobody's spoken yet." };
    const gap = now - last.at;
    if (last.voiceId === ME) {
        return gap < LANDING_MS
            ? { state: "landing", text: "Said it. Now let it land." }
            : { state: "landing", text: "You spoke last. Leave them room." };
    }
    const name = speakerName(last, voices);
    if (/\?\s*$/.test(last.text)) {
        return { state: "yours", text: name ? `${name} asked something. Your turn.` : "That was a question. Your turn." };
    }
    if (gap >= QUIET_MS) {
        return { state: "open", text: `Quiet for ${Math.floor(gap / 1000)}s. Speak, or let it sit.` };
    }
    return { state: "yours", text: name ? `${name} stopped. You can go.` : "They stopped. You can go." };
}

/**
 * Should the team read the room by itself now? Only when somebody else has
 * said something new, nobody is mid-sentence, and it hasn't just run.
 */
export function shouldRead(input: {
    lines: RoomLine[];
    readUpTo: string | null;
    now: number;
    someoneTalking: boolean;
    lastRunAt: number;
    minGapMs?: number;
}): boolean {
    const { lines, readUpTo, now, someoneTalking, lastRunAt, minGapMs = 6_000 } = input;
    const last = lines.at(-1);
    if (!last || someoneTalking || last.voiceId === ME) return false;
    if (now - lastRunAt < minGapMs) return false;
    const from = readUpTo ? lines.findIndex((l) => l.id === readUpTo) + 1 : 0;
    const fresh = lines.slice(from).filter((l) => l.voiceId !== ME);
    return fresh.reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0) >= 3;
}
