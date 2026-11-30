fn main() {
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
