import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { importBot } from "../bot-import";
import { personaById } from "../personas";
import { botism, leakedPrivate, runTeam, type Complete } from "../team";
import { LIVE_SCENES, liveRoom } from "./live-scenes";

/**
 * Real models on invented rooms. Costs money, so it only runs when asked:
 * PRMPTR_LIVE=out.json npx vitest run live
 * Needs the `claude` CLI signed in. Read the words yourself; the checks here
 * only catch what a script can catch.
 */
const OUT = process.env.PRMPTR_LIVE;
const LISTENER = process.env.PRMPTR_LISTENER ?? "claude-haiku-5-5";
const MOUTH = process.env.PRMPTR_MOUTH ?? "claude-opus-5-5";

const viaCli: Complete = (call) =>
    new Promise((resolve, reject) => {
        const child = spawn(
            "claude",
            ["-p", "--model", call.model, "--effort", "low", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence"],
            { cwd: tmpdir(), windowsHide: true }
        );
        let out = "";
        let err = "";
        child.stdout.on("data", (d) => (out += d));
        child.stderr.on("data", (d) => (err += d));
        child.on("error", reject);
        child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(err || out))));
        child.stdin.end(`${call.systemPrompt}\n\n=====\n\n${call.userMessage}`);
    });

describe.skipIf(!OUT)("real models, invented rooms", () => {
    it("keeps the voice and lands the line", { timeout: 170_000 }, async () => {
        const results = await Promise.all(
            LIVE_SCENES.map(async (s) => {
                const { lines, voices } = liveRoom(s);
                const p = personaById(s.persona)!;
                const notes = s.privateNotes ? importBot([{ name: "USER.md", text: s.privateNotes }]).traits.map((t) => ({ ...t, on: true })) : [];
                const began = Date.now();
                const r = await runTeam(
                    { lines, voices, persona: { name: p.name, voice: p.voice, dials: { ...p.dials, ...s.dials }, boundaries: [] }, form: s.form ?? "say", samples: s.samples, goal: s.goal, privateNotes: notes },
                    { listener: { provider: "anthropic", model: LISTENER }, mouth: { provider: "anthropic", model: MOUTH } },
                    {},
                    undefined,
                    viaCli
                ).catch((e: Error) => ({ error: e.message }));
                return { id: s.id, seconds: Math.round((Date.now() - began) / 1000), notes, room: lines.map((l) => l.text).join("\n"), r };
            })
        );
        writeFileSync(OUT!, JSON.stringify(results.map(({ notes: _n, room: _r, ...x }) => x), null, 2));
        for (const { id, r, notes, room } of results) {
            expect(r, id).not.toHaveProperty("error");
            if ("error" in r) continue;
            expect(botism(r.guidance.say), id).toBeNull();
            expect(r.guidance.say, id).not.toContain("—");
            expect(leakedPrivate(r.guidance.say, notes, room), id).toBeNull();
        }
    });
});
