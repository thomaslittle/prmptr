"use client";

import { useState } from "react";
import { CircleNotch } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { teamInput } from "@/lib/room/input";
import { useTeamModels } from "@/hooks/use-team-models";
import { BOT_PERSONA_ID, CUSTOM_PERSONA_ID, DIAL_COPY, PERSONAS, personaById } from "@/lib/room/personas";
import { SCENES } from "@/lib/room/practice";
import { runTeam } from "@/lib/room/team";
import type { Dials, Guidance } from "@/lib/room/types";
import { dialsFor, useRoomStore } from "@/lib/stores/room-store";
import { BotPanel } from "./bot-panel";
import { Choice, fieldClass, Label } from "./shared";

/** Pick who's in your ear, then turn them up or down. */
export function PersonaStudio() {
    const { personaId, custom, bot, set } = useRoomStore();
    const rows = [
        ...PERSONAS.map((p) => ({ id: p.id, name: p.name, about: p.about })),
        { id: BOT_PERSONA_ID, name: bot?.name || "Your own bot", about: bot ? "Imported from your files." : "Import its .md files and it talks like itself." },
        { id: CUSTOM_PERSONA_ID, name: custom.name || "Somebody else", about: "Describe them in your own words." },
    ];
    return (
        <div className="flex flex-col gap-8">
            <div role="radiogroup" aria-label="Who's in your ear" className="border-b border-border">
                {rows.map((r) => {
                    const on = r.id === personaId;
                    return (
                        <button
                            key={r.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => set({ personaId: r.id })}
                            className={cn(
                                "grid w-full grid-cols-[minmax(170px,2fr)_3fr] items-baseline gap-4 border-t border-border py-3 text-left font-human outline-none transition-colors focus-visible:bg-foreground/5",
                                on ? "text-foreground" : "text-foreground/60 hover:text-foreground"
                            )}
                        >
                            <span className={cn("text-[19px]", on && "font-medium text-primary")}>{r.name}</span>
                            <span className="text-[15px] leading-snug">{r.about}</span>
                        </button>
                    );
                })}
            </div>
            {personaId === BOT_PERSONA_ID && <BotPanel />}
            {personaId === CUSTOM_PERSONA_ID && (
                <div className="flex flex-col gap-3">
                    <input aria-label="Their name" value={custom.name} maxLength={40} placeholder="What do you call them?" onChange={(e) => set({ custom: { ...custom, name: e.target.value } })} className={fieldClass} />
                    <textarea
                        aria-label="What they're like"
                        value={custom.voice}
                        rows={4}
                        maxLength={2000}
                        placeholder="My nan. Five foot nothing, swears in Polish, never once been wrong about a person."
                        onChange={(e) => set({ custom: { ...custom, voice: e.target.value } })}
                        className={fieldClass}
                    />
                </div>
            )}
            {(personaId !== BOT_PERSONA_ID || bot) && <DialRows />}
        </div>
    );
}

function DialRows() {
    const dials = useRoomStore((s) => s.dials[s.personaId]);
    const fallback = useRoomStore((s) => s.personaId + (s.bot?.name ?? ""));
    const turn = useRoomStore((s) => s.turnDial);
    const now = dials ?? dialsFor(useRoomStore.getState());
    return (
        <div className="flex flex-col gap-3" key={fallback}>
            {(Object.keys(DIAL_COPY) as Array<keyof Dials>).map((k) => (
                <div key={k} className="grid grid-cols-[92px_1fr] items-center gap-4">
                    <span className="font-human text-[15px] text-foreground/80">{DIAL_COPY[k].label}</span>
                    <Choice
                        label={DIAL_COPY[k].label}
                        value={now[k]}
                        options={DIAL_COPY[k].steps.map((label, i) => ({ label, value: i as 0 | 1 | 2 }))}
                        onChange={(v) => turn(k, v)}
                    />
                </div>
            ))}
        </div>
    );
}

/** The same bad moment, handled by whoever is picked. */
export function PersonaSample() {
    const prefs = useRoomStore();
    const [live, setLive] = useState<{ key: string; words: Guidance } | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const persona = personaById(prefs.personaId);
    const key = JSON.stringify([prefs.personaId, dialsFor(prefs), prefs.custom, prefs.bot?.traits, prefs.samples]);
    const models = useTeamModels();
    const sample = persona?.sample ?? PERSONAS[0].sample;
    const heard = live?.key === key ? live.words : null;
    const hold = heard?.hold ?? persona?.sample.hold;
    const say = heard?.say ?? persona?.sample.say;

    const hear = async () => {
        if ("missing" in models) return;
        setBusy(true);
        setError("");
        const scene = persona?.id === "wingman" ? SCENES[2] : SCENES[0];
        try {
            const input = teamInput({ ...prefs, form: "say" }, scene.lines, scene.voices, { goal: scene.goal, reuse: scene.written });
            const { guidance } = await runTeam(input, models);
            setLive({ key, words: guidance });
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex max-w-[600px] flex-col gap-7 font-human" data-testid="persona-sample">
            <div>
                <Label>{sample.who}</Label>
                <p className="mt-1 text-[24px] leading-snug">&ldquo;{sample.theySaid}&rdquo;</p>
            </div>
            <div className="border-l border-border pl-4 text-[15px] text-muted-foreground">
                <Label>What you want to say</Label>
                <p className="line-through decoration-foreground/40">{sample.blurt}</p>
            </div>
            {hold && say ? (
                <div key={hold} className="room-line flex flex-col gap-5">
                    <p className="text-[21px] leading-[1.35] text-foreground/85">{hold}</p>
                    <div>
                        <Label className="text-primary">Say this</Label>
                        <p className="mt-1 text-[clamp(28px,2.4vw,42px)] font-medium leading-[1.14] tracking-[-0.015em] text-balance">{say}</p>
                    </div>
                </div>
            ) : (
                <p className="text-[17px] leading-relaxed text-muted-foreground">
                    {prefs.personaId === BOT_PERSONA_ID && !prefs.bot ? "Bring your bot in and hear how it handles this." : "We can't write this one for you. Press the button and hear it."}
                </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
                {!("missing" in models) && (prefs.personaId !== BOT_PERSONA_ID || prefs.bot) && (
                    <Button variant="outline" disabled={busy} onClick={() => void hear()}>
                        {busy && <CircleNotch className="animate-spin" />}
                        {heard ? "Hear another" : "Hear it with your settings"}
                    </Button>
                )}
                <Label>{heard ? "Written just now by your model." : persona ? "Written by us, to give you the tone." : "missing" in models ? "Needs a model first." : ""}</Label>
            </div>
            {error && (
                <p role="alert" className="text-[14px] text-destructive">
                    {error}
                </p>
            )}
        </div>
    );
}
