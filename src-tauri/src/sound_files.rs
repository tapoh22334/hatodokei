//! Sound files the user chose for a time slot (#14).
//!
//! A chosen file is copied into the app's data folder, so moving or deleting
//! the original does not silence the chime. A time-table row refers to the
//! copy as `file:<name>` in its `voice` field.

use crate::preset_voice::DEFAULT_VOICE;
use crate::println;
use crate::sound_coordinator::SoundSource;
use std::fs::File;
use std::io::BufReader;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

pub const PREFIX: &str = "file:";
const MAX_BYTES: u64 = 50 * 1024 * 1024;

static DIR: OnceLock<PathBuf> = OnceLock::new();

/// Set once at startup to `<app data>/sounds`.
pub fn set_dir(dir: PathBuf) {
    let _ = DIR.set(dir);
}

pub fn dir() -> Option<&'static Path> {
    DIR.get().map(PathBuf::as_path)
}

/// Checks that `path` is audio rodio can play.
pub fn check_playable(path: &Path) -> Result<(), String> {
    let file = File::open(path).map_err(|e| format!("ファイルを開けませんでした({e})"))?;
    let size = file.metadata().map(|m| m.len()).unwrap_or(0);
    if size > MAX_BYTES {
        return Err("ファイルが大きすぎます(50 MB まで)".into());
    }
    let mut decoder = rodio::Decoder::new(BufReader::new(file)).map_err(|_| {
        "音声ファイルとして読み込めませんでした(対応形式: ogg・mp3・wav・flac)".to_string()
    })?;
    if decoder.next().is_none() {
        return Err("音声が含まれていません".into());
    }
    Ok(())
}

/// Copies a playable file into `dir` and returns the `file:<name>` voice value.
/// An identical file already in `dir` is reused; a different file with the
/// same name gets a numbered name.
pub fn import(src: &Path, dir: &Path) -> Result<String, String> {
    check_playable(src)?;
    std::fs::create_dir_all(dir).map_err(|e| format!("保存先を作れませんでした({e})"))?;

    let name = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("ファイル名を読み取れませんでした")?;
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) => (s, format!(".{e}")),
        None => (name, String::new()),
    };
    let content = std::fs::read(src).map_err(|e| format!("ファイルを読めませんでした({e})"))?;

    for n in 1.. {
        let candidate = if n == 1 {
            name.to_string()
        } else {
            format!("{stem}-{n}{ext}")
        };
        let dest = dir.join(&candidate);
        match std::fs::read(&dest) {
            Ok(existing) if existing == content => return Ok(format!("{PREFIX}{candidate}")),
            Ok(_) => continue,
            Err(_) => {
                std::fs::write(&dest, &content)
                    .map_err(|e| format!("ファイルを保存できませんでした({e})"))?;
                return Ok(format!("{PREFIX}{candidate}"));
            }
        }
    }
    unreachable!()
}

/// Names of the imported files, sorted.
pub fn list(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().is_file())
        .filter_map(|e| e.file_name().into_string().ok())
        .collect();
    names.sort();
    names
}

/// What to play for a row's `voice` at hour `index`. A `file:` voice whose
/// copy is gone falls back to the default voice instead of staying silent.
pub fn source_for(voice: &str, index: usize, dir: Option<&Path>) -> SoundSource {
    let Some(name) = voice.strip_prefix(PREFIX) else {
        return SoundSource::VoiceIndex(voice.to_string(), index);
    };
    // Only plain names inside the sounds folder; never a path from elsewhere.
    let plain = !name.is_empty() && !name.contains(['/', '\\']) && name != "..";
    match dir.map(|d| d.join(name)) {
        Some(path) if plain && path.is_file() => SoundSource::Path(path),
        _ => {
            println!("SoundFiles: {voice} is missing, using {DEFAULT_VOICE}");
            SoundSource::VoiceIndex(DEFAULT_VOICE.to_string(), index)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!(
            "hatodokei-test-{tag}-{}-{:?}",
            std::process::id(),
            std::thread::current().id()
        ));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn sample_ogg(dir: &Path, name: &str) -> PathBuf {
        let p = dir.join(name);
        std::fs::write(&p, include_bytes!("../../resource/ogg/50031-0-0時です.ogg")).unwrap();
        p
    }

    #[test]
    fn imported_file_still_plays_after_the_original_is_deleted() {
        let src_dir = temp_dir("src");
        let sounds = temp_dir("sounds");
        let src = sample_ogg(&src_dir, "chime.ogg");

        let voice = import(&src, &sounds).unwrap();
        std::fs::remove_file(&src).unwrap();

        assert_eq!(voice, "file:chime.ogg");
        assert_eq!(
            source_for(&voice, 9, Some(&sounds)),
            SoundSource::Path(sounds.join("chime.ogg"))
        );
        assert_eq!(list(&sounds), vec!["chime.ogg"]);
    }

    #[test]
    fn a_file_that_is_not_audio_is_refused_with_a_reason_and_not_copied() {
        let src_dir = temp_dir("bad");
        let sounds = temp_dir("bad-sounds");
        let src = src_dir.join("notes.mp3");
        std::fs::write(&src, b"this is not audio").unwrap();

        let err = import(&src, &sounds).unwrap_err();

        assert!(err.contains("読み込めません"), "{err}");
        assert!(list(&sounds).is_empty());
    }

    #[test]
    fn same_name_with_different_content_gets_a_new_name_and_identical_is_reused() {
        let a = temp_dir("a");
        let b = temp_dir("b");
        let sounds = temp_dir("dup-sounds");
        let first = sample_ogg(&a, "chime.ogg");
        let other = b.join("chime.ogg");
        std::fs::write(
            &other,
            include_bytes!("../../resource/ogg/50031-0-1時です.ogg"),
        )
        .unwrap();

        assert_eq!(import(&first, &sounds).unwrap(), "file:chime.ogg");
        assert_eq!(import(&other, &sounds).unwrap(), "file:chime-2.ogg");
        assert_eq!(import(&first, &sounds).unwrap(), "file:chime.ogg");
        assert_eq!(list(&sounds).len(), 2);
    }

    #[test]
    fn a_missing_file_falls_back_to_the_default_voice() {
        let sounds = temp_dir("missing");
        assert_eq!(
            source_for("file:gone.ogg", 7, Some(&sounds)),
            SoundSource::VoiceIndex(DEFAULT_VOICE.to_string(), 7)
        );
    }

    #[test]
    fn a_file_voice_cannot_point_outside_the_sounds_folder() {
        let sounds = temp_dir("escape");
        let outside = sounds.parent().unwrap().join("outside.ogg");
        std::fs::write(&outside, b"x").unwrap();
        assert_eq!(
            source_for("file:../outside.ogg", 7, Some(&sounds)),
            SoundSource::VoiceIndex(DEFAULT_VOICE.to_string(), 7)
        );
        let _ = std::fs::remove_file(outside);
    }

    #[test]
    fn preset_voices_are_untouched() {
        assert_eq!(
            source_for("ずんだもん-ノーマル", 3, None),
            SoundSource::VoiceIndex("ずんだもん-ノーマル".into(), 3)
        );
    }
}
