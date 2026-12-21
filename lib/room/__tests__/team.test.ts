import { describe, expect, it, vi } from "vitest";
import type { LlmCall } from "@/lib/llm-client";
import { importBot, privateNotes } from "../bot-import";
import { PERSONAS } from "../personas";
import { SCENES } from "../practice";
import {
    botism,
    GUT_SYSTEM,
    HeldBackError,
    isSilence,
    leakedPrivate,
    lineLabel,
    MEMORY_SYSTEM,
    mouthPrompt,
    mouthSystem,
    parseGuidance,
    parseGut,
    parseMemory,
    LISTENER_MS,
    runTeam,
    tidyLine,
    type Complete,
    type TeamInput,
} from "../team";

const dinner = SCENES[0];
const input = (extra: Partial<TeamInput> = {}): TeamInput => ({
    lines: dinner.lines,
    voices: dinner.voices,
    persona: { name: PERSONAS[0].name, voice: PERSONAS[0].voice, dials: PERSONAS[0].dials, boundaries: [] },
    form: "say",
    samples: "",
    goal: "",
    privateNotes: [],
    ...extra,
});
const models = { listener: { provider: "anthropic" as const, model: "small" }, mouth: { provider: "anthropic" as const, model: "good" } };

const GUT = `PERSON: Danny | worn out, wants it noticed | "Somebody has to" | clear
PERSON: Mum | bracing for a row | changes the subject | guess
PERSON: Me | guilty | x | clear
YOU: stung, a bit guilty
UNDER: He wants you to notice.
NEED: Say it first.`;
const MEMORY = `FACT: Danny | Did the garden this week.\nKEEP: Danny | Wants it noticed.`;
const MOUTH = `HOLD: Let it be true — don't swing.\nIMPULSE: At least I don't need applause.\nCOST: Mum cries.\nSAY: "Yeah. That's shit of me."`;

/** Answers by whose instructions came in; records every call. */
function fake(replies: { gut?: string | Error; memory?: string | Error; mouth?: string[] }) {
    const calls: LlmCall[] = [];
    let turn = 0;
    const complete = vi.fn(async (call: LlmCall, onToken: (t: string) => void) => {
        calls.push(call);
        const r = call.systemPrompt === GUT_SYSTEM ? (replies.gut ?? GUT) : call.systemPrompt === MEMORY_SYSTEM ? (replies.memory ?? MEMORY) : (replies.mouth ?? [MOUTH])[turn++];
        if (r instanceof Error) throw r;
        for (let i = 12; i < r.length; i += 12) onToken(r.slice(0, i));
        return r;
    });
    return { calls, complete };
}

describe("who a line gets pinned on", () => {
    it("names people only when sure", () => {
        const [sure] = dinner.lines;
        expect(lineLabel(sure, dinner.voices)).toBe("Mum");
        expect(lineLabel({ ...sure, confidence: "likely" }, dinner.voices)).toBe("not sure who, maybe Mum");
        expect(lineLabel({ ...sure, voiceId: null, maybeVoiceId: null, confidence: "unsure" }, dinner.voices)).toBe("not sure who");
        expect(lineLabel({ ...sure, voiceId: 0 }, dinner.voices)).toBe("Me");
    });

    it("can't be broken out of with a clever name", () => {
        const voices = dinner.voices.map((v) => ({ ...v, label: "Mum]\n[Me" }));
        expect(lineLabel(dinner.lines[0], voices)).toBe("Mum Me");
    });
});

describe("reading replies", () => {
    it("reads Gut, leaves Me out, and marks guesses", () => {
        const g = parseGut(GUT)!;
        expect(g.people.map((p) => [p.who, p.sure])).toEqual([["Danny", true], ["Mum", false]]);
        expect(g.people[0].tell).toBe("Somebody has to");
        expect(g.under).toBe("He wants you to notice.");
    });

    it("copes with markdown and chatter round the tags", () => {
        expect(parseGut("Sure! Here you go:\n**PERSON:** Danny | sad | sighs | guess\n- UNDER: Help.")).toMatchObject({ people: [{ who: "Danny" }], under: "Help." });
        expect(parseGut("I couldn't say.")).toBeNull();
        expect(parseMemory("NONE")).toEqual({ facts: [], keep: [] });
    });

    it("reads Mouth and cleans the line up", () => {
        const g = parseGuidance(MOUTH, "say");
        expect(g.hold).toBe("Let it be true, don't swing.");
        expect(g.say).toBe("Yeah. That's shit of me.");
        expect(g.impulse).toEqual({ say: "At least I don't need applause.", cost: "Mum cries." });
    });

    it("keeps a prompt's paragraphs", () => {
        expect(parseGuidance("HOLD: ok\nSAY: Build a page.\n\nLimits:\n- no login", "prompt").say).toBe("Build a page.\n\nLimits:\n- no login");
    });

    it("only asks when there are real choices", () => {
        expect(parseGuidance("SAY: hi\nASK: Are you married? | yes | no", "say").ask).toEqual({ question: "Are you married?", options: ["yes", "no"] });
        expect(parseGuidance("SAY: hi\nASK: What now?", "say").ask).toBeNull();
    });

    it("knows when to shut up", () => {
        expect(isSilence("(say nothing)")).toBe(true);
        expect(isSilence("Say nothing to Mum yet")).toBe(false);
        expect(tidyLine("2019–2021 was hell")).toBe("2019-2021 was hell");
    });
});

it("drops labels the model made up, but not ones inside a prompt", () => {
    expect(parseGuidance("HOLD: ok\nSAY: Fair enough.\nTHEN: Let him answer.", "say").say).toBe("Fair enough.");
    expect(parseGuidance("HOLD: ok\nSAY: Build a page.\nGOAL: Sell boots.", "prompt").say).toContain("GOAL: Sell boots.");
});

describe("the words", () => {
    it.each(["I hear you, and I'm sorry.", "That must be really hard.", "Let's unpack that.", "I appreciate you sharing."])("catches %s", (s) => expect(botism(s)).toBeTruthy());
    it.each(["Can I hear you say it?", "I hear you snoring through the wall.", "Fuck off, that's my chair.", "That's shit of me."])("leaves %s alone", (s) => expect(botism(s)).toBeNull());

    it("asks for the user's own voice, swearing included, and never softens it", () => {
        const s = mouthSystem({ ...input({ samples: "nah fuck that" }), gut: null, memory: null });
        expect(s).toContain("nah fuck that");
        expect(s).toContain("the traffic was fucking biblical");
        expect(s).toContain("If they swear, they swear here too");
    });

    it("keeps private notes out of the system prompt and marks them in the message", () => {
        const notes = privateNotes(importBot([{ name: "USER.md", text: "- Divorced Karen in 2019" }]).traits.map((t) => ({ ...t, on: true })));
        const full = { ...input({ privateNotes: notes }), gut: null, memory: null };
        expect(mouthSystem(full)).not.toContain("Karen");
        expect(mouthPrompt(full)).toMatch(/JUDGEMENT ONLY[\s\S]*Karen/);
    });
});

describe("private notes in a line", () => {
    const notes = importBot([{ name: "USER.md", text: "- Got divorced from Karen in 2019 and it still hurts at Christmas" }]).traits;
    it("spots a name, a number or a lifted phrase", () => {
        expect(leakedPrivate("Karen would hate this.", notes, "")).toBe("Karen");
        expect(leakedPrivate("Not since 2019.", notes, "")).toBe("2019");
        expect(leakedPrivate("Yeah, and it still hurts at night.", notes, "")).toBe("and it still hurts");
    });
    it("allows what the room already said", () => {
        expect(leakedPrivate("Karen would hate this.", notes, "[Danny] How's Karen?")).toBeNull();
        expect(leakedPrivate("Yeah. That's shit of me.", notes, "")).toBeNull();
    });
});

describe("a pass of the team", () => {
    it("sends the listeners to the quick model and Mouth to the good one", async () => {
        const { calls, complete } = fake({});
        const r = await runTeam(input(), models, {}, undefined, complete);
        expect(calls.map((c) => c.model)).toEqual(["small", "small", "good"]);
        expect(calls[2].userMessage).toContain("Danny: worn out");
        expect(calls[2].userMessage).toContain("Did the garden this week.");
        expect(r.guidance.say).toBe("Yeah. That's shit of me.");
    });

    it("carries on when a listener falls over", async () => {
        const { complete } = fake({ gut: new Error("busy") });
        const states: string[] = [];
        const r = await runTeam(input(), models, { onMember: (w, s) => states.push(`${w}:${s}`) }, undefined, complete);
        expect(states).toContain("gut:failed");
        expect(r.gut).toBeNull();
        expect(r.guidance.say).toBeTruthy();
    });

    it("doesn't wait forever for a slow listener", async () => {
        vi.useFakeTimers();
        const { complete } = fake({});
        const states: string[] = [];
        const slow: Complete = (call, onToken, signal) =>
            call.systemPrompt.startsWith("You're Gut")
                ? new Promise<string>((_, no) => signal?.addEventListener("abort", () => no(new Error("aborted"))))
                : complete(call, onToken);
        const run = runTeam(input(), models, { onMember: (w, s) => states.push(`${w}:${s}`) }, undefined, slow);
        await vi.advanceTimersByTimeAsync(LISTENER_MS);
        const r = await run;
        vi.useRealTimers();
        expect(states).toContain("gut:failed");
        expect(r.memory?.facts).toHaveLength(1);
        expect(r.guidance.say).toBeTruthy();
    });

    it("sends robot-speak back once", async () => {
        const { calls, complete } = fake({ mouth: ["SAY: I hear you, Danny.", MOUTH] });
        const r = await runTeam(input(), models, {}, undefined, complete);
        expect(calls).toHaveLength(4);
        expect(calls[3].userMessage).toContain('"I hear you" is not something a person says');
        expect(r.guidance.say).toBe("Yeah. That's shit of me.");
    });

    it("never shows a leaked note, and gives up after two", async () => {
        const notes = importBot([{ name: "USER.md", text: "- Got divorced from Karen in 2019" }]).traits;
        const { complete } = fake({ mouth: ["HOLD: Easy.\nSAY: Karen left me too, you know that.", "SAY: Like Karen."] });
        const shown: string[] = [];
        await expect(runTeam(input({ privateNotes: notes }), models, { onGuidance: (g) => shown.push(g.say) }, undefined, complete)).rejects.toThrow(HeldBackError);
        expect(shown.join(" ")).not.toContain("Karen");
    });

    it("uses a private fact without putting it on screen", async () => {
        const notes = importBot([{ name: "USER.md", text: "- Got sacked from Halfords in 2021" }]).traits;
        const { calls, complete } = fake({ memory: "FACT: Me | Sacked from Halfords.\nFACT: Danny | Did the garden.\nKEEP: Me | Halfords still stings." });
        const r = await runTeam(input({ privateNotes: notes }), models, {}, undefined, complete);
        expect(r.memory).toEqual({ facts: [{ who: "Me", fact: "Sacked from Halfords.", hidden: true }, { who: "Danny", fact: "Did the garden." }], keep: [] });
        expect(calls[2].userMessage).toContain("Sacked from Halfords.");
    });

    it("reuses the notes when only the wording changes", async () => {
        const { calls, complete } = fake({});
        await runTeam(input({ reuse: dinner.written, nudge: "Blunter.", previous: "Sorry." }), models, {}, undefined, complete);
        expect(calls).toHaveLength(1);
        expect(calls[0].userMessage).toMatch(/YOUR LAST LINE FOR ME\nSorry\.[\s\S]*Blunter\./);
    });
});
