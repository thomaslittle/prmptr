//! Who said what, on real recordings: the same VAD, turn finder, voice model
//! and matcher the app uses, fed from files so nothing plays out loud.
//!
//! `PRMPTR_TEST_TALKS` is a folder of 16 kHz mono 16-bit wavs, each with a
//! `.tsv` beside it holding `who<TAB>start<TAB>end` in seconds. See
//! docs/listening.md for how ours were made.
//!
//!   PRMPTR_TEST_TALKS=/path/to/talks cargo test --test real_voices -- --nocapture
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};

use prmptr_lib::transcription::vad::SpeechDetector;
use prmptr_lib::transcription::voices::{Confidence, Thresholds, VoiceBook, VoicePrinter};

const RATE: usize = 16_000;

fn read_wav(path: &Path) -> Vec<f32> {
    let bytes = std::fs::read(path).expect("wav");
    let data = bytes.windows(4).position(|w| w == b"data").expect("data chunk") + 8;
    bytes[data..].chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.0).collect()
}

fn model(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("models").join(name)
}

/// Whoever talks most between two sample positions, and how much of it is them.
fn speaker(truth: &[(String, usize, usize)], from: usize, to: usize) -> Option<(String, f32)> {
    let mut said: HashMap<&str, usize> = HashMap::new();
    for (who, a, b) in truth {
        *said.entry(who).or_default() += to.min(*b).saturating_sub(from.max(*a));
    }
    let total: usize = said.values().sum();
    let (who, most) = said.into_iter().max_by_key(|(_, n)| *n)?;
    (most > 0).then(|| (who.to_string(), most as f32 / total as f32))
}

#[test]
fn puts_each_voice_with_the_right_person() {
    let Some(dir) = std::env::var_os("PRMPTR_TEST_TALKS").map(PathBuf::from) else {
        eprintln!("skipped: set PRMPTR_TEST_TALKS to run");
        return;
    };
    let mut talks: Vec<PathBuf> = std::fs::read_dir(dir).unwrap().map(|e| e.unwrap().path()).filter(|p| p.extension().is_some_and(|e| e == "wav")).collect();
    talks.sort();
    let mut printer = VoicePrinter::new(&model("wespeaker-en-voxceleb-campp.onnx")).unwrap();
    // [sure right, sure wrong, likely right, likely wrong, unsure], in lines.
    let mut total = [0usize; 5];
    let (mut mixed, mut people, mut voices) = (0, 0, 0);

    for path in &talks {
        let truth: Vec<(String, usize, usize)> = std::fs::read_to_string(path.with_extension("tsv"))
            .unwrap()
            .lines()
            .map(|l| {
                let f: Vec<&str> = l.split('\t').collect();
                let at = |s: &str| (s.parse::<f32>().unwrap() * RATE as f32) as usize;
                (f[0].to_string(), at(f[1]), at(f[2]))
            })
            .collect();
        let mut vad = SpeechDetector::new(&model("silero-vad-v6.2-F32.gguf")).unwrap();
        let mut segments = Vec::new();
        for chunk in read_wav(path).chunks(4_800) {
            vad.accept_waveform(chunk);
            while let Some(s) = vad.pop_segment() {
                segments.push(s);
            }
        }
        vad.flush();
        while let Some(s) = vad.pop_segment() {
            segments.push(s);
        }

        let mut book = VoiceBook::new(Thresholds::default(), Vec::new());
        let mut heard = Vec::new();
        for s in &segments {
            let cut = printer.find_turn(&s.samples).unwrap_or(s.samples.len());
            let (a, b) = s.samples.split_at(cut);
            let start = s.start.max(0) as usize;
            for (piece, from) in [(a, start), (b, start + cut)] {
                if piece.is_empty() {
                    continue;
                }
                let id = heard.len().to_string();
                let print = printer.print(piece);
                book.hear(&id, print, piece.len() as f32 / RATE as f32);
                heard.push((from, from + piece.len()));
            }
        }

        // Score what the user would end up looking at.
        let lines = book.attributions();
        let mut votes: BTreeMap<i32, BTreeMap<String, usize>> = BTreeMap::new();
        for (l, (from, to)) in lines.iter().zip(&heard) {
            if let (Some(v), Some((who, _))) = (l.voice_id, speaker(&truth, *from, *to)) {
                *votes.entry(v).or_default().entry(who).or_default() += to - from;
            }
        }
        let owner: BTreeMap<i32, String> = votes.iter().map(|(v, w)| (*v, w.iter().max_by_key(|(_, n)| **n).unwrap().0.clone())).collect();
        for (l, (from, to)) in lines.iter().zip(&heard) {
            let Some((who, share)) = speaker(&truth, *from, *to) else { continue };
            mixed += usize::from(share < 0.8);
            let right = l.voice_id.and_then(|v| owner.get(&v)) == Some(&who);
            total[match (l.confidence, right) {
                (Confidence::Sure, true) => 0,
                (Confidence::Sure, false) => 1,
                (Confidence::Likely, true) => 2,
                (Confidence::Likely, false) => 3,
                (Confidence::Unsure, _) => 4,
            }] += 1;
        }
        people += truth.iter().map(|t| &t.0).collect::<BTreeSet<_>>().len();
        voices += votes.len();
    }
    let lines: usize = total.iter().sum();
    eprintln!("{} talks, {lines} lines, {people} people heard as {voices} voices", talks.len());
    eprintln!("sure: {} right, {} wrong. probably: {} right, {} wrong. not sure: {}. lines with two people in: {mixed}", total[0], total[1], total[2], total[3], total[4]);
    assert!(lines > 0);
    assert!(total[1] * 50 <= lines, "sure and wrong too often");
}
