"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { forgetPeople, listPeople } from "@/lib/tauri";
import { useRoomStore } from "@/lib/stores/room-store";
import { Choice, Label } from "./shared";

/** Saved voices, and the way to delete them. */
export function PeopleSettings() {
    const queryClient = useQueryClient();
    const people = useQuery({ queryKey: ["people"], queryFn: listPeople, staleTime: 0 }).data ?? [];
    const { micIsMe, set } = useRoomStore();
    const [asking, setAsking] = useState(false);
    const [error, setError] = useState("");
    const forget = async (id: string | null) => {
        try {
            queryClient.setQueryData(["people"], await forgetPeople(id));
            setAsking(false);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };
    return (
        <div className="flex max-w-[720px] flex-col gap-8">
            <div className="flex flex-col gap-2">
                <span className="font-human text-[15px]">Your microphone hears</span>
                <Choice
                    label="Your microphone hears"
                    className="max-w-[420px]"
                    value={micIsMe ? "me" : "room"}
                    options={[
                        { value: "me", label: "Just me" },
                        { value: "room", label: "The whole room" },
                    ]}
                    onChange={(v) => set({ micIsMe: v === "me" })}
                />
                <Label>Applies the next time you press Start.</Label>
            </div>
            <div>
                <h3 className="font-human text-[17px] font-medium">Voices prmptr knows</h3>
                <Label className="mt-1 block max-w-[62ch] leading-relaxed">
                    A voiceprint is a list of numbers that describes how someone sounds. These are kept in one file on this computer. It isn&apos;t encrypted, so anyone who can open your
                    files could copy it.
                </Label>
                {people.length === 0 ? (
                    <p className="mt-5 font-human text-[15px] text-muted-foreground">Nobody. Voices are only saved when someone says yes and you tick the box on their card.</p>
                ) : (
                    <ul className="mt-4 border-b border-border">
                        {people.map((p) => (
                            <li key={p.id} className="flex items-center justify-between gap-4 border-t border-border py-3">
                                <span className="font-human text-[16px]">
                                    {p.name}
                                    <span className="ml-2 text-[13px] text-muted-foreground">
                                        {[p.isMe ? "you" : p.relation, `said yes ${new Date(p.agreedAt).toLocaleDateString()}`, !p.usable && "needs saving again"].filter(Boolean).join(", ")}
                                    </span>
                                </span>
                                <Button variant="ghost" aria-label={`Delete ${p.name}'s voice`} onClick={() => void forget(p.id)}>
                                    Delete
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
                {people.length > 1 &&
                    (asking ? (
                        <div className="mt-4 flex items-center gap-2">
                            <Button variant="destructive" onClick={() => void forget(null)}>
                                Yes, delete all {people.length}
                            </Button>
                            <Button variant="ghost" onClick={() => setAsking(false)}>
                                Keep them
                            </Button>
                        </div>
                    ) : (
                        <Button variant="ghost" className="mt-4" onClick={() => setAsking(true)}>
                            Delete everyone
                        </Button>
                    ))}
                {error && (
                    <p role="alert" className="mt-3 font-human text-[14px] text-destructive">
                        {error}
                    </p>
                )}
            </div>
        </div>
    );
}
