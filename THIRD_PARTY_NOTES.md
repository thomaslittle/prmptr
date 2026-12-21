# Third-party parts and their licences

prmptr is MIT licensed. It ships with, or downloads, parts that have their own
licences. If you pass on a build, check this list.

## Speech models

| Model | How it arrives | Licence |
|---|---|---|
| Silero VAD v6.2 | Bundled | MIT |
| [WeSpeaker CAM++, VoxCeleb](https://huggingface.co/Wespeaker/wespeaker-voxceleb-campplus) | Bundled, as the ONNX file from the sherpa-onnx releases | Tagged Apache-2.0. WeSpeaker also says its models follow the licence of their training data, which for VoxCeleb is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit: the WeSpeaker authors and VoxCeleb (Nagrani, Chung, Xie, Zisserman) |
| Parakeet, Whisper, Moonshine | Downloaded when you pick one | See each model's page, linked from `src-tauri/src/transcription/model_manager.rs` |

## Rust

| Crate | Licence | For |
|---|---|---|
| Tauri 2 | MIT or Apache-2.0 | The app |
| transcribe.cpp | MIT | Speech to text |
| sherpa-rs, sherpa-onnx | Apache-2.0 | Voices and Kokoro speech |
| cpal | Apache-2.0 | Sound capture |

`cargo license` in `src-tauri/` lists everything.

## Web

Next.js, React, Dexie, Zustand, TanStack Query, TipTap and react-markdown are MIT
or similar. Phosphor Icons is MIT. The full list is in `package.json`.

## Test recordings

The voice tests in `docs/listening.md` used
[LibriSpeech](https://www.openslr.org/12) (CC BY 4.0). None of it is in this repo.

## Services you can switch on

Deepgram, Anthropic, OpenAI, Groq, Cerebras and OpenCode Zen are only used if you
add a key, and their terms apply. Some free OpenCode Zen models keep what you
send them. [Their page](https://opencode.ai/docs/zen/#privacy) says which.
