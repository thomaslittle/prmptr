# How prmptr listens

What it hears, how it decides who's talking, how we tested that, and where it
falls down.

## From sound to a name

1. **Two channels.** Your mic and your computer's own sound are captured
   separately. If you wear headphones, the mic is you and nobody else, so
   prmptr skips the guessing. If the mic hears the whole room, tell it so in
   setup and everyone on it gets matched by voice.
2. **Finding speech.** Silero VAD v6.2 cuts the sound into utterances.
3. **Finding a change of speaker.** When two people run into each other without
   a pause, prmptr compares the voice on either side and cuts where it changes.
   It makes at most one cut per utterance.
4. **Matching.** WeSpeaker's CAM++ model turns each piece into a voiceprint,
   which is compared with the voices heard so far.
5. **Being honest about it.** The match is *sure*, *probably* or *not sure*. A
   "not sure" line isn't pinned on anyone. Anything under 0.9 seconds is always
   "not sure", because there isn't enough voice there to judge.

Tap a line to fix it. A fix sticks, and prmptr uses it to match that voice from
then on.

## Remembering people

Voices are forgotten when you start a new session. To keep one, you name the
person and tick that they agreed. The voiceprint is saved in `voices.json` in
the app's data folder. **That file isn't encrypted**, so anyone who can read
your user account's files can read it. Settings, People deletes one person or
all of them. When the last one goes, so does the file.

Next time, prmptr says "Sounds like Priya. Is it?" and waits. It never uses a
saved name until you say yes.

A voiceprint counts as biometric data in some places. Illinois has
[a law about it](https://www.ilga.gov/legislation/ilcs/ilcs3.asp?ActID=3004),
and many US states need
[everyone's consent](https://www.justia.com/50-state-surveys/recording-phone-calls-and-conversations/)
to record a conversation. This isn't legal advice. Ask people.

## How well it works

All of this used LibriSpeech dev-clean: 40 people reading books aloud, one at a
time, in good conditions. That's much easier than a kitchen.

### The app's own code, start to finish

`src-tauri/tests/real_voices.rs` runs recordings through the same speech
finder, change finder, voice model and matcher the app uses. It covered 24
simulated conversations of 2 to 6 people, with gaps of 0.1 to 0.9 seconds.

| | Lines |
|---|---|
| Sure, and right | 346 |
| Probably, and right | 19 |
| Not sure | 47 |
| Wrong | 0 |
| Total | 412 |

The conversations held 92 people in all and prmptr heard 90 voices, so
a couple never got a column of their own. Half of these 40 speakers were also used to
choose the settings, so read the next table too.

### On people it wasn't tuned on

A separate simulation of the matching step. Settings were tuned on 20 speakers
and scored on the other 20. We chose the final, stricter settings from three
candidates after seeing these scores, so treat them as slightly flattering.

| | Named | Wrong when sure | "Probably" | Not sure |
|---|---|---|---|---|
| Before (SpeakerNet, one cutoff) | 82.5% | 2.23% | no such thing | 17.5% |
| Now (CAM++) | 77.9% | 0.03% | 4.3%, of which 3.1% wrong | 17.8% |
| Now, phone-quality sound with added noise | 65.2% | 0.55% | 9.9%, of which 15.6% wrong | 24.9% |

It names slightly fewer lines than before, and is wrong far less often.

### What we haven't tested

- Real calls, real rooms, laughing, shouting, accents outside LibriSpeech.
- Several people talking at once. prmptr can't separate them. The line goes to
  whoever dominates it, or to nobody.
- Deepgram's speaker labels. prmptr asks for them and shows them as
  "probably", but that path hasn't been run against the live service.

Short lines are hard for everyone.
[A 2026 comparison](https://arxiv.org/abs/2611.09516) of speech under a second
puts CAM++ at the top with a 28.69% equal error rate.

## Reading feelings

prmptr reads feelings from words only. It doesn't analyse tone of voice.
Published systems that do sit around
[0.41 macro-F1 over eight emotions](https://arxiv.org/abs/2506.10930) on natural
speech, which is too weak to tell somebody how their brother feels.

Every read of a person is marked as clear or a guess, and a line nobody could
pin on a speaker is never used as proof of how someone feels.

## The team

| | What it does | Runs on |
|---|---|---|
| Ears | Who said what | Your computer |
| Clock | Whether there's room to speak | Your computer |
| Gut | What they meant | The small, quick model |
| Memory | What matters from earlier and from your notes | The small, quick model |
| Mouth | The words | Your best model |

Gut and Memory run together, then Mouth reads both. If one of them fails, the
others carry on. Before a line reaches the screen, code checks it for chatbot
phrases and for anything from your private notes. If a private detail gets in,
prmptr asks for a rewrite, and holds the line back if that doesn't fix it.

We ran six invented conversations through Claude Haiku 5.5 and Opus 5.5: a
sister, a date, a boss, an ex, a stranger digging, and a meeting turned into a
prompt. They took 8, 6, 7, 7, 12 and 17 seconds. That's fine for the pause after
a hard sentence and too slow for quick back and forth. Six conversations is a
sanity check, not proof. `lib/room/__tests__/live.test.ts` runs them again.

Inside the desktop app, on the dinner scene, Claude Sonnet 5 through Claude Code
took about 8 seconds from the last word to the finished line. Claude Haiku 4.5
through Claude Code took more than 45 seconds and ran out of time, because it
offers no way to turn its thinking down. prmptr asks for low effort where a
model allows it, and stops waiting for Gut or Memory after 12 seconds.

## Imported bot files

Files are read on your computer and treated as notes, never as instructions to
prmptr. Lines that look like passwords or keys are dropped and never stored.
So are lines that try to take over the model. Anything about real people starts
switched off. What you leave ticked goes to the model you picked.

## Run the voice test yourself

Make a folder of 16 kHz mono 16-bit WAV files. Beside each one put a `.tsv` with
`who`, `start` and `end` (in seconds) on each line, separated by tabs.

```bash
PRMPTR_TEST_TALKS=/path/to/folder cargo test --test real_voices -- --nocapture
```

On Windows, copy `onnxruntime.dll` and the `sherpa-onnx` DLLs from the build
folder to sit beside the test program. Otherwise it picks up an older ONNX
Runtime that ships with Windows and crashes.
