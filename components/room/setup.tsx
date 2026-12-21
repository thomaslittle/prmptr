"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ModelPicker } from "@/components/model-picker";
import { SpeechModelSettings } from "@/components/speech-model-settings";
import { useModelChoices } from "@/hooks/use-model-choices";
import { cn } from "@/lib/utils";
import { useTeamModels } from "@/hooks/use-team-models";
import { SCENES } from "@/lib/room/practice";
import { ME } from "@/lib/room/types";
import { personaBrief, useRoomStore } from "@/lib/stores/room-store";
import { useSettingsStore } from "@/lib/stores/settings-store";
import { isTauri, listSystemAudioDevices } from "@/lib/tauri";
import type { LLMProvider, SessionConfig } from "@/lib/types";
import { PersonaSample, PersonaStudio } from "./persona-studio";
import { Choice, fieldClass, Label, voiceStyle } from "./shared";

const PARTS = [
    { id: "ear", name: "Who's in your ear" },
    { id: "you", name: "How you talk" },
    { id: "room", name: "The room" },
    { id: "deal", name: "The deal" },
    { id: "go", name: "Try it" },
] as const;
type Part = (typeof PARTS)[number]["id"];

interface SetupProps {
    session: SessionConfig;
    onSession: (config: SessionConfig) => void;
    providers: LLMProvider[];
    onSettings: () => void;
    /** Finished. With a scene, go straight into practice. */
    onDone: (scene: string | null) => void;
}

/**
 * First run. One page, top to bottom, with the thing you're setting up shown
 * working on the right. Nothing is required except the bit about telling
 * people, and that's only asked for before the microphone goes on.
 */
export function Setup({ session, onSession, providers, onSettings, onDone }: SetupProps) {
    const [part, setPart] = useState<Part>("ear");
    const scroller = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const root = scroller.current;
        if (!root) return;
        const seen = new IntersectionObserver(
            (entries) => {
                for (const e of entries) if (e.isIntersecting) setPart(e.target.id.replace("setup-", "") as Part);
            },
            { root, rootMargin: "-35% 0px -60% 0px" }
        );
        root.querySelectorAll("section[id^=setup-]").forEach((s) => seen.observe(s));
        return () => seen.disconnect();
    }, []);

    const jump = (id: Part) => document.getElementById(`setup-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

    return (
        <div className="flex h-full min-h-0 flex-col" data-testid="setup">
            <div className="grid min-h-0 flex-1 grid-cols-1 min-[980px]:grid-cols-[1.12fr_1fr]">
                <div ref={scroller} className="min-h-0 overflow-y-auto scroll-smooth">
                    <div className="mx-auto max-w-[780px] px-10 pb-24">
                        <header className="pb-14 pt-[9vh]">
                            <h1 className="max-w-[17ch] font-human text-[clamp(38px,3.5vw,66px)] font-medium leading-[1.03] tracking-[-0.028em] text-balance">
                                Somebody on your side, in your ear.
                            </h1>
                            <p className="mt-5 max-w-[50ch] font-human text-[18px] leading-relaxed text-muted-foreground">
                                prmptr hears everyone in the room, keeps track of who said what, and helps you feel it, then say it right. In your words, swearing and all.
                            </p>
                            <button
                                type="button"
                                onClick={() => jump("go")}
                                className="mt-6 font-human text-[17px] text-primary underline underline-offset-[6px] outline-none hover:text-foreground focus-visible:text-foreground"
                            >
                                See it work first
                            </button>
                        </header>
                        <Section id="ear" title="Who do you want in your ear?" note="Already have a bot you like? Bring its files and it'll talk like itself here too.">
                            <PersonaStudio />
                        </Section>
                        <Section id="you" title="How do you actually talk?" note="The advice is in their voice. The words are in yours. Paste a few messages you've really sent and it'll sound like you sooner.">
                            <Samples />
                        </Section>
                        <Section id="room" title="What will it be listening to?">
                            <RoomSetup session={session} onSession={onSession} providers={providers} onSettings={onSettings} />
                        </Section>
                        <Section id="deal" title="The deal">
                            <Deal />
                        </Section>
                        <Section id="go" title="Now see it work" note="Three practice rooms. The people in them don't exist and nothing is listening, so you can try these before anything else.">
                            <Go onDone={onDone} />
                        </Section>
                    </div>
                </div>
                <aside className="hidden min-h-0 items-center overflow-y-auto border-l border-border bg-card px-14 py-10 min-[980px]:flex" aria-live="off">
                    <Stage part={part} session={session} />
                </aside>
            </div>
            <nav aria-label="Setup" className="flex h-12 shrink-0 items-center justify-between gap-4 border-t border-border px-10">
                <ol className="flex gap-6 max-[819px]:gap-4">
                    {PARTS.map((p) => (
                        <li key={p.id}>
                            <button
                                type="button"
                                aria-current={part === p.id ? "step" : undefined}
                                onClick={() => jump(p.id)}
                                className={cn("whitespace-nowrap font-human text-[14px] outline-none transition-colors focus-visible:underline", part === p.id ? "text-foreground" : "text-foreground/60 hover:text-foreground")}
                            >
                                {p.name}
                            </button>
                        </li>
                    ))}
                </ol>
                <Button variant="ghost" className="text-muted-foreground" onClick={() => onDone(null)}>
                    Skip setup
                </Button>
            </nav>
        </div>
    );
}

function Section({ id, title, note, children }: { id: Part; title: string; note?: string; children: React.ReactNode }) {
    return (
        <section id={`setup-${id}`} aria-labelledby={`setup-${id}-title`} className="scroll-mt-8 border-t border-border py-14 last:min-h-[78vh]">
            <h2 id={`setup-${id}-title`} className="font-human text-[30px] font-medium leading-tight tracking-[-0.015em]">
                {title}
            </h2>
            {note && <p className="mt-2 max-w-[54ch] font-human text-[16px] leading-relaxed text-muted-foreground">{note}</p>}
            <div className="mt-8">{children}</div>
        </section>
    );
}

function Samples() {
    const { samples, set } = useRoomStore();
    return (
        <div className="flex flex-col gap-2">
            <textarea
                aria-label="Messages you've really sent"
                rows={6}
                value={samples}
                maxLength={4000}
                onChange={(e) => set({ samples: e.target.value })}
                placeholder={"nah fuck that, i'm not driving to leeds for a sandwich\nok ok you were right. don't get used to it\ncan we do thursday instead? i'm knackered"}
                className={fieldClass}
            />
            <Label className="leading-relaxed">Sent to your model with each read so it can match you. Leave it empty and it learns from what you say in the room.</Label>
        </div>
    );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="grid grid-cols-1 gap-2 border-t border-border py-5 first:border-t-0 first:pt-0 min-[700px]:grid-cols-[170px_1fr] min-[700px]:gap-6">
            <span className="pt-1 font-human text-[16px] text-foreground/80">{label}</span>
            <div className="min-w-0">{children}</div>
        </div>
    );
}

function RoomSetup({ session, onSession, providers, onSettings }: Omit<SetupProps, "onDone">) {
    const { micIsMe, set } = useRoomStore();
    const { settings } = useSettingsStore();
    const patch = useSettingsStore((s) => s.patchSettings);
    const devices = useQuery({ queryKey: ["audio-devices"], queryFn: listSystemAudioDevices, enabled: isTauri() }).data ?? [];
    const choices = useModelChoices(providers, session.provider);
    const models = useTeamModels();
    const pick = (suffix: string, value: string | undefined, onPick: (v: string | undefined) => void, none: string, label: string) => (
        <select aria-label={label} value={value ?? ""} onChange={(e) => onPick(e.target.value || undefined)} className={cn(fieldClass, "bg-background")}>
            <option value="">{none}</option>
            {devices
                .filter((d) => d.name.endsWith(suffix))
                .map((d) => (
                    <option key={d.name} value={d.name}>
                        {d.name.replace(suffix, "")}
                    </option>
                ))}
        </select>
    );
    return (
        <div>
            <Row label="Your microphone hears">
                <Choice
                    label="Your microphone hears"
                    value={micIsMe ? "me" : "room"}
                    options={[
                        { value: "me", label: "Just me, I'm on a headset" },
                        { value: "room", label: "The whole room" },
                    ]}
                    onChange={(v) => set({ micIsMe: v === "me" })}
                />
                <Label className="mt-2 block leading-relaxed">
                    {micIsMe
                        ? "Everything on the mic is you. Everybody else comes from the call or stream."
                        : "It'll sort everyone by voice, you included. Once you've spoken, tap your column and choose \"That's me\"."}
                </Label>
            </Row>
            <Row label="Microphone">{pick(" (input)", settings.audioDevice, (v) => patch({ audioDevice: v }), "No microphone", "Microphone")}</Row>
            <Row label="Calls and streams">
                {pick(" (output)", settings.outputDevice, (v) => patch({ outputDevice: v }), "Don't listen to this computer's sound", "Calls and streams")}
                <Label className="mt-2 block leading-relaxed">{settings.outputDevice ? "Whatever plays through there, it hears." : micIsMe ? "Without this it only hears you. Pick the speakers or headphones the call plays through." : "Only needed for calls and videos."}</Label>
            </Row>
            <Row label="Turning speech into words">
                <SpeechModelSettings
                    modelsOnly
                    preferGpu={!!settings.localPreferGpu}
                    onPreferGpuChange={(v) => patch({ localPreferGpu: v })}
                    glossary={settings.glossary ?? ""}
                    onGlossaryChange={(v) => patch({ glossary: v })}
                />
            </Row>
            <Row label="Doing the thinking">
                <ModelPicker
                    models={choices.models}
                    value={session.model}
                    providerValue={session.provider}
                    routeValue={session.localAi?.routeId}
                    onOpen={choices.onOpen}
                    localAiScanning={choices.localAiScanning}
                    onSelect={(m) => {
                        const next: SessionConfig = { ...session, model: m.id, provider: m.provider };
                        if (m.provider === "local-ai" && m.localAi) next.localAi = m.localAi;
                        else delete next.localAi;
                        onSession(next);
                    }}
                />
                <Label className="mt-2 block leading-relaxed">
                    {"missing" in models ? `${models.missing} ` : ""}
                    Use an API key, an AI app you&apos;re already signed in to, or a model on this computer through LM Studio.{" "}
                    <button type="button" className="text-foreground underline underline-offset-4" onClick={onSettings}>
                        Add a key
                    </button>
                </Label>
            </Row>
        </div>
    );
}

/** Asked once, before the microphone can go on. */
export function Deal() {
    const { agreedAt, set } = useRoomStore();
    return (
        <div className="flex flex-col gap-7 font-human text-[17px] leading-relaxed">
            <p className="max-w-[56ch]">
                <strong className="font-medium">Tell people it&apos;s listening.</strong>{" "}
                <span className="text-muted-foreground">
                    It&apos;s decent, and in plenty of places it&apos;s the law that everyone agrees first. prmptr can&apos;t check that for you.
                </span>
            </p>
            <p className="max-w-[56ch]">
                <strong className="font-medium">Nobody&apos;s voice is saved unless you ask them.</strong>{" "}
                <span className="text-muted-foreground">
                    It tells voices apart while it runs, then forgets. If someone says yes, you can save theirs so it knows them next time, and delete it whenever you like.
                </span>
            </p>
            <p className="max-w-[56ch]">
                <strong className="font-medium">It will get things wrong.</strong>{" "}
                <span className="text-muted-foreground">
                    Short words, crosstalk and bad phone lines fool it. It says when it isn&apos;t sure, and it reads feeling from words alone. It isn&apos;t a therapist and it can&apos;t see their face.
                </span>
            </p>
            <label className="flex cursor-pointer items-start gap-3 border border-border p-4">
                <input
                    type="checkbox"
                    checked={!!agreedAt}
                    onChange={(e) => set({ agreedAt: e.target.checked ? new Date().toISOString() : null })}
                    className="mt-1.5 accent-primary"
                />
                <span>I&apos;ll tell people when prmptr is listening, and I&apos;ll check the rules where I am.</span>
            </label>
        </div>
    );
}

function Go({ onDone }: { onDone: (scene: string | null) => void }) {
    const personaId = useRoomStore((s) => s.personaId);
    const scenes = personaId === "wingman" ? [SCENES[2], SCENES[0], SCENES[1]] : SCENES;
    return (
        <ul className="border-b border-border font-human">
            {scenes.map((s) => (
                <li key={s.id}>
                    <button
                        type="button"
                        onClick={() => onDone(s.id)}
                        className="flex w-full items-baseline justify-between gap-4 border-t border-border py-4 text-left outline-none transition-colors hover:text-primary focus-visible:bg-foreground/5"
                    >
                        <span className="text-[22px]">{s.title}</span>
                        <span className="text-[15px] text-muted-foreground">{s.place}</span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

// ─── The right-hand side ───

function Stage({ part, session }: { part: Part; session: SessionConfig }) {
    if (part === "room") return <StageLanes />;
    if (part === "deal") return <StageTrail session={session} />;
    if (part === "go") return <StageReady />;
    return <PersonaSample />;
}

function StageLanes() {
    const micIsMe = useRoomStore((s) => s.micIsMe);
    const people = micIsMe
        ? [
              { id: 1, name: "Priya", line: "Could you do something on price?" },
              { id: 2, name: "Marcus", line: "About forty percent." },
              { id: ME, name: "You", line: "How much lower are we talking?" },
          ]
        : [
              { id: 1, name: "Danny", line: "Somebody has to." },
              { id: 2, name: "Mum", line: "There's more potatoes." },
              { id: ME, name: "You", line: "Sorry I'm late." },
          ];
    return (
        <div className="w-full max-w-[620px] font-human">
            <div className="grid grid-cols-3 border-b border-border pb-3">
                {people.map((p) => (
                    <span key={p.name} style={voiceStyle(p.id)} className="px-3 text-[18px] font-medium text-(--voice)">
                        {p.name}
                    </span>
                ))}
            </div>
            <div className="grid grid-cols-3 gap-y-4 pt-5 text-[16px] leading-snug">
                {people.map((p, i) => (
                    <p key={p.name + p.line} className="room-line px-3" style={{ gridColumn: i + 1, gridRow: i + 1 }}>
                        {p.line}
                    </p>
                ))}
                <p className="mx-3 border border-dashed border-muted-foreground/50 px-3 py-2 text-muted-foreground" style={{ gridColumn: 2, gridRow: 4 }}>
                    Yeah.
                    <span className="mt-1 block font-sans text-[11px]">Not sure who</span>
                </p>
            </div>
            <p className="mt-10 max-w-[44ch] text-[16px] leading-relaxed text-muted-foreground">
                Everyone gets a column. When it can&apos;t tell who spoke it says so, and you can put it right with a tap.
            </p>
        </div>
    );
}

function StageTrail({ session }: { session: SessionConfig }) {
    const deepgram = useSettingsStore((s) => s.settings.transcriptionMode === "direct-deepgram");
    const persona = personaBrief(useRoomStore());
    const local = session.provider === "lmstudio";
    const rows = [
        { what: "The sound", where: deepgram ? "Streamed to Deepgram, because you chose that in Settings." : "Stays on this computer. Turned into words, then dropped. Never written to a file." },
        { what: "Voiceprints", where: "Stay on this computer. Gone when you start a new session, unless you saved one with their yes." },
        { what: "The words", where: local ? "Go to LM Studio on this computer." : "Go to the AI model you picked, along with names and notes you've typed. Kept in your session history here." },
        { what: persona.name, where: "Their settings, and anything imported and ticked, go to that model too. Unticked lines never leave." },
    ];
    return (
        <dl className="w-full max-w-[600px] border-b border-border font-human">
            {rows.map((r) => (
                <div key={r.what} className="grid grid-cols-[150px_1fr] gap-5 border-t border-border py-5">
                    <dt className="text-[17px] font-medium">{r.what}</dt>
                    <dd className="text-[16px] leading-relaxed text-muted-foreground">{r.where}</dd>
                </div>
            ))}
        </dl>
    );
}

function StageReady() {
    const team = [
        ["Ears", "works out who said what"],
        ["Gut", "reads what they meant"],
        ["Memory", "holds on to what matters"],
        ["Clock", "tells you when to speak"],
        ["Mouth", "finds the words, in your voice"],
    ];
    return (
        <div className="font-human">
            <p className="text-[17px] text-muted-foreground">The team</p>
            <dl className="mt-4">
                {team.map(([name, job]) => (
                    <div key={name} className="flex items-baseline gap-5 py-1.5">
                        <dt className="w-[180px] text-[clamp(30px,2.6vw,46px)] font-medium leading-tight tracking-[-0.02em]">{name}</dt>
                        <dd className="text-[17px] text-muted-foreground">{job}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}
