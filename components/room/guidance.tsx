"use client";

import { useEffect, useState } from "react";
import { ArrowCounterClockwise, Check, Copy } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LlmRequestError } from "@/lib/llm-errors";
import { useTeamStore } from "@/lib/stores/team-store";
import { isSilence } from "@/lib/room/team";
import type { ClockRead } from "@/lib/room/clock";
import type { Guidance, OutputForm, RoomLine, RoomVoice } from "@/lib/room/types";
import { Label } from "./shared";

const NUDGES: Record<OutputForm, Array<{ label: string; ask: string }>> = {
    say: [
        { label: "Softer", ask: "Same point, softer. Don't lose the honesty." },
        { label: "Blunter", ask: "Same point, blunter. Fewer words." },
        { label: "Funnier", ask: "Make it funny, but it still has to land the point." },
        { label: "Dirtier", ask: "Ruder and dirtier, in my own voice. Only as far as this room can take." },
        { label: "Something else", ask: "Not that. Try a different angle completely." },
    ],
    text: [
        { label: "Shorter", ask: "Shorter. Like I'd really text it." },
        { label: "Softer", ask: "Same point, softer." },
        { label: "Blunter", ask: "Same point, blunter." },
        { label: "Funnier", ask: "Make it funny, but it still has to land the point." },
        { label: "Something else", ask: "Not that. Try a different angle completely." },
    ],
    prompt: [
        { label: "Tighter", ask: "Cut everything the AI doesn't need. Keep every fact and limit." },
        { label: "More detail", ask: "Use more of what was said: background, limits and edge cases." },
        { label: "Clearer finish line", ask: "Be more exact about what to hand back and how to tell it's right." },
    ],
};

const FORM_LABEL: Record<OutputForm, string> = { say: "Say this", text: "Send this", prompt: "Paste this" };

export function GuidancePanel({
    clock,
    newSince,
    onNudge,
    onRetry,
    byHand,
}: {
    clock: ClockRead | null;
    /** Lines other people have added since this was written. */
    newSince: number;
    onNudge: (ask: string) => void;
    onRetry: () => void;
    byHand: boolean;
}) {
    const { guidance, form, running, error } = useTeamStore();
    const stale = newSince > 0 && !running;
    return (
        <div className="flex flex-col gap-7">
            {clock && (
                <p
                    data-testid="clock"
                    className={cn("font-human text-[15px]", clock.state === "yours" ? "text-primary" : "text-muted-foreground")}
                >
                    {clock.text}
                </p>
            )}
            {error ? (
                <Problem error={error} onRetry={onRetry} />
            ) : guidance && (guidance.hold || guidance.say) ? (
                <Words guidance={guidance} form={form} running={running} stale={stale} onNudge={onNudge} byHand={byHand} onRetry={onRetry} />
            ) : running ? (
                <p className="font-human text-[22px] leading-snug text-muted-foreground">Listening to what they meant…</p>
            ) : null}
        </div>
    );
}

function Words({
    guidance: g,
    form,
    running,
    stale,
    onNudge,
    onRetry,
    byHand,
}: {
    guidance: Guidance;
    form: OutputForm;
    running: boolean;
    stale: boolean;
    onNudge: (ask: string) => void;
    onRetry: () => void;
    byHand: boolean;
}) {
    const [longer, setLonger] = useState(false);
    const silent = isSilence(g.say);
    const words = longer && g.longer ? g.longer : g.say;
    return (
        <>
            {g.hold && (
                <p data-testid="hold" className="max-w-[34ch] font-human text-[24px] leading-[1.35] text-foreground/85">
                    {g.hold}
                </p>
            )}
            {g.impulse && (
                <div data-testid="impulse" className="max-w-[52ch] border-l border-border pl-4 font-human text-[15px] leading-relaxed text-muted-foreground">
                    <Label className="block">What you want to say</Label>
                    <p className="line-through decoration-foreground/40">{g.impulse.say}</p>
                    {g.impulse.cost && <p className="text-foreground/75">{g.impulse.cost}</p>}
                </div>
            )}
            {g.say && (
                <div className={cn("transition-opacity", stale && "opacity-55")}>
                    <div className="mb-2 flex items-center gap-3">
                        <Label className="text-primary">{silent ? "Your move" : FORM_LABEL[form]}</Label>
                        {stale && (
                            <button type="button" onClick={onRetry} className="flex items-center gap-1 text-[11px] text-foreground underline underline-offset-4">
                                <ArrowCounterClockwise className="size-3" /> They&apos;ve said more since. Read it again
                            </button>
                        )}
                    </div>
                    <p
                        data-testid="say"
                        className={cn(
                            "whitespace-pre-wrap text-foreground",
                            form === "prompt"
                                ? "max-h-[46vh] overflow-auto border border-border bg-card p-5 text-[13px] leading-relaxed"
                                : longer
                                  ? "font-human text-[24px] leading-[1.35]"
                                  : "font-human text-[clamp(28px,2.35vw,44px)] font-medium leading-[1.16] tracking-[-0.015em] text-balance"
                        )}
                    >
                        {silent ? "Say nothing." : words}
                    </p>
                </div>
            )}
            {!running && g.say && (
                <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
                    {!silent && <CopyButton text={words} />}
                    {g.longer && (
                        <Button variant="ghost" onClick={() => setLonger((v) => !v)}>
                            {longer ? "Short version" : "Longer version"}
                        </Button>
                    )}
                    {!byHand &&
                        NUDGES[form].map((n) => (
                            <Button key={n.label} variant="ghost" className="text-muted-foreground" onClick={() => onNudge(n.ask)}>
                                {n.label}
                            </Button>
                        ))}
                </div>
            )}
            {!running && g.ask && !byHand && (
                <div className="flex flex-col gap-2">
                    <p className="font-human text-[16px] text-foreground/85">{g.ask.question}</p>
                    <div className="flex flex-wrap gap-2">
                        {g.ask.options.map((o) => (
                            <Button key={o} variant="outline" className="font-human text-[14px]" onClick={() => onNudge(`You asked "${g.ask!.question}" The answer is: ${o}`)}>
                                {o}
                            </Button>
                        ))}
                    </div>
                </div>
            )}
        </>
    );
}

export function CopyButton({ text }: { text: string }) {
    const [state, setState] = useState<"idle" | "done" | "failed">("idle");
    useEffect(() => {
        if (state === "idle") return;
        const t = setTimeout(() => setState("idle"), 1600);
        return () => clearTimeout(t);
    }, [state]);
    return (
        <Button
            onClick={() =>
                void navigator.clipboard.writeText(text).then(
                    () => setState("done"),
                    () => setState("failed")
                )
            }
        >
            {state === "done" ? <Check weight="bold" /> : <Copy weight="bold" />}
            {state === "done" ? "Copied" : state === "failed" ? "Couldn't copy" : "Copy"}
        </Button>
    );
}

function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
    const info = error instanceof LlmRequestError ? error.info : null;
    return (
        <div role="alert" className="flex max-w-[52ch] flex-col items-start gap-3 font-human">
            <p className="text-[20px] leading-snug">{info?.title ?? "That didn't work."}</p>
            <p className="text-[15px] leading-relaxed text-muted-foreground">{info?.detail ?? (error instanceof Error ? error.message : String(error))}</p>
            {info && <p className="text-[15px] leading-relaxed">{info.action}</p>}
            <Button variant="outline" onClick={onRetry}>
                Try again
            </Button>
        </div>
    );
}

/** What each of them noticed. One line each, so it can be glanced at. */
export function TeamStrip({ voices, lines, clock, byHand, modelFailed, onKeep }: { voices: RoomVoice[]; lines: RoomLine[]; clock: ClockRead | null; byHand: boolean; modelFailed: boolean; onKeep?: (who: string, fact: string) => void }) {
    const { members, gut, memory, guidance, running } = useTeamStore();
    const [kept, setKept] = useState("");
    const unsure = lines.filter((l) => l.confidence === "unsure").length;
    const people = voices.length;
    const waiting = { waiting: "", working: "Thinking…", failed: "Didn't answer. The others carried on.", done: "" };

    const rows: Array<{ name: string; note: React.ReactNode }> = [
        {
            name: "Ears",
            note: people === 0 ? "Works out who said what" : `${people} ${people === 1 ? "voice" : "voices"}${unsure ? `, ${unsure} ${unsure === 1 ? "line" : "lines"} not sure` : ""}`,
        },
        { name: "Gut", note: gut && members.gut !== "working" ? gut.under || gut.need : waiting[members.gut] || "Reads what they meant" },
        {
            name: "Memory",
            note:
                memory && members.memory !== "working" ? (
                    <>
                        {memory.facts[0] ? memory.facts.slice(0, 2).map((f) => <span key={f.fact} className="block">{f.hidden ? "Something from your private notes" : `${f.who ? `${f.who}: ` : ""}${f.fact}`}</span>) : "Nothing worth bringing up"}
                        {memory.keep[0] && onKeep && kept !== memory.keep[0].fact && (
                            <button
                                type="button"
                                className="mt-1 block text-left text-foreground underline underline-offset-4"
                                onClick={() => {
                                    onKeep(memory.keep[0].who, memory.keep[0].fact);
                                    setKept(memory.keep[0].fact);
                                }}
                            >
                                Note about {memory.keep[0].who}: {memory.keep[0].fact}
                            </button>
                        )}
                    </>
                ) : (
                    waiting[members.memory] || "Holds on to what matters"
                ),
        },
        { name: "Clock", note: clock?.text ?? "Tells you when to speak" },
        {
            name: "Mouth",
            note: running && members.mouth === "working" ? "Writing…" : guidance?.split || (members.mouth === "done" ? "They agree." : waiting[members.mouth] || "Finds the words, in your voice"),
        },
    ];
    return (
        <section aria-label="The team" className="shrink-0 border-t border-border max-[979px]:hidden">
            {byHand && <Label className="block px-8 pt-3">Practice room. We wrote these notes by hand. {modelFailed ? "Your model didn't come through. Check it in Settings, or try another." : "No model has run."}</Label>}
            <div className="flex gap-x-6 px-8 py-3">
                {[rows.slice(0, 3), rows.slice(3)].map((side, i) => (
                    <dl key={i} className="min-w-0 flex-1">
                        {side.map((r) => (
                            <div key={r.name} className="grid grid-cols-[60px_1fr] gap-3 py-1 font-human text-[14px] leading-snug">
                                <dt className="font-medium text-foreground">{r.name}</dt>
                                <dd className="text-muted-foreground" data-member={r.name.toLowerCase()}>
                                    {r.note}
                                </dd>
                            </div>
                        ))}
                    </dl>
                ))}
            </div>
        </section>
    );
}
