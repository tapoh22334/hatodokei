#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::DialogExt;

mod debug;
mod preset_voice;
mod scheduler;
mod sound_coordinator;
mod sound_files;
mod ttelement;

use crate::scheduler::{SMessage, Scheduler};
use crate::sound_coordinator::{SCMessage, SoundCoordinator};

#[tauri::command]
fn set_master_volume(volume: u32, tx: tauri::State<std::sync::mpsc::SyncSender<SCMessage>>) {
    SoundCoordinator::set_master_volume(&tx, volume);
}

#[tauri::command]
fn set_table_row(
    row: ttelement::TTElement,
    tx: tauri::State<std::sync::mpsc::SyncSender<SMessage>>,
) {
    Scheduler::edit(&tx, row);
}

#[tauri::command]
fn play(
    voice: String,
    index: usize,
    effect: bool,
    volume: u32,
    tx: tauri::State<std::sync::mpsc::SyncSender<SCMessage>>,
) {
    SoundCoordinator::play_index(&tx, voice, index, effect, volume);
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Lets the user pick a sound file and imports it. Returns the row's new
/// `voice` value, `None` if the picker was cancelled, or a reason to show.
/// The picker runs here so the webview never needs general file access.
#[tauri::command]
async fn choose_sound_file(app: AppHandle) -> Result<Option<String>, String> {
    let dir = sound_files::dir()
        .ok_or("保存先がありません")?
        .to_path_buf();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("音声ファイル", &["ogg", "mp3", "wav", "flac"])
            .blocking_pick_file()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(picked) = picked else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    sound_files::import(&path, &dir).map(Some)
}

#[tauri::command]
fn list_sound_files() -> Vec<String> {
    sound_files::dir()
        .map(sound_files::list)
        .unwrap_or_default()
}

fn toggle_main_window(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if window.is_visible().unwrap_or(false) {
        let _ = window.hide();
    } else {
        show_main_window(app);
    }
}

fn show_about(app: &AppHandle) {
    let version = app.package_info().version.to_string();
    app.dialog()
        .message(format!("鳩時計時報 v{version}"))
        .title("Hatodokei")
        .show(|_| {});
}

fn show_licenses(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("license") {
        let _ = window.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(app, "license", WebviewUrl::App("/licenses/".into()))
        .title("Licenses")
        .build();
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let about = MenuItem::with_id(app, "About", "About", true, None::<&str>)?;
    let licenses = MenuItem::with_id(app, "Licenses", "Licenses", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "Quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&about, &licenses, &separator, &quit])?;

    TrayIconBuilder::with_id("main")
        .icon(tauri::include_image!("icons/icon.png"))
        .icon_as_template(true)
        .tooltip("鳩時計時報 設定")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "Quit" => app.exit(0),
            "About" => show_about(app),
            "Licenses" => show_licenses(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

fn main() {
    // Start Backend
    let tx_sound_coordinator = sound_coordinator::SoundCoordinator::activate();
    let tx_scheduler = scheduler::Scheduler::activate(tx_sound_coordinator.clone());

    tauri::Builder::default()
        // Must be the first plugin. A second launch (e.g. the user's own startup
        // shortcut plus the autostart entry) exits and shows the running app instead,
        // so the chime never plays twice.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            sound_files::set_dir(app.path().app_data_dir()?.join("sounds"));
            build_tray(app)?;
            // Test hook for screenshots: the window normally starts hidden in the tray.
            if std::env::var_os("HATODOKEI_SHOW_ON_START").is_some() {
                toggle_main_window(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // The settings window lives in the tray: closing or minimising it hides it.
            if window.label() != "main" {
                return;
            }
            match event {
                WindowEvent::Resized(size) if size.width == 0 && size.height == 0 => {
                    let _ = window.hide();
                }
                WindowEvent::CloseRequested { api, .. } => {
                    let _ = window.hide();
                    api.prevent_close();
                }
                _ => {}
            }
        })
        .manage(tx_scheduler)
        .manage(tx_sound_coordinator)
        .invoke_handler(tauri::generate_handler![
            set_master_volume,
            set_table_row,
            play,
            choose_sound_file,
            list_sound_files,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
