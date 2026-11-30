use std::fmt::Write;
use std::path::Path;

/// Embeds every bundled voice listed in src/modules/voices.json, the list the
/// settings screen offers. A missing hour file stops the build.
fn generate_preset_voices() {
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
    let list = manifest.join("../src/modules/voices.json");
    let ogg = manifest.join("../resource/ogg");
    println!("cargo:rerun-if-changed={}", list.display());
    println!("cargo:rerun-if-changed={}", ogg.display());

    let voices: Vec<serde_json::Value> =
        serde_json::from_str(&std::fs::read_to_string(&list).expect("read voices.json"))
            .expect("parse voices.json");
    let mut out = String::from("pub(crate) static PRESETS: &[(&str, [&[u8]; 24])] = &[\n");
    for v in &voices {
        let value = v["value"].as_str().expect("voice without value");
        let file = v["file"].as_str().expect("voice without file");
        writeln!(out, "    ({value:?}, [").unwrap();
        for hour in 0..24 {
            let path = ogg.join(format!("{file}-{hour}時です.ogg"));
            let path = path
                .canonicalize()
                .unwrap_or_else(|_| panic!("{value}: missing {}", path.display()));
            writeln!(
                out,
                "        include_bytes!({:?}),",
                path.display().to_string()
            )
            .unwrap();
        }
        writeln!(out, "    ]),").unwrap();
    }
    out.push_str("];\n");
    let dest = Path::new(&std::env::var("OUT_DIR").unwrap()).join("preset_voices.rs");
    std::fs::write(dest, out).expect("write preset_voices.rs");
}

fn main() {
    generate_preset_voices();
    // Only the commands listed here can be invoked from the webview, and only
    // by windows whose capability grants them (see capabilities/default.json).
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "set_master_volume",
            "set_table_row",
            "play",
            "choose_sound_file",
            "list_sound_files",
        ]),
    ))
    .expect("failed to run tauri-build");
}
