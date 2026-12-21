"use client";

import { type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { ME } from "@/lib/room/types";

/** One muted hue per voice. The user is always the app's amber. */
const HUES = [195, 150, 25, 235, 110, 215];

export function voiceStyle(id: number | null): CSSProperties {
    const color = id === ME ? "var(--primary)" : id == null ? "var(--muted-foreground)" : `oklch(0.8 0.085 ${HUES[(id - 1) % HUES.length]})`;
    return { "--voice": color } as CSSProperties;
}

/** Small print. */
export function Label({ className, ...props }: React.ComponentProps<"span">) {
    return <span className={cn("font-human text-[13px] text-muted-foreground", className)} {...props} />;
}

/** A row of mutually exclusive words. */
export function Choice<T extends string | number>({
    label,
    value,
    options,
    onChange,
    className,
}: {
    label: string;
    value: T;
    options: ReadonlyArray<{ value: T; label: string; title?: string }>;
    onChange: (value: T) => void;
    className?: string;
}) {
    return (
        <div role="radiogroup" aria-label={label} className={cn("flex border border-border", className)}>
            {options.map((o) => (
                <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={value === o.value}
                    title={o.title}
                    onClick={() => onChange(o.value)}
                    className={cn(
                        "h-7 flex-1 whitespace-nowrap px-3 text-[11px] transition-colors not-first:border-l not-first:border-border focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-ring",
                        value === o.value ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

export const fieldClass =
    "w-full border border-input bg-transparent px-3 py-2 font-human text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus-visible:border-ring focus-visible:outline-none";
