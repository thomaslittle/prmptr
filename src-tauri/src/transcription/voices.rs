//! Who is talking.
//!
//! Every finished line gets a voice embedding. This module decides which
//! voice it belongs to, and it is allowed to say "not sure". The rules, in
//! order of importance:
//!
//! 1. Never put a name on a line without a clear winner. A wrong name is worse
//!    than no name, because the read and the reply are built on top of it.
//! 2. Lines too short to judge never create a voice and never train one.
//! 3. The user's corrections beat the maths and are remembered for the rest of
//!    the session, including for lines that were unsure before.
//! 4. A voice is only kept after the session when the user asks for it.
//!
//! `VoiceBook` is pure (embeddings in, decisions out) so it can be tested
//! without audio. `VoiceStore` is the shared, app-wide wrapper with the model
//! and the file on disk. Embeddings never leave Rust: the UI sees names,
//! confidence and nothing else.

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use super::stt_engine::SAMPLE_RATE;

/// Changing the embedding model makes old voiceprints meaningless, so each
/// saved person records which model made theirs.
pub const VOICE_MODEL_ID: &str = "wespeaker-voxceleb-campp";

/// Cosine-similarity thresholds, tuned on one half of LibriSpeech dev-clean
/// and checked on the other (see docs/listening.md).
#[derive(Debug, Clone, Copy)]
pub struct Thresholds {
    /// At or above this, with `margin`, a line is that voice.
    pub sure: f32,
    /// At or above this it is probably that voice; shown with a question mark.
    pub likely: f32,
    /// Below this against everyone, a long enough line is a new voice.
    pub new_voice: f32,
    /// How far the best match has to beat the runner-up.
    pub margin: f32,
}

impl Default for Thresholds {
    fn default() -> Self {
        Self { sure: 0.55, likely: 0.44, new_voice: 0.35, margin: 0.10 }
    }
}

/// Below this there isn't enough voice to judge at all.
const MIN_JUDGE_SECS: f32 = 0.9;
/// A new voice needs this much speech behind it.
const MIN_NEW_VOICE_SECS: f32 = 1.4;
/// Only lines at least this long teach us what a voice sounds like.
const MIN_LEARN_SECS: f32 = 1.4;
/// Speech needed before a voice can be saved for next time.
const MIN_REMEMBER_SECS: f32 = 6.0;
const MAX_PRINTS: usize = 12;
const MAX_LINES: usize = 600;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Confidence {
    /// The user said so, or a clear match.
    Sure,
    /// Best guess. Shown with a question mark.
    Likely,
    /// No name is claimed.
    Unsure,
}

/// What the UI is told about one line.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Attribution {
    pub line_id: String,
    /// The session voice this line belongs to, when we are willing to say.
    pub voice_id: Option<i32>,
    /// Closest voice when `voice_id` is empty, offered as a one-tap fix.
    pub maybe_voice_id: Option<i32>,
    pub confidence: Confidence,
    /// The user set this one by hand.
    pub corrected: bool,
}

/// What the UI is told about one voice.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceView {
    pub id: i32,
    pub name: Option<String>,
    pub is_me: bool,
    pub relation: String,
    pub notes: String,
    /// Set when this voice is saved for next time.
    pub person_id: Option<String>,
    /// A saved person this sounds like, waiting for a yes or no.
    pub suggested: Option<Suggestion>,
    pub speech_secs: f32,
    pub can_remember: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    pub person_id: String,
    pub name: String,
}

/// A person saved with their agreement.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Person {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub is_me: bool,
    #[serde(default)]
    pub relation: String,
    #[serde(default)]
    pub notes: String,
    pub model: String,
    pub prints: Vec<Vec<f32>>,
    /// When the user confirmed this person agreed.
    pub agreed_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonView {
    pub id: String,
    pub name: String,
    pub is_me: bool,
    pub relation: String,
    pub notes: String,
    pub agreed_at: String,
    /// False when an older voice model made the print and it has to be redone.
    pub usable: bool,
}

struct Voice {
    id: i32,
    name: Option<String>,
    is_me: bool,
    relation: String,
    notes: String,
    person_id: Option<String>,
    /// People the user said this is not.
    not_people: Vec<String>,
    suggested: Option<String>,
}

struct Line {
    id: String,
    secs: f32,
    print: Option<Vec<f32>>,
    voice: Option<i32>,
    maybe: Option<i32>,
    confidence: Confidence,
    corrected: bool,
    /// Long and certain enough to teach us what this voice sounds like.
    learns: bool,
}

pub struct VoiceBook {
    thresholds: Thresholds,
    voices: Vec<Voice>,
    lines: VecDeque<Line>,
    people: Vec<Person>,
    next_id: i32,
}

fn normalized(mut v: Vec<f32>) -> Option<Vec<f32>> {
    let norm = v.iter().map(|x| x * x).sum::<f32>().sqrt();
    if !norm.is_finite() || norm < 1e-6 {
        return None;
    }
    v.iter_mut().for_each(|x| *x /= norm);
    Some(v)
}

fn dot(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() {
        return -1.0;
    }
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

fn mean(prints: &[&[f32]], weights: &[f32]) -> Option<Vec<f32>> {
    let first = prints.first()?;
    let mut sum = vec![0.0f32; first.len()];
    for (p, w) in prints.iter().zip(weights) {
        if p.len() != sum.len() {
            continue;
        }
        for (s, x) in sum.iter_mut().zip(*p) {
            *s += x * w;
        }
    }
    normalized(sum)
}

fn clean_name(raw: &str) -> String {
    let flat: String = raw
        .chars()
        .map(|c| if c.is_control() || c == '[' || c == ']' { ' ' } else { c })
        .collect();
    flat.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(64).collect()
}

fn clean_text(raw: &str, max: usize) -> String {
    raw.trim().chars().take(max).collect()
}

impl VoiceBook {
    pub fn new(thresholds: Thresholds, people: Vec<Person>) -> Self {
        Self { thresholds, voices: Vec::new(), lines: VecDeque::new(), people, next_id: 1 }
    }

    /// Forget this session's voices. Saved people stay.
    pub fn new_session(&mut self) {
        self.voices.clear();
        self.lines.clear();
        self.next_id = 1;
    }

    /// The print a voice is matched against: a duration-weighted average of
    /// the lines we are sure of, plus the saved prints if it is a known person.
    fn centroid(&self, voice: &Voice) -> Option<Vec<f32>> {
        let mut prints: Vec<&[f32]> = Vec::new();
        let mut weights: Vec<f32> = Vec::new();
        for line in &self.lines {
            if line.learns && line.voice == Some(voice.id) {
                if let Some(p) = &line.print {
                    prints.push(p);
                    weights.push(line.secs.min(6.0));
                }
            }
        }
        if let Some(person) = voice.person_id.as_ref().and_then(|id| self.people.iter().find(|p| &p.id == id)) {
            if person.model == VOICE_MODEL_ID {
                for p in &person.prints {
                    prints.push(p);
                    weights.push(3.0);
                }
            }
        }
        mean(&prints, &weights)
    }

    fn person_centroid(person: &Person) -> Option<Vec<f32>> {
        if person.model != VOICE_MODEL_ID {
            return None;
        }
        let prints: Vec<&[f32]> = person.prints.iter().map(Vec::as_slice).collect();
        mean(&prints, &vec![1.0; prints.len()])
    }

    /// Best and runner-up voices for a print.
    fn rank(&self, print: &[f32]) -> (Option<(i32, f32)>, f32) {
        let mut best: Option<(i32, f32)> = None;
        let mut second = -1.0f32;
        for voice in &self.voices {
            let Some(c) = self.centroid(voice) else { continue };
            let score = dot(print, &c);
            match best {
                Some((_, s)) if score <= s => second = second.max(score),
                _ => {
                    if let Some((_, s)) = best {
                        second = second.max(s);
                    }
                    best = Some((voice.id, score));
                }
            }
        }
        (best, second)
    }

    /// Decide who said a line. Returns the decision for the UI.
    pub fn hear(&mut self, line_id: &str, print: Option<Vec<f32>>, secs: f32) -> Attribution {
        let print = print.and_then(normalized);
        let mut line = Line {
            id: line_id.to_string(),
            secs,
            print,
            voice: None,
            maybe: None,
            confidence: Confidence::Unsure,
            corrected: false,
            learns: false,
        };
        if let Some(p) = line.print.clone() {
            let (best, second) = self.rank(&p);
            self.judge(&mut line, best, second);
            let nobody_close = best.is_none_or(|(_, s)| s < self.thresholds.new_voice);
            if line.voice.is_none() && nobody_close && secs >= MIN_NEW_VOICE_SECS {
                let id = self.add_voice();
                line.voice = Some(id);
                line.maybe = None;
                line.confidence = Confidence::Sure;
                line.learns = true;
            }
        }
        let voice = line.voice;
        let out = Self::view(&line);
        self.lines.push_back(line);
        while self.lines.len() > MAX_LINES {
            self.lines.pop_front();
        }
        if let Some(id) = voice {
            self.recognise(id);
        }
        out
    }

    fn judge(&self, line: &mut Line, best: Option<(i32, f32)>, second: f32) {
        let t = self.thresholds;
        line.voice = None;
        line.maybe = None;
        line.learns = false;
        line.confidence = Confidence::Unsure;
        let Some((id, score)) = best else { return };
        let clear = score - second >= t.margin;
        if line.secs < MIN_JUDGE_SECS {
            line.maybe = (score >= t.likely && clear).then_some(id);
        } else if score >= t.sure && clear {
            line.voice = Some(id);
            line.confidence = Confidence::Sure;
            line.learns = line.secs >= MIN_LEARN_SECS;
        } else if score >= t.likely && clear {
            line.voice = Some(id);
            line.confidence = Confidence::Likely;
        } else if score >= t.new_voice {
            line.maybe = Some(id);
        }
    }

    fn add_voice(&mut self) -> i32 {
        let id = self.next_id;
        self.next_id += 1;
        self.voices.push(Voice {
            id,
            name: None,
            is_me: false,
            relation: String::new(),
            notes: String::new(),
            person_id: None,
            not_people: Vec::new(),
            suggested: None,
        });
        id
    }

    /// Does this voice sound like someone saved? We only ever suggest. The
    /// user's yes is what puts a saved name on a voice.
    fn recognise(&mut self, voice_id: i32) {
        let Some(voice) = self.voices.iter().find(|v| v.id == voice_id) else { return };
        if voice.person_id.is_some() || voice.name.is_some() {
            return;
        }
        let Some(c) = self.centroid(voice) else { return };
        let mut scores: Vec<(&str, f32)> = self
            .people
            .iter()
            .filter(|p| !voice.not_people.contains(&p.id))
            .filter(|p| !self.voices.iter().any(|v| v.person_id.as_ref() == Some(&p.id)))
            .filter_map(|p| Some((p.id.as_str(), dot(&c, &Self::person_centroid(p)?))))
            .collect();
        scores.sort_by(|a, b| b.1.total_cmp(&a.1));
        let clear = scores.len() < 2 || scores[0].1 - scores[1].1 >= self.thresholds.margin;
        let found = scores
            .first()
            .filter(|(_, s)| *s >= self.thresholds.sure && clear)
            .map(|(id, _)| id.to_string());
        if let Some(v) = self.voices.iter_mut().find(|v| v.id == voice_id) {
            v.suggested = found;
        }
    }

    fn view(line: &Line) -> Attribution {
        Attribution {
            line_id: line.id.clone(),
            voice_id: line.voice,
            maybe_voice_id: line.maybe,
            confidence: line.confidence,
            corrected: line.corrected,
        }
    }

    /// Re-judge every line the user hasn't pinned. One pass, using the voices
    /// as they stand after the correction.
    fn rejudge(&mut self) {
        let centroids: Vec<(i32, Vec<f32>)> = self
            .voices
            .iter()
            .filter_map(|v| Some((v.id, self.centroid(v)?)))
            .collect();
        let mut lines = std::mem::take(&mut self.lines);
        for line in lines.iter_mut().filter(|l| !l.corrected) {
            let Some(print) = line.print.clone() else { continue };
            let mut scores: Vec<(i32, f32)> = centroids.iter().map(|(id, c)| (*id, dot(&print, c))).collect();
            scores.sort_by(|a, b| b.1.total_cmp(&a.1));
            let second = scores.get(1).map_or(-1.0, |s| s.1);
            self.judge(line, scores.first().copied(), second);
        }
        self.lines = lines;
        // A voice nobody belongs to any more was a mistake, unless it was named.
        let used: Vec<i32> = self.lines.iter().filter_map(|l| l.voice).collect();
        self.voices.retain(|v| v.name.is_some() || v.is_me || used.contains(&v.id));
    }

    /// The user says who said a line. `voice` empty means someone new.
    pub fn correct(&mut self, line_id: &str, voice: Option<i32>) -> Result<i32, String> {
        if let Some(id) = voice {
            if !self.voices.iter().any(|v| v.id == id) {
                return Err("That voice isn't in this session any more.".into());
            }
        }
        if !self.lines.iter().any(|l| l.id == line_id) {
            return Err("That line is too old to move.".into());
        }
        let id = voice.unwrap_or_else(|| self.add_voice());
        if let Some(line) = self.lines.iter_mut().find(|l| l.id == line_id) {
            line.voice = Some(id);
            line.maybe = None;
            line.corrected = true;
            line.confidence = Confidence::Sure;
            line.learns = line.print.is_some() && line.secs >= MIN_JUDGE_SECS;
        }
        self.rejudge();
        Ok(id)
    }

    /// Two voices turned out to be one person.
    pub fn merge(&mut self, from: i32, into: i32) -> Result<(), String> {
        if from == into {
            return Ok(());
        }
        if !self.voices.iter().any(|v| v.id == into) || !self.voices.iter().any(|v| v.id == from) {
            return Err("That voice isn't in this session any more.".into());
        }
        for line in self.lines.iter_mut() {
            if line.voice == Some(from) {
                line.voice = Some(into);
            }
            if line.maybe == Some(from) {
                line.maybe = Some(into);
            }
        }
        self.voices.retain(|v| v.id != from);
        Ok(())
    }

    /// Name a voice, or mark it as the user. Using a name another voice
    /// already has joins the two.
    pub fn describe(&mut self, id: i32, name: &str, relation: &str, notes: &str, is_me: bool) -> Result<i32, String> {
        let name = clean_name(name);
        let same = self
            .voices
            .iter()
            .find(|v| {
                v.id != id
                    && ((is_me && v.is_me)
                        || (!name.is_empty() && v.name.as_ref().is_some_and(|n| n.eq_ignore_ascii_case(&name))))
            })
            .map(|v| v.id);
        let target = match same {
            Some(other) => {
                self.merge(id, other)?;
                other
            }
            None => id,
        };
        let voice = self
            .voices
            .iter_mut()
            .find(|v| v.id == target)
            .ok_or("That voice isn't in this session any more.")?;
        voice.name = (!name.is_empty()).then_some(name);
        voice.is_me = is_me;
        if same.is_none() || !relation.trim().is_empty() {
            voice.relation = clean_text(relation, 120);
        }
        if same.is_none() || !notes.trim().is_empty() {
            voice.notes = clean_text(notes, 1200);
        }
        voice.suggested = None;
        let (person_id, name, relation, notes) =
            (voice.person_id.clone(), voice.name.clone(), voice.relation.clone(), voice.notes.clone());
        if let Some(person) = person_id.and_then(|pid| self.people.iter_mut().find(|p| p.id == pid)) {
            if let Some(n) = name {
                person.name = n;
            }
            person.relation = relation;
            person.notes = notes;
            person.is_me = is_me;
        }
        Ok(target)
    }

    /// The user answers "is this Dana?".
    pub fn answer_suggestion(&mut self, voice_id: i32, person_id: &str, yes: bool) -> Result<(), String> {
        let person = self
            .people
            .iter()
            .find(|p| p.id == person_id)
            .cloned()
            .ok_or("That person was deleted.")?;
        let voice = self
            .voices
            .iter_mut()
            .find(|v| v.id == voice_id)
            .ok_or("That voice isn't in this session any more.")?;
        voice.suggested = None;
        if yes {
            voice.name = Some(person.name);
            voice.relation = person.relation;
            voice.notes = person.notes;
            voice.is_me = person.is_me;
            voice.person_id = Some(person.id);
            self.rejudge();
        } else {
            voice.not_people.push(person_id.to_string());
            self.recognise(voice_id);
        }
        Ok(())
    }

    fn speech_secs(&self, id: i32) -> f32 {
        self.lines.iter().filter(|l| l.learns && l.voice == Some(id)).map(|l| l.secs).sum()
    }

    /// Save a voice for next time. `agreed` is the user confirming the person
    /// said yes; without it nothing is stored.
    pub fn remember(&mut self, voice_id: i32, agreed: bool, now: &str) -> Result<(), String> {
        if !agreed {
            return Err("Ask them first. A voice is only saved with their yes.".into());
        }
        let voice = self
            .voices
            .iter()
            .find(|v| v.id == voice_id)
            .ok_or("That voice isn't in this session any more.")?;
        let Some(name) = voice.name.clone().or_else(|| voice.is_me.then(|| "You".to_string())) else {
            return Err("Name them first.".into());
        };
        if self.speech_secs(voice_id) < MIN_REMEMBER_SECS {
            return Err(format!("Need to hear more of {name} before saving."));
        }
        let mut lines: Vec<&Line> =
            self.lines.iter().filter(|l| l.learns && l.voice == Some(voice_id) && l.print.is_some()).collect();
        // Longest lines carry the most voice; anything the user pinned goes first.
        lines.sort_by(|a, b| b.corrected.cmp(&a.corrected).then(b.secs.total_cmp(&a.secs)));
        let prints: Vec<Vec<f32>> = lines.iter().take(MAX_PRINTS).filter_map(|l| l.print.clone()).collect();
        let id = voice.person_id.clone().unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
        let person = Person {
            id: id.clone(),
            name,
            is_me: voice.is_me,
            relation: voice.relation.clone(),
            notes: voice.notes.clone(),
            model: VOICE_MODEL_ID.into(),
            prints,
            agreed_at: now.into(),
        };
        self.people.retain(|p| p.id != id && !(person.is_me && p.is_me));
        self.people.push(person);
        if let Some(v) = self.voices.iter_mut().find(|v| v.id == voice_id) {
            v.person_id = Some(id);
        }
        Ok(())
    }

    /// Delete a saved person and their print. This session keeps the name.
    pub fn forget(&mut self, person_id: &str) {
        self.people.retain(|p| p.id != person_id);
        for v in self.voices.iter_mut() {
            if v.person_id.as_deref() == Some(person_id) {
                v.person_id = None;
            }
            if v.suggested.as_deref() == Some(person_id) {
                v.suggested = None;
            }
        }
    }

    pub fn forget_everyone(&mut self) {
        let ids: Vec<String> = self.people.iter().map(|p| p.id.clone()).collect();
        ids.iter().for_each(|id| self.forget(id));
    }

    pub fn voices(&self) -> Vec<VoiceView> {
        self.voices
            .iter()
            .map(|v| {
                let secs = self.speech_secs(v.id);
                VoiceView {
                    id: v.id,
                    name: v.name.clone(),
                    is_me: v.is_me,
                    relation: v.relation.clone(),
                    notes: v.notes.clone(),
                    person_id: v.person_id.clone(),
                    suggested: v.suggested.as_ref().and_then(|id| {
                        let p = self.people.iter().find(|p| &p.id == id)?;
                        Some(Suggestion { person_id: p.id.clone(), name: p.name.clone() })
                    }),
                    speech_secs: secs,
                    can_remember: secs >= MIN_REMEMBER_SECS,
                }
            })
            .collect()
    }

    pub fn attributions(&self) -> Vec<Attribution> {
        self.lines.iter().map(Self::view).collect()
    }

    pub fn people(&self) -> Vec<PersonView> {
        self.people
            .iter()
            .map(|p| PersonView {
                id: p.id.clone(),
                name: p.name.clone(),
                is_me: p.is_me,
                relation: p.relation.clone(),
                notes: p.notes.clone(),
                agreed_at: p.agreed_at.clone(),
                usable: p.model == VOICE_MODEL_ID,
            })
            .collect()
    }
}

// ──────────────────────────── Turning audio into prints ────────────────────────────

/// Turns speech into a voiceprint. Not shared: one per capture thread.
pub struct VoicePrinter {
    extractor: sherpa_rs::speaker_id::EmbeddingExtractor,
}

/// Voice windows compared on either side of a possible speaker change.
const TURN_WINDOW: usize = SAMPLE_RATE * 3 / 2;
const TURN_STEP: usize = SAMPLE_RATE / 2;
/// Below this similarity the two sides are different people.
const TURN_CHANGE: f32 = 0.30;

impl VoicePrinter {
    pub fn new(model: &Path) -> Result<Self, String> {
        let extractor = sherpa_rs::speaker_id::EmbeddingExtractor::new(sherpa_rs::speaker_id::ExtractorConfig {
            model: model.to_string_lossy().into_owned(),
            ..Default::default()
        })
        .map_err(|e| format!("Voice model failed to load: {e}"))?;
        Ok(Self { extractor })
    }

    pub fn print(&mut self, audio: &[f32]) -> Option<Vec<f32>> {
        if audio.len() < SAMPLE_RATE / 2 {
            return None;
        }
        self.extractor
            .compute_speaker_embedding(audio.to_vec(), SAMPLE_RATE as u32)
            .map_err(|e| log::warn!("Voiceprint failed: {e}"))
            .ok()
    }

    /// When two people run into each other without a pause, find where the
    /// voice changes. Returns the sample index to cut at. People talking at
    /// the same time cannot be separated this way.
    pub fn find_turn(&mut self, audio: &[f32]) -> Option<usize> {
        if audio.len() < TURN_WINDOW * 2 {
            return None;
        }
        let windows: Vec<Option<Vec<f32>>> = (0..=audio.len() - TURN_WINDOW)
            .step_by(TURN_STEP)
            .map(|at| self.print(&audio[at..at + TURN_WINDOW]).and_then(normalized))
            .collect();
        let span = TURN_WINDOW / TURN_STEP;
        let (index, score) = (0..windows.len().saturating_sub(span))
            .filter_map(|i| Some((i, dot(windows[i].as_ref()?, windows[i + span].as_ref()?))))
            .min_by(|a, b| a.1.total_cmp(&b.1))?;
        (score < TURN_CHANGE).then(|| quietest_near(audio, index * TURN_STEP + TURN_WINDOW, TURN_STEP))
    }
}

/// Quietest 40 ms within `reach` of `at`, so a cut lands between words.
fn quietest_near(audio: &[f32], at: usize, reach: usize) -> usize {
    let win = SAMPLE_RATE / 25;
    let from = at.saturating_sub(reach);
    let to = (at + reach).min(audio.len().saturating_sub(win));
    (from..to)
        .step_by(win / 2)
        .min_by(|a, b| {
            let energy = |s: usize| audio[s..s + win].iter().map(|x| x * x).sum::<f32>();
            energy(*a).total_cmp(&energy(*b))
        })
        .map_or(at, |s| s + win / 2)
}

// ──────────────────────────── Shared store ────────────────────────────

#[derive(Serialize, Deserialize, Default)]
struct PeopleFile {
    people: Vec<Person>,
}

/// App-wide voices, shared by the microphone and system-audio channels so one
/// person is one voice wherever they are heard.
pub struct VoiceStore {
    book: Mutex<VoiceBook>,
    path: Mutex<Option<PathBuf>>,
}

impl Default for VoiceStore {
    fn default() -> Self {
        Self { book: Mutex::new(VoiceBook::new(Thresholds::default(), Vec::new())), path: Mutex::new(None) }
    }
}

/// Everything the UI needs after any change.
#[derive(Debug, Clone, Serialize)]
pub struct VoicesState {
    pub voices: Vec<VoiceView>,
    pub lines: Vec<Attribution>,
}

impl VoiceStore {
    /// Load saved people from the app's private folder.
    pub fn open(&self, path: PathBuf) {
        let people = std::fs::read(&path)
            .ok()
            .and_then(|b| serde_json::from_slice::<PeopleFile>(&b).ok())
            .unwrap_or_default()
            .people;
        self.with(|b| b.people = people);
        *self.path.lock().unwrap_or_else(|e| e.into_inner()) = Some(path);
    }

    pub fn with<T>(&self, f: impl FnOnce(&mut VoiceBook) -> T) -> T {
        f(&mut self.book.lock().unwrap_or_else(|e| e.into_inner()))
    }

    /// Write saved people, or delete the file when nobody is left.
    fn save(&self) -> Result<(), String> {
        let Some(path) = self.path.lock().unwrap_or_else(|e| e.into_inner()).clone() else {
            return Ok(());
        };
        let people = self.with(|b| b.people.clone());
        if people.is_empty() {
            return match std::fs::remove_file(&path) {
                Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(format!("Couldn't delete the voice file: {e}")),
                _ => Ok(()),
            };
        }
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let part = path.with_extension("part");
        let bytes = serde_json::to_vec(&PeopleFile { people }).map_err(|e| e.to_string())?;
        std::fs::write(&part, bytes)
            .and_then(|_| std::fs::rename(&part, &path))
            .map_err(|e| format!("Couldn't save the voice file: {e}"))
    }

    pub fn state(&self) -> VoicesState {
        self.with(|b| VoicesState { voices: b.voices(), lines: b.attributions() })
    }
}

// ──────────────────────────── Commands ────────────────────────────

type Store<'a> = tauri::State<'a, std::sync::Arc<VoiceStore>>;

fn changed(app: &tauri::AppHandle, store: &VoiceStore) -> VoicesState {
    use tauri::Emitter;
    let state = store.state();
    let _ = app.emit("voices-changed", &state);
    state
}

#[tauri::command]
pub fn voices_state(store: Store<'_>) -> VoicesState {
    store.state()
}

#[tauri::command]
pub fn voices_new_session(app: tauri::AppHandle, store: Store<'_>) -> VoicesState {
    store.with(VoiceBook::new_session);
    changed(&app, &store)
}

#[tauri::command]
pub fn voices_correct_line(
    app: tauri::AppHandle,
    store: Store<'_>,
    line_id: String,
    voice_id: Option<i32>,
) -> Result<VoicesState, String> {
    store.with(|b| b.correct(&line_id, voice_id))?;
    Ok(changed(&app, &store))
}

#[tauri::command]
pub fn voices_describe(
    app: tauri::AppHandle,
    store: Store<'_>,
    voice_id: i32,
    name: String,
    relation: String,
    notes: String,
    is_me: bool,
) -> Result<VoicesState, String> {
    store.with(|b| b.describe(voice_id, &name, &relation, &notes, is_me))?;
    store.save()?;
    Ok(changed(&app, &store))
}

#[tauri::command]
pub fn voices_answer(
    app: tauri::AppHandle,
    store: Store<'_>,
    voice_id: i32,
    person_id: String,
    yes: bool,
) -> Result<VoicesState, String> {
    store.with(|b| b.answer_suggestion(voice_id, &person_id, yes))?;
    Ok(changed(&app, &store))
}

#[tauri::command]
pub fn voices_remember(
    app: tauri::AppHandle,
    store: Store<'_>,
    voice_id: i32,
    agreed: bool,
) -> Result<VoicesState, String> {
    store.with(|b| b.remember(voice_id, agreed, &chrono::Utc::now().to_rfc3339()))?;
    store.save()?;
    Ok(changed(&app, &store))
}

#[tauri::command]
pub fn people_list(store: Store<'_>) -> Vec<PersonView> {
    store.with(|b| b.people())
}

/// Delete one saved person, or everyone when `person_id` is empty.
#[tauri::command]
pub fn people_forget(
    app: tauri::AppHandle,
    store: Store<'_>,
    person_id: Option<String>,
) -> Result<Vec<PersonView>, String> {
    store.with(|b| match &person_id {
        Some(id) => b.forget(id),
        None => b.forget_everyone(),
    });
    store.save()?;
    changed(&app, &store);
    Ok(store.with(|b| b.people()))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A fake voice: mostly one axis, with `wobble` leaking into another.
    fn print(axis: usize, wobble: f32) -> Option<Vec<f32>> {
        let mut v = vec![0.0; 8];
        v[axis] = 1.0;
        v[7] = wobble;
        Some(v)
    }

    /// Somewhere between two voices.
    fn between(a: usize, b: usize) -> Option<Vec<f32>> {
        let mut v = vec![0.0; 8];
        v[a] = 1.0;
        v[b] = 0.97;
        Some(v)
    }

    fn book() -> VoiceBook {
        VoiceBook::new(Thresholds::default(), Vec::new())
    }

    #[test]
    fn keeps_two_people_apart() {
        let mut b = book();
        assert_eq!(b.hear("1", print(0, 0.1), 3.0).voice_id, Some(1));
        assert_eq!(b.hear("2", print(1, 0.1), 3.0).voice_id, Some(2));
        let again = b.hear("3", print(0, 0.2), 2.0);
        assert_eq!((again.voice_id, again.confidence), (Some(1), Confidence::Sure));
    }

    #[test]
    fn a_tie_is_never_given_a_name() {
        let mut b = book();
        b.hear("1", print(0, 0.0), 3.0);
        b.hear("2", print(1, 0.0), 3.0);
        let line = b.hear("3", between(0, 1), 3.0);
        assert_eq!(line.voice_id, None);
        assert_eq!(line.confidence, Confidence::Unsure);
        assert_eq!(line.maybe_voice_id, Some(1), "still offers the closest one to tap");
    }

    #[test]
    fn a_quick_yeah_never_makes_or_claims_a_voice() {
        let mut b = book();
        assert_eq!(b.hear("1", print(0, 0.0), 0.5).voice_id, None);
        assert!(b.voices().is_empty());
        b.hear("2", print(0, 0.0), 3.0);
        let short = b.hear("3", print(0, 0.0), 0.5);
        assert_eq!((short.voice_id, short.maybe_voice_id), (None, Some(1)));
    }

    #[test]
    fn a_correction_sticks_and_fixes_the_lines_around_it() {
        let mut b = book();
        b.hear("1", print(0, 0.0), 3.0);
        b.hear("2", print(1, 0.0), 3.0);
        // Same odd-sounding voice twice; both land on nobody.
        let mix = between(0, 1);
        assert_eq!(b.hear("3", mix.clone(), 3.0).voice_id, None);
        assert_eq!(b.hear("4", mix, 3.0).voice_id, None);
        let new = b.correct("3", None).unwrap();
        let lines = b.attributions();
        assert_eq!(lines[2].voice_id, Some(new));
        assert!(lines[2].corrected);
        assert_eq!(lines[3].voice_id, Some(new), "the other line follows");
        // Re-judging later never undoes what the user said.
        b.correct("4", Some(2)).unwrap();
        assert_eq!(b.attributions()[2].voice_id, Some(new));
    }

    #[test]
    fn same_name_joins_two_voices() {
        let mut b = book();
        b.hear("1", print(0, 0.0), 3.0);
        b.hear("2", print(1, 0.0), 3.0);
        b.describe(1, "Dana", "sister", "", false).unwrap();
        assert_eq!(b.describe(2, "dana", "", "", false).unwrap(), 1);
        assert_eq!(b.voices().len(), 1);
        assert_eq!(b.voices()[0].relation, "sister");
        assert!(b.attributions().iter().all(|l| l.voice_id == Some(1)));
    }

    #[test]
    fn saving_needs_a_yes_a_name_and_enough_speech() {
        let mut b = book();
        b.hear("1", print(0, 0.0), 3.0);
        assert!(b.remember(1, false, "now").is_err());
        assert!(b.remember(1, true, "now").is_err(), "no name yet");
        b.describe(1, "Dana", "", "", false).unwrap();
        assert!(b.remember(1, true, "now").unwrap_err().contains("hear more"));
        b.hear("2", print(0, 0.1), 4.0);
        b.remember(1, true, "now").unwrap();
        assert_eq!(b.people().len(), 1);
    }

    #[test]
    fn a_saved_person_is_suggested_next_time_and_no_means_no() {
        let mut b = book();
        b.hear("1", print(0, 0.0), 7.0);
        b.describe(1, "Dana", "sister", "hates being managed", false).unwrap();
        b.remember(1, true, "now").unwrap();
        b.new_session();

        b.hear("a", print(1, 0.0), 3.0);
        b.hear("b", print(0, 0.1), 3.0);
        let v = b.voices();
        assert_eq!(v[0].suggested, None);
        let s = v[1].suggested.clone().expect("Dana is offered");
        assert_eq!((s.name.as_str(), v[1].name.clone()), ("Dana", None), "offered, not assumed");

        b.answer_suggestion(2, &s.person_id, false).unwrap();
        b.hear("c", print(0, 0.0), 3.0);
        assert_eq!(b.voices()[1].suggested, None, "never asks again this session");

        b.new_session();
        b.hear("d", print(0, 0.0), 3.0);
        let s = b.voices()[0].suggested.clone().unwrap();
        b.answer_suggestion(1, &s.person_id, true).unwrap();
        assert_eq!(b.voices()[0].notes, "hates being managed");
    }

    #[test]
    fn forgetting_deletes_the_file() {
        let dir = std::env::temp_dir().join(format!("prmptr-voices-{}", uuid::Uuid::new_v4()));
        let path = dir.join("voices.json");
        let store = VoiceStore::default();
        store.open(path.clone());
        let id = store.with(|b| {
            b.hear("1", print(0, 0.0), 7.0);
            b.describe(1, "Dana", "", "", false).unwrap();
            b.remember(1, true, "now").unwrap();
            b.people()[0].id.clone()
        });
        store.save().unwrap();
        assert!(path.exists());
        let again = VoiceStore::default();
        again.open(path.clone());
        assert_eq!(again.with(|b| b.people().len()), 1);
        store.with(|b| b.forget(&id));
        store.save().unwrap();
        assert!(!path.exists());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn prints_from_an_older_model_are_not_matched() {
        let mut old = Person {
            id: "p".into(),
            name: "Dana".into(),
            is_me: false,
            relation: String::new(),
            notes: String::new(),
            model: "speakernet".into(),
            prints: vec![print(0, 0.0).unwrap()],
            agreed_at: "then".into(),
        };
        let mut b = VoiceBook::new(Thresholds::default(), vec![old.clone()]);
        b.hear("1", print(0, 0.0), 3.0);
        assert_eq!(b.voices()[0].suggested, None);
        assert!(!b.people()[0].usable);
        old.model = VOICE_MODEL_ID.into();
        let mut b = VoiceBook::new(Thresholds::default(), vec![old]);
        b.hear("1", print(0, 0.0), 3.0);
        assert!(b.voices()[0].suggested.is_some());
    }
}
