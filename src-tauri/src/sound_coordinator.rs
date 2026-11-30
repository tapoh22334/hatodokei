use crate::preset_voice;
use crate::println;

use rodio::source::{SineWave, Source};
use rodio::{OutputStream, OutputStreamHandle, Sink};
use std::time::Duration;

pub struct ExSink {
    volume: u32,
    sink: Sink,
}

#[derive(Clone, Debug, PartialEq)]
pub enum SoundSource {
    Popopopin(),
    Silence(f32),
    VoiceIndex(String, usize),
    /// A sound file the user chose (see sound_files).
    Path(std::path::PathBuf),
}

pub struct PlayInfo {
    pub volume: u32,
    pub sources: Vec<SoundSource>,
}

pub enum SCMessage {
    MasterVolume(u32),
    PlayInfo(PlayInfo),
}

pub struct SoundCoordinator {}

impl SoundCoordinator {
    pub fn activate() -> std::sync::mpsc::SyncSender<SCMessage> {
        use std::sync::mpsc;
        let (tx, rx) = mpsc::sync_channel::<SCMessage>(3);
        let preset_voice = preset_voice::PresetVoice::new();

        // Default Configuration
        let mut master_volume: u32 = 100;

        std::thread::spawn(move || {
            let mut exsinks = Vec::<ExSink>::default();
            // Opened on demand: no audio device at startup must not stop later chimes.
            let mut output: Option<(OutputStream, OutputStreamHandle)> = None;

            while let Ok(message) = rx.recv() {
                // Cleanup playback list
                while let Some(index) = exsinks
                    .iter()
                    .position(|ExSink { volume: _, sink }| sink.empty())
                {
                    exsinks.remove(index);
                    println!("SoundCoordinator: Remove empty sink {:?}", index);
                }

                // Received play request
                match message {
                    SCMessage::PlayInfo(playinfo) => {
                        // Reopen while idle so a device plugged in (or switched) since
                        // the last chime is picked up. The handle is only valid while
                        // its OutputStream is alive, so both are kept together.
                        if exsinks.is_empty() || output.is_none() {
                            match OutputStream::try_default() {
                                Ok(opened) => {
                                    println!("SoundCoordinator: Opened new output stream");
                                    output = Some(opened);
                                }
                                Err(e) => {
                                    println!("SoundCoordinator: Failed to open device {:?}", e)
                                }
                            }
                        }
                        let Some((_, handle)) = &output else {
                            println!("SoundCoordinator: no output device, skipped");
                            continue;
                        };
                        let sink = match Self::_play(&preset_voice, &playinfo.sources, handle) {
                            Ok(sink) => sink,
                            Err(e) => {
                                println!("SoundCoordinator: cannot play {:?}", e);
                                output = None;
                                continue;
                            }
                        };
                        sink.set_volume(Self::to_volume_magnification(
                            master_volume,
                            playinfo.volume,
                        ));

                        exsinks.push(ExSink {
                            volume: playinfo.volume,
                            sink,
                        });

                        println!("SoundCoordinator: playinfo accepted");
                    }

                    // Received volume change request
                    SCMessage::MasterVolume(vol) => {
                        master_volume = vol;
                        for ExSink { volume, sink } in &exsinks {
                            sink.set_volume(Self::to_volume_magnification(master_volume, *volume));
                        }

                        println!("SoundCoordinator: update master volume {:?}", master_volume);
                    }
                }
            }
            println!("SoundCoordinator: all senders dropped, stopping");
        });

        tx
    }

    pub fn play_index(
        tx: &std::sync::mpsc::SyncSender<SCMessage>,
        voice: String,
        index: usize,
        effect: bool,
        volume: u32,
    ) {
        println!(
            "SoundCoordinator: played full set list {:?} {:?} {:?} {:?}",
            voice, index, effect, volume
        );

        let main = crate::sound_files::source_for(&voice, index, crate::sound_files::dir());
        let sources = if effect {
            vec![SoundSource::Popopopin(), SoundSource::Silence(0.75), main]
        } else {
            vec![main]
        };

        let play_info = PlayInfo { volume, sources };
        if let Err(e) = tx.send(SCMessage::PlayInfo(play_info)) {
            println!("SoundCoordinator: player thread is gone {:?}", e);
        }
    }

    pub fn set_master_volume(tx: &std::sync::mpsc::SyncSender<SCMessage>, mv: u32) {
        if let Err(e) = tx.send(SCMessage::MasterVolume(mv)) {
            println!("SoundCoordinator: player thread is gone {:?}", e);
        }
    }

    fn _play(
        preset_voice: &preset_voice::PresetVoice,
        sources: &[SoundSource],
        streamhandle: &OutputStreamHandle,
    ) -> Result<Sink, rodio::PlayError> {
        let mut sink = Sink::try_new(streamhandle)?;

        for source in sources {
            match source {
                SoundSource::Popopopin() => {
                    Self::play_popopopin(&mut sink);
                }
                SoundSource::Silence(sec) => {
                    Self::play_none(&mut sink, *sec);
                }
                SoundSource::VoiceIndex(voice, index) => {
                    Self::play_preset_voice(preset_voice, &mut sink, voice, *index);
                }
                SoundSource::Path(path) => Self::play_file(&mut sink, path),
            };
        }
        Ok(sink)
    }

    fn to_volume_magnification(master_volume: u32, volume: u32) -> f32 {
        (master_volume as f32) / 100. * (volume as f32) / 100.
    }

    fn play_popopopin(sink: &mut Sink) {
        let popopopin = vec![
            SineWave::new(440.0)
                .take_duration(Duration::from_secs_f32(0.25))
                .amplify(0.20),
            SineWave::new(0.)
                .take_duration(Duration::from_secs_f32(0.75))
                .amplify(0.20),
            SineWave::new(440.0)
                .take_duration(Duration::from_secs_f32(0.25))
                .amplify(0.20),
            SineWave::new(0.)
                .take_duration(Duration::from_secs_f32(0.75))
                .amplify(0.20),
            SineWave::new(440.0)
                .take_duration(Duration::from_secs_f32(0.25))
                .amplify(0.20),
            SineWave::new(0.)
                .take_duration(Duration::from_secs_f32(0.75))
                .amplify(0.20),
            SineWave::new(880.0)
                .take_duration(Duration::from_secs_f32(2.))
                .amplify(0.20),
        ];
        for s in popopopin {
            sink.append(s);
        }
    }

    fn play_none(sink: &mut Sink, sec: f32) {
        let sinwave = SineWave::new(0.)
            .take_duration(Duration::from_secs_f32(sec))
            .amplify(0.0);
        sink.append(sinwave);
    }

    fn play_file(sink: &mut Sink, path: &std::path::Path) {
        let decoded = std::fs::File::open(path)
            .map_err(|e| format!("{e:?}"))
            .and_then(|f| {
                rodio::Decoder::new(std::io::BufReader::new(f)).map_err(|e| format!("{e:?}"))
            });
        match decoded {
            Ok(source) => sink.append(source),
            Err(e) => println!("SoundCoordinator: cannot play {path:?}: {e}"),
        }
    }

    fn play_preset_voice(
        preset_voice: &preset_voice::PresetVoice,
        sink: &mut Sink,
        voice: &str,
        index: usize,
    ) {
        let data = preset_voice
            .get_data(preset_voice::Voice::from(voice), index)
            .clone();
        match rodio::Decoder::new(std::io::Cursor::new(data)) {
            Ok(source) => sink.append(source),
            Err(e) => println!("SoundCoordinator: cannot decode {voice} {index}: {e:?}"),
        }
    }
}
