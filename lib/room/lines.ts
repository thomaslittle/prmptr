import type { FeedItem } from "@/lib/types";
import { ME, type Attribution, type RoomLine, type RoomVoice, type Voice, type VoicesState } from "./types";

const DEFAULT_LABEL = /^(Speaker|Voice) \d+$/;

/**
 * Put the latest word on who's speaking back onto the feed, so the feed, the
 * analysis pane and saved sessions all follow a correction.
 *
 * `deviceType` ends up meaning "me or them" rather than which device heard it:
 * with a room microphone, other people come in through the input too.
 */
export function applyVoices(items: FeedItem[], state: VoicesState): FeedItem[] {
    if (items.every((i) => !i.voice)) return items;
    const latest = new Map(state.lines.map((a) => [a.lineId, a]));
    const voices = new Map(state.voices.map((v) => [v.id, v]));
    return items.map((item) => {
        const voice = latest.get(item.id) ?? item.voice;
        if (!voice) return item;
        const who = voice.voiceId == null ? undefined : voices.get(voice.voiceId);
        const known = voice.confidence !== "unsure" && voice.voiceId != null;
        const label = who?.name?.trim() || (known ? `Speaker ${voice.voiceId}` : undefined);
        return {
            ...item,
            voice,
            deviceType: who?.isMe && known ? "input" : "output",
            speaker: known ? voice.voiceId! : undefined,
            speakerLabel: known ? label : undefined,
        };
    });
}

function lane(id: number, label: string, source: Voice | null, nameOnly = false): RoomVoice {
    return {
        id,
        label,
        named: !DEFAULT_LABEL.test(label),
        isMe: id === ME,
        relation: source?.relation ?? "",
        notes: source?.notes ?? "",
        nameOnly,
        source,
    };
}

/** Turn the feed into a room: who's here, and what each of them said. */
export function toRoom(items: FeedItem[], state: VoicesState): { lines: RoomLine[]; voices: RoomVoice[] } {
    const known = new Map(state.voices.map((v) => [v.id, v]));
    const mine = new Set(state.voices.filter((v) => v.isMe).map((v) => v.id));
    const laneOf = (id: number | null | undefined) => (id == null ? null : mine.has(id) ? ME : id);
    const labels = new Map<number, string>();
    const numbered = new Set<number>();

    const lines = items
        .filter((i) => i.type === "audio" && i.content.trim())
        .map((item): RoomLine => {
            const a: Attribution | undefined = item.voice;
            const base = { id: item.id, text: item.content.trim(), at: new Date(item.timestamp).getTime() || 0 };
            if (!a) {
                // The user's own microphone, or a service that numbers speakers
                // itself. Its numbers are a guess we can't check or correct.
                const voiceId = item.deviceType === "input" ? ME : (item.speaker ?? null);
                if (voiceId) {
                    labels.set(voiceId, item.speakerLabel ?? `Speaker ${voiceId}`);
                    numbered.add(voiceId);
                }
                const confidence = voiceId === ME ? "sure" : voiceId == null ? "unsure" : "likely";
                return { ...base, voiceId, maybeVoiceId: null, confidence, corrected: false, fixable: false };
            }
            const voiceId = item.deviceType === "input" ? ME : laneOf(a.voiceId);
            if (voiceId && item.speakerLabel) labels.set(voiceId, item.speakerLabel);
            return {
                ...base,
                voiceId,
                maybeVoiceId: laneOf(a.maybeVoiceId),
                confidence: a.confidence,
                corrected: a.corrected,
                fixable: known.size > 0,
            };
        })
        // The feed is newest first, so reverse before a stable sort on time.
        .reverse()
        .sort((a, b) => a.at - b.at);

    const here = new Set<number>();
    for (const l of lines) {
        if (l.voiceId != null) here.add(l.voiceId);
        else if (l.maybeVoiceId != null) here.add(l.maybeVoiceId);
    }
    const others = [...here]
        .filter((id) => id !== ME)
        .sort((a, b) => a - b)
        .map((id) => {
            const v = known.get(id);
            return lane(id, v?.name?.trim() || labels.get(id) || `Speaker ${id}`, v ?? null, !v && numbered.has(id));
        });
    const me = state.voices.find((v) => v.isMe) ?? null;
    return { lines, voices: here.has(ME) ? [...others, lane(ME, "You", me)] : others };
}
