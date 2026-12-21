import type { LLMProvider, LocalAiRoute } from "@/lib/types";

// ─── Voices (mirrors src-tauri/src/transcription/voices.rs) ───

export type Confidence = "sure" | "likely" | "unsure";

/** Who one line belongs to. `voiceId` is empty when we won't say. */
export interface Attribution {
    lineId: string;
    voiceId: number | null;
    maybeVoiceId: number | null;
    confidence: Confidence;
    corrected: boolean;
}

export interface Voice {
    id: number;
    name: string | null;
    isMe: boolean;
    relation: string;
    notes: string;
    personId: string | null;
    suggested: { personId: string; name: string } | null;
    speechSecs: number;
    canRemember: boolean;
}

export interface VoicesState {
    voices: Voice[];
    lines: Attribution[];
}

export interface SavedPerson {
    id: string;
    name: string;
    isMe: boolean;
    relation: string;
    notes: string;
    agreedAt: string;
    /** False when the voiceprint came from an older model and must be redone. */
    usable: boolean;
}

// ─── The room ───

/** One thing somebody said, with the identity questions already answered. */
export interface RoomLine {
    id: string;
    text: string;
    at: number;
    /** 0 is always the user. Empty when nobody is claimed. */
    voiceId: number | null;
    maybeVoiceId: number | null;
    confidence: Confidence;
    corrected: boolean;
    /** False when there is no voice matching behind it (Deepgram, old sessions). */
    fixable: boolean;
}

/** The user's lane. Session voices from Rust start at 1. */
export const ME = 0;

export interface RoomVoice {
    /** Lane id: `ME` or the session voice id. */
    id: number;
    label: string;
    named: boolean;
    isMe: boolean;
    relation: string;
    notes: string;
    /** A service numbered this speaker, so only the name can be changed. */
    nameOnly: boolean;
    /** The Rust voice behind the lane, when there is one. */
    source: Voice | null;
}

// ─── Persona ───

export interface Dials {
    /** 0 never, 1 when it lands, 2 like a sailor. */
    swearing: 0 | 1 | 2;
    /** 0 dry, 1 warm, 2 very warm. */
    warmth: 0 | 1 | 2;
    /** 0 straight, 1 the odd one, 2 can't help it. */
    jokes: 0 | 1 | 2;
    /** 0 gentle, 1 honest, 2 no mercy. */
    push: 0 | 1 | 2;
    /** 0 off, 1 flirty, 2 filthy. */
    dirty: 0 | 1 | 2;
}

export interface Moment {
    who: string;
    theySaid: string;
    blurt: string;
    hold: string;
    say: string;
}

export interface Persona {
    id: string;
    name: string;
    /** What it's like to have them in your ear. */
    about: string;
    /** Instructions for the model. */
    voice: string;
    dials: Dials;
    /** Hand-written, to show the tone before anything runs. */
    sample: Moment;
}

// ─── The team ───

export type OutputForm = "say" | "text" | "prompt";

export interface PersonRead {
    who: string;
    feels: string;
    tell: string;
    sure: boolean;
}

export interface GutNotes {
    people: PersonRead[];
    you: string;
    under: string;
    need: string;
}

export interface MemoryNotes {
    /** `hidden` facts came from private notes: used, but not put on screen. */
    facts: Array<{ who: string; fact: string; hidden?: boolean }>;
    keep: Array<{ who: string; fact: string }>;
}

export interface Guidance {
    hold: string;
    /** What they'd blurt out of spite, panic, shame or ego, and what it costs. */
    impulse: { say: string; cost: string } | null;
    say: string;
    longer: string;
    /** Set when Gut and Memory pull different ways. */
    split: string;
    ask: { question: string; options: string[] } | null;
}

export interface ModelChoice {
    provider: LLMProvider;
    model: string;
    localAi?: LocalAiRoute;
}
