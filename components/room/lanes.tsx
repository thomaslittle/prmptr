"use client";

import { useEffect, useRef, useState } from "react";
import { Check, PencilSimple } from "@phosphor-icons/react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useVoicesStore } from "@/lib/stores/voices-store";
import { ME, type GutNotes, type RoomLine, type RoomVoice } from "@/lib/room/types";
import { PersonCard } from "./person-card";
import { Label, voiceStyle } from "./shared";

/**
 * Everyone in the room, one column each, time running down. A line only goes
 * in someone's column when prmptr will put its name to it; guesses are dashed
 * and nobody's lines run the full width.
 */
export function Lanes({ lines, voices, gut }: { lines: RoomLine[]; voices: RoomVoice[]; gut: GutNotes | null }) {
    const scroller = useRef<HTMLDivElement>(null);
    const pinned = useRef(true);
    const columns = Math.max(voices.length, 1);
    const last = lines.at(-1)?.id;

    useEffect(() => {
        const el = scroller.current;
        if (el && pinned.current) el.scrollTop = el.scrollHeight;
    }, [last, voices.length]);

    const grid = { gridTemplateColumns: `repeat(${columns}, minmax(190px, 1fr))` };
    return (
        <div
            ref={scroller}
            onScroll={(e) => {
                const el = e.currentTarget;
                pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
            className="relative min-h-0 flex-1 overflow-auto"
            aria-label="Conversation"
            role="region"
            tabIndex={0}
        >
            <div className="sticky top-0 z-10 grid min-w-fit border-b border-border bg-background" style={grid}>
                {voices.map((v) => (
                    <LaneHead key={v.id} voice={v} read={gut?.people.find((p) => sameName(p.who, v.label)) ?? null} you={v.isMe ? gut?.you : ""} />
                ))}
            </div>
            <ol className="grid min-w-fit pb-10 pt-3" style={grid} aria-live="polite" aria-relevant="additions">
                {lines.map((line, i) => (
                    <Line key={line.id} row={i + 1} line={line} voices={voices} age={lines.length - 1 - i} follows={lines[i - 1]?.voiceId === line.voiceId} />
                ))}
            </ol>
        </div>
    );
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function LaneHead({ voice, read, you }: { voice: RoomVoice; read: GutNotes["people"][number] | null; you?: string }) {
    const [open, setOpen] = useState(false);
    const answer = useVoicesStore((s) => s.answer);
    const suggested = voice.source?.suggested;
    const editable = !!voice.source || voice.nameOnly;
    const name = (
        <span className="font-human text-[17px] font-medium text-(--voice)">{voice.label}</span>
    );
    return (
        <div className="flex min-h-24 flex-col gap-1 border-border px-5 py-4 not-first:border-l" style={voiceStyle(voice.id)}>
            <div className="flex items-baseline gap-2">
                {editable ? (
                    <Popover open={open} onOpenChange={setOpen}>
                        <PopoverTrigger
                            aria-label={voice.named ? `Edit ${voice.label}` : `Who is ${voice.label}?`}
                            className="group flex items-baseline gap-1.5 outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        >
                            {name}
                            <PencilSimple className="size-3 self-center text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100" />
                        </PopoverTrigger>
                        <PopoverContent align="start" sideOffset={8} className="w-80">
                            <PersonCard voice={voice} onDone={() => setOpen(false)} />
                        </PopoverContent>
                    </Popover>
                ) : (
                    name
                )}
                {voice.relation && voice.relation.toLowerCase() !== voice.label.toLowerCase() && <Label>{voice.relation}</Label>}
            </div>
            {suggested ? (
                <p className="font-human text-[13px] text-foreground/80">
                    Sounds like {suggested.name}. Is it?{" "}
                    <button type="button" className="text-foreground underline underline-offset-4" onClick={() => void answer(voice.id, suggested.personId, true)}>
                        Yes
                    </button>{" "}
                    <button type="button" className="ml-2 text-muted-foreground underline underline-offset-4" onClick={() => void answer(voice.id, suggested.personId, false)}>
                        No
                    </button>
                </p>
            ) : read || you ? (
                <p className="font-human text-[14px] leading-snug text-foreground/85">
                    {you || read?.feels}
                    {(you || !read?.sure) && <span className="text-muted-foreground"> (a guess)</span>}
                </p>
            ) : (
                !voice.named && editable && <Label>Tap the name to say who this is</Label>
            )}
        </div>
    );
}

function Line({ row, line, voices, age, follows }: { row: number; line: RoomLine; voices: RoomVoice[]; age: number; follows: boolean }) {
    const [open, setOpen] = useState(false);
    const guess = line.voiceId == null ? line.maybeVoiceId : null;
    const at = voices.findIndex((v) => v.id === (line.voiceId ?? guess));
    const shaky = line.confidence !== "sure";
    const maybe = guess != null ? voices[at]?.label : null;
    const column = at < 0 ? "1 / -1" : `${at + 1}`;

    const body = (
        <>
            <span className="font-human text-[16px] leading-[1.45]">{line.text}</span>
            {(shaky || line.corrected) && (
                <span className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                    {line.corrected ? (
                        <>
                            <Check className="size-3" /> You fixed this
                        </>
                    ) : line.voiceId != null ? (
                        `Probably ${voices[at]?.label ?? "them"}`
                    ) : maybe ? (
                        `Not sure who. ${maybe}?`
                    ) : (
                        "Not sure who said this"
                    )}
                </span>
            )}
        </>
    );
    const box = cn(
        "block w-full px-3 py-1.5 text-left",
        shaky && "border border-dashed border-(--voice)/45",
        at < 0 && "text-center"
    );
    return (
        <li
            data-line={line.id}
            data-confidence={line.confidence}
            style={{ gridColumn: column, gridRow: row, ...voiceStyle(line.voiceId ?? guess) }}
            className={cn(
                "room-line px-2 transition-colors duration-700",
                follows ? "mt-0.5" : "mt-3",
                age > 5 ? "text-foreground/60" : "text-foreground"
            )}
        >
            {line.fixable ? (
                <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger
                        aria-label={`Who said "${line.text.slice(0, 60)}"?`}
                        className={cn(box, "cursor-pointer outline-none hover:bg-foreground/5 focus-visible:ring-1 focus-visible:ring-ring")}
                    >
                        {body}
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-64">
                        <WhoSaidIt line={line} voices={voices} onDone={() => setOpen(false)} />
                    </PopoverContent>
                </Popover>
            ) : (
                <div className={box}>{body}</div>
            )}
        </li>
    );
}

function WhoSaidIt({ line, voices, onDone }: { line: RoomLine; voices: RoomVoice[]; onDone: () => void }) {
    const correct = useVoicesStore((s) => s.correct);
    const known = useVoicesStore((s) => s.voices);
    const [error, setError] = useState("");
    const pick = async (id: number | null) => {
        try {
            await correct(line.id, id);
            onDone();
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };
    const laneFor = (id: number, isMe: boolean) => (isMe ? ME : id);
    return (
        <div className="flex flex-col py-2">
            <Label className="px-4 py-2">Who said it?</Label>
            {known.map((v) => {
                const lane = laneFor(v.id, v.isMe);
                const here = line.voiceId === lane;
                return (
                    <button
                        key={v.id}
                        type="button"
                        style={voiceStyle(lane)}
                        onClick={() => void pick(v.id)}
                        className="flex items-center justify-between px-4 py-2 text-left font-human text-[15px] text-(--voice) outline-none hover:bg-foreground/5 focus-visible:bg-foreground/5"
                    >
                        {v.isMe ? "Me" : (v.name ?? voices.find((x) => x.id === lane)?.label ?? `Speaker ${v.id}`)}
                        {here && <Check className="size-3.5" aria-label="Current" />}
                    </button>
                );
            })}
            <button
                type="button"
                onClick={() => void pick(null)}
                className="px-4 py-2 text-left font-human text-[15px] text-foreground/80 outline-none hover:bg-foreground/5 focus-visible:bg-foreground/5"
            >
                Somebody else
            </button>
            {error && (
                <p role="alert" className="px-4 py-2 font-human text-[13px] text-destructive">
                    {error}
                </p>
            )}
        </div>
    );
}
