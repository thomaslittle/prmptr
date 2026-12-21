"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaretDown, CircleNotch, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { readClock, shouldRead } from "@/lib/room/clock";
import { guidanceEntry, teamInput } from "@/lib/room/input";
import { toRoom } from "@/lib/room/lines";
import { useTeamModels } from "@/hooks/use-team-models";
import { SCENES, sceneById } from "@/lib/room/practice";
import { ME, type OutputForm } from "@/lib/room/types";
import { personaBrief, useRoomStore } from "@/lib/stores/room-store";
import { useSessionStore } from "@/lib/stores/session-store";
import { useSettingsStore } from "@/lib/stores/settings-store";
import { useTeamStore } from "@/lib/stores/team-store";
import { useVoicesStore } from "@/lib/stores/voices-store";
import type { FeedItem, ResponseEntry } from "@/lib/types";
import { GuidancePanel, TeamStrip } from "./guidance";
import { Lanes } from "./lanes";
import { PersonaSample, PersonaStudio } from "./persona-studio";
import { Choice, Label } from "./shared";

const FORMS: Array<{ value: OutputForm; label: string; title: string }> = [
    { value: "say", label: "Say it", title: "A line to say out loud" },
    { value: "text", label: "Text it", title: "A message to send" },
    { value: "prompt", label: "Prompt it", title: "Turn the conversation into a prompt for an AI" },
];

interface RoomProps {
    items: FeedItem[];
    /** False when looking at a saved session, whose voices are gone. */
    live: boolean;
    listening: boolean;
    someoneTalking: boolean;
    /** Goes up each time the analyze shortcut is pressed. */
    runCount: number;
    scene: string | null;
    onScene: (id: string | null) => void;
    onStart: () => void;
    onSettings: () => void;
    onEntry: (entry: ResponseEntry) => void;
}

const NO_VOICES = { voices: [], lines: [] };

export function Room({ items, live, listening, someoneTalking, runCount, scene: sceneId, onScene, onStart, onSettings, onEntry }: RoomProps) {
    const prefs = useRoomStore();
    const session = useSessionStore((s) => s.config);
    const settings = useSettingsStore((s) => s.settings);
    const team = useTeamStore();
    const voicesState = useVoicesStore();
    const [choosing, setChoosing] = useState(false);
    const scene = sceneById(sceneId);
    const shown = useScenePlayback(sceneId);

    const { lines, voices } = useMemo(() => {
        if (!scene) return toRoom(items, live ? voicesState : NO_VOICES);
        const lines = scene.lines.slice(0, shown);
        return { lines, voices: scene.voices };
    }, [scene, shown, items, live, voicesState]);

    const now = useNow(listening || !!scene);
    const playing = !!scene && shown < scene.lines.length;
    const clockLines = scene ? lines.map((l, i) => ({ ...l, at: now - (lines.length - 1 - i) * 2_000 - 400 })) : lines;
    const talking = scene ? playing : someoneTalking;
    const clock = listening || scene ? readClock(clockLines, voices, now, talking) : null;

    const models = useTeamModels();
    const missing = "missing" in models ? models.missing : null;
    const persona = personaBrief(prefs);
    // Practice still works when the model doesn't, as long as we say so.
    const [fellBack, setFellBack] = useState<string | null>(null);
    const byHand = !!scene && (!!missing || fellBack === scene.id);

    const read = useCallback(
        (nudge?: string) => {
            if (lines.length === 0) return;
            const t = useTeamStore.getState();
            if ("missing" in models) {
                if (scene) t.show({ ...scene.written, readUpTo: lines.at(-1)!.id });
                return;
            }
            const p = useRoomStore.getState();
            const again = nudge ? { nudge, previous: t.guidance?.say, reuse: { gut: t.gut, memory: t.memory } } : {};
            const input = teamInput(p, lines, voices, { ...again, ...(scene && !p.goal ? { goal: scene.goal } : {}) });
            const run = t.run({ input, models, onDone: scene ? () => setFellBack(null) : (g) => onEntry(guidanceEntry(g, session)) });
            if (!scene || nudge) return;
            void run.then(() => {
                if (!useTeamStore.getState().error) return;
                useTeamStore.getState().show({ ...scene.written, readUpTo: lines.at(-1)!.id });
                setFellBack(scene.id);
            });
        },
        [lines, voices, models, scene, onEntry, session]
    );
    const readRef = useRef(read);
    useEffect(() => {
        readRef.current = read;
    });

    // Changing what kind of words you want rewrites them, reusing the notes.
    const setForm = (form: OutputForm) => {
        prefs.set({ form });
        if (team.guidance && !byHand) setTimeout(() => readRef.current("Same moment, but in the new form."), 0);
    };

    const seenRuns = useRef(runCount);
    useEffect(() => {
        if (seenRuns.current === runCount) return;
        seenRuns.current = runCount;
        readRef.current();
    }, [runCount]);

    // Read the room by itself when somebody else has finished saying something.
    useEffect(() => {
        if (scene || !listening || !prefs.auto || missing || team.running) return;
        if (shouldRead({ lines, readUpTo: team.readUpTo, now, someoneTalking, lastRunAt: team.lastRunAt })) readRef.current();
    }, [scene, listening, prefs.auto, missing, team.running, team.readUpTo, team.lastRunAt, lines, now, someoneTalking]);

    // A practice scene ends with the team having a look.
    const sceneDone = !!scene && !playing;
    useEffect(() => {
        if (!sceneDone) return;
        const t = setTimeout(() => readRef.current(), 500);
        return () => clearTimeout(t);
    }, [sceneDone, sceneId]);

    const upTo = lines.findIndex((l) => l.id === team.readUpTo);
    const newSince = team.guidance && upTo >= 0 ? lines.slice(upTo + 1).filter((l) => l.voiceId !== ME).length : 0;
    const quiet = lines.length === 0 && !scene;

    const keep = (who: string, fact: string) => {
        const v = voices.find((x) => x.label.toLowerCase() === who.toLowerCase());
        if (!v?.source) return;
        const notes = [v.notes, fact].filter(Boolean).join("\n").slice(0, 600);
        void voicesState.describe(v.source.id, { name: v.label, relation: v.relation, notes, isMe: v.isMe });
    };

    return (
        <div className="flex h-full min-h-0 flex-col-reverse min-[980px]:flex-row" data-testid="room">
            <section aria-label="The room" className="flex min-h-0 min-w-0 flex-1 flex-col">
                {scene && (
                    <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-5">
                        <Label>
                            Practice: {scene.title.toLowerCase()}. These people aren&apos;t real and nothing is listening.
                        </Label>
                        <Button variant="ghost" size="sm" onClick={() => onScene(null)}>
                            <X /> Leave practice
                        </Button>
                    </div>
                )}
                {quiet ? (
                    <Quiet listening={listening} missing={missing} onStart={onStart} onSettings={onSettings} onScene={onScene} />
                ) : (
                    <Lanes lines={lines} voices={voices} gut={team.gut} />
                )}
            </section>

            <section
                aria-label="Guidance"
                className="flex min-h-0 min-w-0 flex-1 flex-col border-border bg-card max-[979px]:flex-[2] max-[979px]:border-b min-[980px]:max-w-[880px] min-[980px]:basis-[46%] min-[980px]:border-l min-[980px]:grow-0"
            >
                <div className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-8 py-2">
                    <button
                        type="button"
                        onClick={() => setChoosing(true)}
                        className="flex items-baseline gap-2 outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        aria-label={`In your ear: ${persona.name}. Change`}
                    >
                        <Label>In your ear</Label>
                        <span className="font-human text-[16px] font-medium">{persona.name}</span>
                        <CaretDown className="size-3 self-center text-muted-foreground" />
                    </button>
                    {!byHand && <Choice label="What you want back" value={prefs.form} options={FORMS} onChange={setForm} />}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-8 py-5 min-[980px]:py-7">
                    <label className="mb-6 flex items-baseline gap-3 border-b border-border pb-2 focus-within:border-ring">
                        <Label className="shrink-0">You want</Label>
                        <input
                            value={prefs.goal}
                            maxLength={300}
                            onChange={(e) => prefs.set({ goal: e.target.value })}
                            placeholder={scene ? scene.goal : "to keep the job without dropping the price"}
                            className="w-full bg-transparent font-human text-[16px] outline-none placeholder:text-muted-foreground/55"
                        />
                    </label>
                    {missing && !scene && lines.length > 0 ? (
                        <div className="flex flex-col items-start gap-3 font-human">
                            <p className="text-[20px]">prmptr can hear them, but it has nothing to think with.</p>
                            <p className="text-[15px] text-muted-foreground">{missing}</p>
                            <Button onClick={onSettings}>Connect a model</Button>
                        </div>
                    ) : quiet && !listening ? (
                        <PersonaSample />
                    ) : (
                        <GuidancePanel clock={clock} newSince={newSince} onNudge={read} onRetry={() => read()} byHand={byHand} />
                    )}
                </div>

                <TeamStrip voices={voices} lines={lines} clock={clock} byHand={byHand && !!team.guidance} modelFailed={!missing} onKeep={scene || !live ? undefined : keep} />

                <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-t border-border px-8">
                    <label className="flex cursor-pointer items-center gap-2 text-[11px] text-muted-foreground">
                        <input type="checkbox" checked={prefs.auto} onChange={(e) => prefs.set({ auto: e.target.checked })} className="accent-primary" />
                        Read the room without being asked
                    </label>
                    {team.running ? (
                        <Button variant="outline" onClick={team.stop}>
                            <CircleNotch className="animate-spin" /> Stop
                        </Button>
                    ) : (
                        <Button disabled={lines.length === 0 || playing || (!!missing && !scene)} onClick={() => read()} title={settings.shortcuts.analyze.label}>
                            Read the room
                        </Button>
                    )}
                </div>
            </section>

            <Dialog open={choosing} onOpenChange={setChoosing}>
                <DialogContent className="flex h-[88vh] w-[92vw] max-w-[1320px] flex-col gap-0 overflow-hidden">
                    <DialogHeader>
                        <DialogTitle className="font-human text-[17px]">Who&apos;s in your ear?</DialogTitle>
                        <DialogClose render={<Button variant="ghost" size="icon-sm" aria-label="Close" />}>
                            <X />
                        </DialogClose>
                    </DialogHeader>
                    <div className="grid min-h-0 flex-1 grid-cols-1 min-[980px]:grid-cols-[1.1fr_1fr]">
                        <div className="min-h-0 overflow-y-auto p-8">
                            <PersonaStudio />
                        </div>
                        <div className="hidden min-h-0 items-center overflow-y-auto border-l border-border bg-card p-12 min-[980px]:flex">
                            <PersonaSample />
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

/** Before anybody has spoken. */
function Quiet({ listening, missing, onStart, onSettings, onScene }: { listening: boolean; missing: string | null; onStart: () => void; onSettings: () => void; onScene: (id: string) => void }) {
    return (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-10 overflow-y-auto px-[max(2rem,7%)] py-10 font-human">
            {listening ? (
                <div>
                    <p className="text-[clamp(30px,3vw,52px)] font-medium leading-[1.08] tracking-[-0.02em]">Listening.</p>
                    <p className="mt-3 max-w-[44ch] text-[17px] leading-relaxed text-muted-foreground">
                        Each voice gets its own column when it speaks. Tap a name to say who it is.
                    </p>
                </div>
            ) : (
                <div>
                    <h1 className="max-w-[16ch] text-[clamp(34px,3.6vw,64px)] font-medium leading-[1.04] tracking-[-0.025em] text-balance">Let it hear the room.</h1>
                    <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-muted-foreground">
                        It works out who&apos;s talking and what they mean, then helps you say the right thing instead of the first thing.
                    </p>
                    <div className="mt-7 flex flex-wrap items-center gap-3">
                        <Button size="lg" className="px-4 text-[13px]" onClick={onStart}>
                            Start listening
                        </Button>
                        {missing && (
                            <Button size="lg" variant="outline" className="px-4 text-[13px]" onClick={onSettings}>
                                Connect a model
                            </Button>
                        )}
                    </div>
                </div>
            )}
            {!listening && (
                <div className="max-w-[640px]">
                    <Label>Or try it on people who aren&apos;t real</Label>
                    <ul className="mt-2 border-b border-border">
                        {SCENES.map((s) => (
                            <li key={s.id}>
                                <button
                                    type="button"
                                    onClick={() => onScene(s.id)}
                                    className="flex w-full items-baseline justify-between gap-4 border-t border-border py-3 text-left text-[17px] text-foreground/80 outline-none hover:text-foreground focus-visible:bg-foreground/5"
                                >
                                    {s.title}
                                    <span className="text-[14px] text-muted-foreground">{s.place}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

/** Ticks while something is happening, so Clock can count the quiet. */
function useNow(on: boolean): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!on) return;
        const t = setInterval(() => setNow(Date.now()), 500);
        return () => clearInterval(t);
    }, [on]);
    return now;
}

/** Lets a practice scene unfold at talking pace. Returns how many lines are out. */
function useScenePlayback(id: string | null): number {
    const [state, setState] = useState({ id, shown: 0 });
    const shown = state.id === id ? state.shown : 0;
    useEffect(() => {
        const scene = sceneById(id);
        if (!scene || shown >= scene.lines.length) return;
        const t = setTimeout(() => setState({ id, shown: shown + 1 }), shown === 0 ? 350 : scene.pace[shown]);
        return () => clearTimeout(t);
    }, [id, shown]);
    return shown;
}
