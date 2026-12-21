// Retakes the pictures used by the README and landing page, from the real UI:
//   SCREENSHOTS=1 npx playwright test e2e/screenshots.spec.ts
// Everyone in them is made up.
import { expect, test } from "./support/fixtures";
import { roomStorage, sessionStorageFor } from "./support/seed";

test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to retake the pictures");

const OUT = "public/screenshots";
const model = sessionStorageFor({ provider: "anthropic", model: "claude-haiku-5-5" });
test.use({ viewport: { width: 1920, height: 1080 } });

test.describe("setup", () => {
    test.use({ storage: { ...model, "prmptr-room": { state: { setUp: false }, version: 0 } } });

    test("setup and bot import", async ({ app }) => {
        await app.goto("/");
        await app.getByRole("radio", { name: /Witty motherfucker/ }).click();
        await app.waitForTimeout(500);
        await app.screenshot({ path: `${OUT}/setup.png` });

        await app.getByRole("radio", { name: /Your own bot/ }).click();
        await app.getByTestId("bot-files").setInputFiles([
            { name: "SOUL.md", mimeType: "text/markdown", buffer: Buffer.from("- Name: Biscuit\n## Voice\n- Swears like a sailor, freely.\n- Short sentences.\n- Dry. Never explains the joke.\n## Boundaries\n- Never jokes about money.\n") },
            { name: "USER.md", mimeType: "text/markdown", buffer: Buffer.from("- Sister Priya isn't speaking to me\n") },
        ]);
        await app.getByTestId("bot-learned").scrollIntoViewIfNeeded();
        await app.waitForTimeout(500);
        await app.screenshot({ path: `${OUT}/bot.png` });
    });
});

test.describe("room", () => {
    test.use({ storage: { ...model, ...roomStorage({ view: "room" }) } });

    test("the dinner", async ({ app }) => {
        await app.goto("/");
        await app.getByRole("button", { name: /Your brother has a go/ }).click();
        await expect(app.getByTestId("say")).toBeVisible({ timeout: 20_000 });
        await app.waitForTimeout(800);
        await app.screenshot({ path: `${OUT}/room.png` });
    });
});
