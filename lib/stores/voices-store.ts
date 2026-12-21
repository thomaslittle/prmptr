import { create } from "zustand";
import {
    answerVoiceSuggestion,
    correctLine,
    describeVoice,
    getVoices,
    newVoicesSession,
    onVoicesChanged,
    rememberVoice,
} from "@/lib/tauri";
import type { VoicesState } from "@/lib/room/types";

interface VoicesStore extends VoicesState {
    /** Follow Rust's view of who's speaking. Returns the unsubscribe. */
    follow: () => () => void;
    reset: () => Promise<void>;
    correct: (lineId: string, voiceId: number | null) => Promise<void>;
    describe: (voiceId: number, details: { name: string; relation: string; notes: string; isMe: boolean }) => Promise<void>;
    answer: (voiceId: number, personId: string, yes: boolean) => Promise<void>;
    remember: (voiceId: number, agreed: boolean) => Promise<void>;
}

/** Live mirror of the voices Rust is tracking. Rust owns the truth. */
export const useVoicesStore = create<VoicesStore>()((set) => ({
    voices: [],
    lines: [],
    follow: () => {
        let stop: (() => void) | undefined;
        let gone = false;
        void onVoicesChanged((state) => set(state)).then((fn) => (gone ? fn() : (stop = fn)));
        void getVoices().then((state) => !gone && set(state)).catch(() => {});
        return () => {
            gone = true;
            stop?.();
        };
    },
    reset: async () => set(await newVoicesSession()),
    correct: async (lineId, voiceId) => set(await correctLine(lineId, voiceId)),
    describe: async (voiceId, details) => set(await describeVoice(voiceId, details)),
    answer: async (voiceId, personId, yes) => set(await answerVoiceSuggestion(voiceId, personId, yes)),
    remember: async (voiceId, agreed) => set(await rememberVoice(voiceId, agreed)),
}));
