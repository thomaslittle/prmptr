"use client";

import { useRef, useState } from "react";
import { FolderOpen, FileText, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { importBot, LEFT_OUT_COPY, TRAIT_COPY, type BotImport, type ImportedTrait, type TraitKind } from "@/lib/room/bot-import";
import { readBotFiles } from "@/lib/room/bot-files";
import { BOT_PERSONA_ID } from "@/lib/room/personas";
import { useRoomStore } from "@/lib/stores/room-store";
import { fieldClass, Label } from "./shared";

const ORDER: TraitKind[] = ["personality", "voice", "humor", "guidance", "boundaries", "relationships", "about-me"];

/** Bring your own bot: pick its files, see what was learned, fix or bin any of it. */
export function BotPanel() {
    const bot = useRoomStore((s) => s.bot);
    return bot ? <Learned bot={bot} /> : <Pick />;
}

function useImport() {
    const [problem, setProblem] = useState("");
    const take = (files: Array<{ name: string; text: string }>, note = "") => {
        if (files.length === 0) return setProblem(note);
        const bot = importBot(files);
        if (bot.traits.length === 0) {
            const why = bot.leftOut.length ? "It's all chores or things that should stay private." : "It might still be an empty template.";
            return setProblem(`Nothing in there says who your bot is. ${why}`);
        }
        setProblem(note);
        const s = useRoomStore.getState();
        const dials = { ...s.dials };
        delete dials[BOT_PERSONA_ID];
        s.set({ bot, dials, personaId: BOT_PERSONA_ID });
    };
    return { problem, take };
}

function Pick() {
    const { problem, take } = useImport();
    const files = useRef<HTMLInputElement>(null);
    const folder = useRef<HTMLInputElement>(null);
    const [over, setOver] = useState(false);
    const [pasted, setPasted] = useState("");
    const read = async (list: FileList | null, fromFolder: boolean) => {
        if (!list?.length) return;
        const r = await readBotFiles([...list], fromFolder);
        take(r.files, r.problem);
    };
    return (
        <div className="flex flex-col gap-4">
            <div
                onDragOver={(e) => {
                    e.preventDefault();
                    setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setOver(false);
                    void read(e.dataTransfer.files, false);
                }}
                className={cn("flex flex-col items-start gap-4 border border-dashed p-5 transition-colors", over ? "border-primary bg-primary/5" : "border-foreground/25")}
            >
                <p className="max-w-[46ch] font-human text-[15px] leading-relaxed text-foreground/85">
                    Drop its files here. SOUL.md, IDENTITY.md, USER.md, MEMORY.md, AGENTS.md, or whatever you wrote it in.
                </p>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => files.current?.click()}>
                        <FileText /> Choose files
                    </Button>
                    <Button variant="outline" onClick={() => folder.current?.click()}>
                        <FolderOpen /> Choose a folder
                    </Button>
                </div>
                <input ref={files} type="file" multiple accept=".md,.markdown,.txt" className="hidden" data-testid="bot-files" onChange={(e) => void read(e.target.files, false)} />
                <input ref={folder} type="file" multiple className="hidden" {...{ webkitdirectory: "" }} onChange={(e) => void read(e.target.files, true)} />
            </div>
            <details className="group">
                <summary className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">Or paste it</summary>
                <div className="mt-3 flex flex-col items-start gap-2">
                    <textarea aria-label="Paste your bot's markdown" rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} className={fieldClass} />
                    <Button variant="outline" disabled={!pasted.trim()} onClick={() => take([{ name: "Pasted", text: pasted }])}>
                        Read it
                    </Button>
                </div>
            </details>
            {problem && (
                <p role="alert" className="font-human text-[14px] text-destructive">
                    {problem}
                </p>
            )}
            <Label className="max-w-[60ch] leading-relaxed">
                Read on this computer. Nothing in the files is run. You&apos;ll see everything it picked up before any of it is used.
            </Label>
        </div>
    );
}

function Learned({ bot }: { bot: BotImport }) {
    const set = useRoomStore((s) => s.set);
    const personaId = useRoomStore((s) => s.personaId);
    const groups = ORDER.map((kind) => ({ kind, traits: bot.traits.filter((t) => t.kind === kind) })).filter((g) => g.traits.length);
    return (
        <div className="flex flex-col gap-6" data-testid="bot-learned">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <label className="flex flex-col gap-1">
                    <Label>Its name</Label>
                    <input
                        value={bot.name}
                        maxLength={40}
                        placeholder="Your bot"
                        onChange={(e) => set({ bot: { ...bot, name: e.target.value } })}
                        className="w-64 border-b border-input bg-transparent pb-1 font-human text-[24px] font-medium outline-none placeholder:text-muted-foreground/60 focus-visible:border-ring"
                    />
                </label>
                <Button
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={() => set({ bot: null, personaId: personaId === BOT_PERSONA_ID ? "counselor" : personaId })}
                >
                    Delete everything it read
                </Button>
            </div>
            <Label className="max-w-[62ch] leading-relaxed">
                From {bot.files.join(", ")}. Untick what you don&apos;t want, click a line to change it. What&apos;s ticked goes to the model you picked. The rest stays here.
            </Label>
            {groups.map(({ kind, traits }) => (
                <section key={kind} aria-label={TRAIT_COPY[kind]}>
                    <h3 className="font-human text-[16px] font-medium">{TRAIT_COPY[kind]}</h3>
                    {traits[0].private && (
                        <Label className="mt-1 block max-w-[62ch] leading-relaxed">
                            Off until you say so. If you turn one on, the team uses it to judge the moment. Lines are checked so names and details from here don&apos;t slip into what
                            you&apos;re told to say, but someone reading your screen could still work things out.
                        </Label>
                    )}
                    <ul className="mt-2">
                        {traits.map((t) => (
                            <Trait key={t.id} trait={t} />
                        ))}
                    </ul>
                </section>
            ))}
            {bot.leftOut.length > 0 && (
                <details>
                    <summary className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">
                        Left out {bot.leftOut.length} {bot.leftOut.length === 1 ? "line" : "lines"}
                    </summary>
                    <ul className="mt-2 flex flex-col gap-2">
                        {bot.leftOut.slice(0, 60).map((l, i) => (
                            <li key={i} className="font-human text-[13px] leading-snug text-muted-foreground">
                                <span className="text-foreground/70">{l.text}</span>
                                <span className="block text-[12px]">
                                    {LEFT_OUT_COPY[l.reason]}. {l.file}
                                </span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}

function Trait({ trait }: { trait: ImportedTrait }) {
    const { editTrait, removeTrait } = useRoomStore();
    return (
        <li className="group flex items-start gap-3 border-t border-border/70 py-2">
            <input
                type="checkbox"
                checked={trait.on}
                onChange={(e) => editTrait(trait.id, { on: e.target.checked })}
                aria-label={`Use: ${trait.text.slice(0, 80)}`}
                className="mt-1.5 accent-primary"
            />
            <textarea
                value={trait.text}
                rows={1}
                maxLength={400}
                aria-label="Edit this"
                onChange={(e) => editTrait(trait.id, { text: e.target.value })}
                className={cn(
                    "field-sizing-content min-w-0 flex-1 resize-none bg-transparent font-human text-[15px] leading-relaxed outline-none focus-visible:bg-foreground/5",
                    !trait.on && "text-muted-foreground"
                )}
            />
            <button type="button" onClick={() => removeTrait(trait.id)} aria-label={`Remove: ${trait.text.slice(0, 80)}`} className="mt-1 p-1 text-muted-foreground hover:text-foreground">
                <X className="size-3" />
            </button>
        </li>
    );
}
