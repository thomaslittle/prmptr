import { MAX_FILE_BYTES } from "./bot-import";

/** Files a bot workspace keeps its character in. Everything else in a folder is ignored. */
const BOT_FILE = /^(soul|identity|user|human|memory|agents?|claude|gemini|persona|personality|character|voice|style|tone|bootstrap)([-_. ].*)?\.(md|markdown|txt)$/i;
const DATED = /^\d{4}-\d{2}-\d{2}.*\.md$/i;
const SKIP = /(^|\/)(node_modules|\.git|dist|build|out)\//;
const MAX_FILES = 40;

/** Read what the user picked, in the browser, as plain text. */
export async function readBotFiles(list: File[], fromFolder: boolean): Promise<{ files: Array<{ name: string; text: string }>; problem: string }> {
    const markdown = list.filter((f) => {
        const path = f.webkitRelativePath || f.name;
        if (!/\.(md|markdown|txt)$/i.test(f.name) || SKIP.test(path)) return false;
        return !fromFolder || BOT_FILE.test(f.name) || (DATED.test(f.name) && /(^|\/)memory\//i.test(path));
    });
    if (markdown.length === 0) {
        return {
            files: [],
            problem: fromFolder
                ? "There's no SOUL.md, IDENTITY.md, USER.md, MEMORY.md, AGENTS.md or persona file in that folder."
                : "Those aren't markdown or text files.",
        };
    }
    const big = markdown.filter((f) => f.size > MAX_FILE_BYTES);
    const ok = markdown.filter((f) => f.size <= MAX_FILE_BYTES).slice(0, MAX_FILES);
    const files = await Promise.all(ok.map(async (f) => ({ name: f.name, text: await f.text() })));
    return { files, problem: big.length ? `Skipped ${big.map((f) => f.name).join(", ")}. Over half a megabyte is too big to be a personality.` : "" };
}
