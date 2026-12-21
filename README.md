# prmptr

**Somebody on your side, in your ear.**

prmptr hears everyone in a room, call or stream and keeps track of who said
what. When it gets tense, it shows you what's going on, what you're about to
blurt out, and something better to say. In your words, swearing and all.

![The prmptr window. Everyone at dinner has a column of what they said, and beside it is a suggested line.](public/screenshots/room.png)

*A practice scene from the app. Danny isn't real.*

> The Room is new and isn't in a release yet. The current
> [download](https://github.com/thomaslittle/prmptr/releases/latest) is 0.2.2,
> which has the Analysis view. To try the Room today, build it from source.

## What it does

- **Puts each voice with a person.** Everyone gets a column. When prmptr can't
  tell who spoke, it says "not sure". One tap fixes it.
- **Feeling first, then words.** You get a read on the moment, the thing you
  want to say and what it'll cost you, then a line to say, text or paste as a
  prompt. Ask for softer, blunter, funnier or dirtier.
- **A team of five.** Ears tracks who spoke, Gut reads what they meant, Memory
  keeps hold of what matters, Clock watches the timing and Mouth finds the words.
- **You choose who's in your ear.** A counselor, a witty motherfucker, a calm
  coach, a blunt friend, a dirty wingman, or somebody you describe.
- **Bring your own bot.** Drop in `SOUL.md`, `IDENTITY.md`, `USER.md`,
  `MEMORY.md`, `AGENTS.md` or any markdown persona. See what it learned and
  change it.
- **Practice first.** Three made-up scenes, no microphone.

It gets things wrong. [How prmptr listens](docs/listening.md) has the tests, the
numbers and the limits.

## Tell people it's on

prmptr asks you to confirm that before it listens the first time, and shows
when it's listening. In many places everyone has to agree to it. Ask first.

## Get it running

You need Node.js 22+, Rust (MSVC on Windows), CMake and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/). On Linux, hearing
other people also needs PulseAudio or PipeWire and `parec` (`pulseaudio-utils`
on Debian and Ubuntu).

```bash
npm install
npm run tauri dev          # the app, with hot reload
npm run tauri build        # installers
npm run tauri:dev:gpu      # with Vulkan, needs the Vulkan SDK
```

Setup walks you through the rest. You'll download one speech model (731 MB) and
pick something for prmptr to think with. Quick ones suit it best: through Claude
Code, Sonnet 5 took about 8 seconds in our test and Haiku 4.5 ran out of time.

- **An AI app you already have:** Claude Code, Codex, OpenCode, Gemini CLI or
  Ollama, through [OriginLM](https://github.com/thomaslittle/originlm). prmptr
  never sees your login.
- **An API key:** Anthropic, OpenAI, Groq, Cerebras or OpenCode Zen.
- **LM Studio**, to keep everything on your computer.

## Also in the box

- **Analysis**, the original view: a running transcript with suggestions on a
  key press, a timer or when something worth answering comes up.
- **Speech to text on your computer.** Parakeet Unified for English, Parakeet v3
  for 25 European languages, Whisper Large v3 Turbo for 99. Deepgram if you'd
  rather use the cloud.
- **A glossary** for names it mishears (`Saoirse = Sayers`).
- **A floating overlay**, off until you turn it on. `Ctrl+Shift+H` shows and
  hides it. It's hidden from screen sharing by default.
- **Speech out loud**, screenshots for models that can see, and searchable history.

## Privacy

- Sound becomes text on your computer and isn't kept, unless you choose Deepgram.
- The words, your notes on people and anything you left ticked from a bot file
  go to the model you pick. With a local model, that's nowhere.
- Voices are forgotten when you start a new session. Saving one takes a yes from
  that person, and deleting it takes a click. The file isn't encrypted.
- History stays on your computer. API keys are kept out of browser storage.
- What people say is never written to the log.

## Testing

| Command | What it covers |
|---|---|
| `npm run typecheck` / `npm run lint` | TypeScript 6 strict, ESLint 10 |
| `npm test` | Vitest unit tests (prompting, model migration, providers, …) |
| `npm run test:e2e` | Playwright against the production static export with an in-page fake of the Rust backend and intercepted provider APIs |
| `npm run test:rust` | Rust unit tests (VAD segmenter, model catalog, OriginLM mapping, …) |
| `PRMPTR_TEST_MODELS=<dir> cargo test --test real_audio` | Real audio through Silero VAD v6.2 + Parakeet |
| `PRMPTR_TEST_TALKS=<dir> cargo test --test real_voices` | Who said what, on real recordings. See [docs/listening.md](docs/listening.md) |
| `npm run test:all` | Everything above except the two real-audio tests |

## Troubleshooting

- **Fedora 44, KDE Wayland, NVIDIA: the window flashes and closes.** WebKitGTK
  2.54.0/2.54.1 has an upstream DMA-BUF regression (WebKit bug 324551) fixed in
  2.54.2. prmptr detects that combination before creating the WebView and
  offers compatibility mode; updating is the real fix:
  ```bash
  sudo dnf upgrade webkit2gtk4.1 javascriptcoregtk4.1
  ```
  `PRMPTR_WEBKIT_COMPAT=0` skips the check; `=1` forces compatibility mode.
- **No "Them" audio on Linux.** Install `parec`
  (`sudo dnf install pulseaudio-utils` / `sudo apt install pulseaudio-utils`);
  it records the default sink's monitor source.

See [docs/architecture.md](docs/architecture.md) for the full design.

## Project structure

```
app/            Next.js routes (static export, no API routes)
components/     React UI (the Room, setup, analysis, settings)
lib/            The team (lib/room), stores, LLM client/providers, Tauri bridge, prompt builder
src-tauri/      Rust: audio capture, transcribe.cpp engine + VAD, voices, Deepgram,
                OriginLM bridge, screenshots, TTS
e2e/            Playwright suite and the fake Rust backend
```
