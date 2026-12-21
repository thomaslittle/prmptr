"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useSpeakerAliasStore } from "@/lib/stores/speaker-alias-store";
import { useVoicesStore } from "@/lib/stores/voices-store";
import type { RoomVoice } from "@/lib/room/types";
import { fieldClass, Label } from "./shared";

const RELATIONS = ["partner", "brother", "sister", "mum", "dad", "friend", "boss", "client", "date"];
const NEEDED_SECS = 6;

/** Who this voice is. Opens from the name at the top of a lane. */
export function PersonCard({ voice, onDone }: { voice: RoomVoice; onDone: () => void }) {
    const { describe, remember } = useVoicesStore();
    const setAlias = useSpeakerAliasStore((s) => s.setAlias);
    const [name, setName] = useState(voice.named && !voice.isMe ? voice.label : (voice.source?.name ?? ""));
    const [relation, setRelation] = useState(voice.relation);
    const [notes, setNotes] = useState(voice.notes);
    const [agreed, setAgreed] = useState(false);
    const [error, setError] = useState("");
    const source = voice.source;
    const saved = !!source?.personId;

    const save = async (isMe: boolean, keepVoice: boolean) => {
        setError("");
        try {
            if (!source) setAlias(voice.id, name);
            else {
                await describe(source.id, { name: name.trim(), relation: relation.trim(), notes: notes.trim(), isMe });
                if (keepVoice) await remember(source.id, true);
            }
            onDone();
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    return (
        <form
            className="flex flex-col gap-4 p-5"
            onSubmit={(e) => {
                e.preventDefault();
                void save(voice.isMe, agreed && !saved);
            }}
        >
            <label className="flex flex-col gap-1.5">
                <Label>Who is this?</Label>
                <input
                    autoFocus
                    value={name}
                    maxLength={60}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Their name"
                    className={fieldClass}
                />
            </label>
            {source && (
                <>
                    <label className="flex flex-col gap-1.5">
                        <Label>Who are they to you?</Label>
                        <input
                            value={relation}
                            maxLength={60}
                            list="prmptr-relations"
                            onChange={(e) => setRelation(e.target.value)}
                            placeholder="brother, client, ex"
                            className={fieldClass}
                        />
                        <datalist id="prmptr-relations">
                            {RELATIONS.map((r) => (
                                <option key={r} value={r} />
                            ))}
                        </datalist>
                    </label>
                    <label className="flex flex-col gap-1.5">
                        <Label>Anything the team should know?</Label>
                        <textarea
                            value={notes}
                            rows={2}
                            maxLength={600}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Hates being interrupted. Just lost their job."
                            className={fieldClass}
                        />
                        <Label className="leading-relaxed">Goes to the model you picked, along with the conversation.</Label>
                    </label>
                    <div className="border-t border-border pt-4">
                        {saved ? (
                            <Label className="leading-relaxed">
                                prmptr knows this voice from now on. You can delete it in Settings, under People.
                            </Label>
                        ) : (
                            <label className="flex cursor-pointer items-start gap-2.5">
                                <input
                                    type="checkbox"
                                    checked={agreed}
                                    disabled={!source.canRemember && source.speechSecs < NEEDED_SECS}
                                    onChange={(e) => setAgreed(e.target.checked)}
                                    className="mt-0.5 accent-primary"
                                />
                                <span className="font-human text-[13px] leading-snug text-foreground/80">
                                    {source.speechSecs < NEEDED_SECS
                                        ? `Needs about ${Math.ceil(NEEDED_SECS - source.speechSecs)} more seconds of them talking before it can remember the voice.`
                                        : "I asked, and they're fine with prmptr knowing their voice next time. It stays on this computer."}
                                </span>
                            </label>
                        )}
                    </div>
                </>
            )}
            {error && (
                <p role="alert" className="font-human text-[13px] text-destructive">
                    {error}
                </p>
            )}
            <div className="flex items-center gap-2">
                <Button type="submit" disabled={!name.trim() && !voice.isMe}>
                    Save
                </Button>
                {source && !voice.isMe && (
                    <Button type="button" variant="ghost" onClick={() => void save(true, false)}>
                        That&apos;s me
                    </Button>
                )}
            </div>
        </form>
    );
}
