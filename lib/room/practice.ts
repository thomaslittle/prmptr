import { ME, type Guidance, type GutNotes, type MemoryNotes, type RoomLine, type RoomVoice } from "./types";

/**
 * Practice rooms. The people are made up and the lines are ours, so someone
 * can see what prmptr does before it hears anything real. With a model
 * connected the real team reads the scene; without one we show `written`,
 * which is by hand and labelled that way on screen.
 */
export interface Scene {
    id: string;
    title: string;
    place: string;
    goal: string;
    voices: RoomVoice[];
    lines: RoomLine[];
    /** Milliseconds each line waits before it appears. */
    pace: number[];
    written: { gut: GutNotes; memory: MemoryNotes; guidance: Guidance };
}

type Said = [who: number, text: string, options?: { maybe?: number; pace?: number }];

function voice(id: number, label: string, relation: string, notes = ""): RoomVoice {
    return { id, label, named: true, isMe: id === ME, relation, notes, nameOnly: false, source: null };
}

function said(id: string, rows: Said[]): Pick<Scene, "lines" | "pace"> {
    let at = Date.UTC(2026, 0, 1, 19, 42, 0);
    const pace: number[] = [];
    const lines = rows.map(([who, text, o], i): RoomLine => {
        pace.push(o?.pace ?? 1100);
        at += 2_000 + text.length * 60;
        return {
            id: `${id}-${i}`,
            text,
            at,
            voiceId: o?.maybe ? null : who,
            maybeVoiceId: o?.maybe ?? null,
            confidence: o?.maybe ? "unsure" : "sure",
            corrected: false,
            fixable: false,
        };
    });
    return { lines, pace };
}

export const SCENES: Scene[] = [
    {
        id: "dinner",
        title: "Your brother has a go",
        place: "Sunday dinner",
        goal: "Not have this fight again",
        voices: [voice(1, "Danny", "brother", "Looked after Mum when she broke her hip in March"), voice(2, "Mum", "mum"), voice(ME, "You", "")],
        ...said("dinner", [
            [2, "There's more potatoes if anyone wants them."],
            [ME, "Sorry I'm late, the traffic was fucking biblical."],
            [1, "Course it was."],
            [2, "Danny did the garden this week. All of it."],
            [ME, "Oh nice. Looks good, mate."],
            [1, "Yeah, well. Somebody has to."],
            [1, "Don't start.", { maybe: 2 }],
            [1, "Must be nice. Just turning up when it suits you.", { pace: 1500 }],
        ]),
        written: {
            gut: {
                people: [
                    { who: "Danny", feels: "worn out, wants it noticed", tell: "Somebody has to", sure: true },
                    { who: "Mum", feels: "bracing for a row", tell: "talks up the garden", sure: false },
                ],
                you: "stung, a bit guilty",
                under: "He's asking you to see how much he's been carrying.",
                need: "Him hearing you say it first, without a but.",
            },
            memory: {
                facts: [
                    { who: "Danny", fact: "Looked after Mum when she broke her hip in March." },
                    { who: "Danny", fact: "Did the whole garden this week. You said \"looks good\" and moved on." },
                ],
                keep: [{ who: "Danny", fact: "Wants the work noticed more than he wants help." }],
            },
            guidance: {
                hold: "That stung because some of it's true. Let it be true. You don't have to swing.",
                impulse: { say: "At least I don't need a round of applause for calling Mum.", cost: "Mum cries, and you both drive home right." },
                say: "Yeah. You've been carrying all of it and I've not said so. That's shit of me.",
                longer: "Yeah. You've been carrying all of it, the garden, Mum's hip, and I've turned up late and made a joke. That's shit of me. Give me a Saturday and tell me what needs doing.",
                split: "",
                ask: null,
            },
        },
    },
    {
        id: "client",
        title: "A client wants it for less",
        place: "Video call",
        goal: "Keep the job without dropping the price",
        voices: [voice(1, "Priya", "client", "Paid the last two invoices late"), voice(2, "Marcus", "her finance guy"), voice(ME, "You", "")],
        ...said("client", [
            [1, "We love it. Honestly, everybody here loves it."],
            [ME, "Great, that's what I like to hear."],
            [2, "The number's a bit of an issue though."],
            [1, "We've had another quote come in quite a lot lower."],
            [ME, "Okay. How much lower are we talking?"],
            [2, "About forty percent."],
            [1, "So could you do something on price? We'd really rather it was you.", { pace: 1500 }],
        ]),
        written: {
            gut: {
                people: [
                    { who: "Priya", feels: "wants you, needs cover", tell: "we'd really rather it was you", sure: true },
                    { who: "Marcus", feels: "testing if you'll fold", tell: "a bit of an issue", sure: false },
                ],
                you: "a jolt of panic",
                under: "She's asking for a reason to say yes that finance can live with.",
                need: "Something smaller, not something cheaper.",
            },
            memory: { facts: [{ who: "Priya", fact: "Paid the last two invoices late." }], keep: [] },
            guidance: {
                hold: "They've already picked you. Breathe before you answer. Whoever talks first about a discount pays for it.",
                impulse: { say: "I could probably do thirty percent off?", cost: "You work angry for six weeks and they'll ask again." },
                say: "I can't do the same job for less. I can do less of it. What could you live without?",
                longer: "I'm not going to match that, because I'd have to do a worse job and we'd both hate it. What I can do is cut the scope. If the second phase waits until spring, you're under budget. Want me to send that version today?",
                split: "",
                ask: null,
            },
        },
    },
    {
        id: "date",
        title: "Third drink, knees touching",
        place: "A bar, late",
        goal: "Not talk myself out of it",
        voices: [voice(1, "Sam", "date"), voice(ME, "You", "")],
        ...said("date", [
            [1, "So you cook."],
            [ME, "I cook one thing and I cook it very fucking well."],
            [1, "One thing."],
            [ME, "Carbonara. People have wept."],
            [1, "Mm. And that works, does it? As a line?"],
            [ME, "You're still sitting here."],
            [1, "You talk a very big game.", { pace: 1500 }],
        ]),
        written: {
            gut: {
                people: [{ who: "Sam", feels: "into it, making you work", tell: "You talk a very big game", sure: true }],
                you: "buzzing, about to overtalk",
                under: "That's a dare.",
                need: "One clear move, and room to say no.",
            },
            memory: { facts: [{ who: "Sam", fact: "Came back to the cooking twice." }], keep: [{ who: "Sam", fact: "Likes being teased back." }] },
            guidance: {
                hold: "That's an invitation, not a complaint. Slow down and hold their eye.",
                impulse: { say: "Ha, yeah, sorry, I do that when I'm nervous.", cost: "You hand back a yes you already had." },
                say: "I do. You should come home with me and fact-check it.",
                longer: "",
                split: "",
                ask: null,
            },
        },
    },
];

export function sceneById(id: string | null): Scene | undefined {
    return SCENES.find((s) => s.id === id);
}
