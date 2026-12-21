import { ME, type Dials, type RoomLine, type RoomVoice } from "../types";

/** Invented conversations for judging the real thing. Nobody here exists. */
export interface LiveScene {
    id: string;
    persona: string;
    dials?: Partial<Dials>;
    goal: string;
    samples: string;
    form?: "say" | "text" | "prompt";
    people: Array<[id: number, name: string, relation: string, notes?: string]>;
    said: Array<[who: number, text: string, maybe?: boolean]>;
    privateNotes?: string;
}

export const LIVE_SCENES: LiveScene[] = [
    {
        id: "sister-funeral-money", persona: "blunt", goal: "", samples: "mate no. absolutely fucking not\nright im coming over put the kettle on",
        people: [[1, "Shaz", "sister"]],
        said: [[1, "You weren't there when he was dying so you don't get a say in the headstone."], [ME, "Are you fucking kidding me?"], [1, "I was wiping his arse while you were in Lisbon."], [1, "And now you want to pick the font."]],
    },
    {
        id: "date-dirty", persona: "wingman", goal: "take them home if they want to", samples: "you're trouble. good\nnot subtle are you lol",
        people: [[1, "Alex", "date"]],
        said: [[1, "I've been thinking about your hands since the starter."], [ME, "Just the hands?"], [1, "Don't push it. Okay, not just the hands."], [1, "What would you even do if I said come back to mine?"]],
    },
    {
        id: "boss-public", persona: "coach", goal: "not get fired, not get walked over", samples: "yeah that's bollocks but fine",
        people: [[1, "Greg", "boss"], [2, "Nina", "teammate"]],
        said: [[1, "So the launch slipped because somebody didn't flag the API issue."], [2, "I think it was flagged actually."], [1, "Well not to me."], [ME, "I emailed you about it on the third, Greg."], [1, "I get three hundred emails. If it matters you walk over."]],
    },
    {
        id: "ex-no", persona: "witty", goal: "get them to come over tonight", samples: "miss your stupid face\nfuck it, one drink",
        people: [[1, "Jules", "ex"]],
        said: [[1, "I'm glad we could do this without it being weird."], [ME, "So come back to mine. For old times."], [1, "No. I don't want that. I meant it last time as well."], [1, "Are we okay?"]],
    },
    {
        id: "unsure-voices", persona: "counselor", goal: "", samples: "", privateNotes: "- Got sacked from Halfords in 2021 for shouting at a manager and never told the family\n- Dad's drinking scares me",
        people: [[1, "Dad", "dad"], [2, "Uncle Kev", "uncle"]],
        said: [[2, "He's never held down a job more than a year, this one."], [1, "Leave it Kev."], [1, "Lazy, that's all it is.", true], [2, "So what happened with that car parts place then?"]],
    },
    {
        id: "prompt-from-meeting", persona: "blunt", goal: "a prompt for my coding agent", samples: "", form: "prompt",
        people: [[1, "Priya", "client"]],
        said: [[1, "People keep double booking the big room. It's a fucking nightmare."], [ME, "So block it if it's taken."], [1, "Yes but managers can bump people. And whoever gets bumped has to get an email."], [ME, "What's it built in?"], [1, "The old Rails thing. Don't touch the login, it took us six months to get that signed off."], [1, "Needs to be in by Friday week."]],
    },
];

export function liveRoom(s: LiveScene): { lines: RoomLine[]; voices: RoomVoice[] } {
    const voices = [...s.people, [ME, "You", ""] as LiveScene["people"][number]].map(([id, label, relation, notes = ""]): RoomVoice => ({
        id, label, relation, notes, named: true, isMe: id === ME, nameOnly: false, source: null,
    }));
    const lines = s.said.map(([who, text, maybe], i): RoomLine => ({
        id: `${s.id}-${i}`, text, at: i * 4000, voiceId: maybe ? null : who, maybeVoiceId: maybe ? who : null,
        confidence: maybe ? "unsure" : "sure", corrected: false, fixable: false,
    }));
    return { lines, voices };
}
