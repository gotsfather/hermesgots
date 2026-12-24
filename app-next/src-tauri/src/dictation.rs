//! Hold to dictate and the Mac's own models, as commands the page calls and events the overlay hears.
//!
//! The engine (`gots-dictation`) hears and tidies; this file wires it to the app: the model card in
//! Settings, the composer's mic, the hold key, the overlay window at the bottom of the screen and the
//! clipboard. The overlay is a page of its own (`hold.html`) in a window that never takes focus: the
//! key's start and stop reach it as events, it records and shows the take, and it hands the finished
//! words back to `hold_deliver`, which copies them and pastes them into the app in front.

use std::path::PathBuf;
use std::sync::Arc;

use base64::Engine as _;
use gots_dictation::hold::Action;
use gots_dictation::settings::{HoldSettings, SettingsFile};
use gots_dictation::{Cleaned, Dictation, ModelsState};
use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, Runtime, WebviewUrl, WebviewWindowBuilder,
};

pub const OVERLAY: &str = "hold";
/// The overlay's size in points: room for the Dune view, which the compact bar sits at the foot of.
/// The page is laid out at 640 × 240 and drawn at `OVERLAY_ZOOM`, so the window is that much smaller.
const OVERLAY_ZOOM: f64 = 0.75;
const OVERLAY_WIDTH: f64 = 640.0 * OVERLAY_ZOOM;
const OVERLAY_HEIGHT: f64 = 240.0 * OVERLAY_ZOOM;

pub struct State {
    pub dictation: Arc<Dictation>,
    pub settings: SettingsFile,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HoldEvent {
    action: &'static str,
    settings: HoldSettings,
    /// On a start, the app the words would be pasted into; none where they'd stay on the clipboard.
    target: Option<Target>,
}

/// The app a take's words would be pasted into: its name and its icon as a PNG data URL.
#[derive(Clone, Serialize)]
pub struct Target {
    pub name: String,
    pub icon: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Availability {
    available: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    problem: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Delivered {
    copied: bool,
    pasted: bool,
}

#[derive(Serialize)]
pub struct Heard {
    text: String,
}

fn total_memory() -> u64 {
    std::process::Command::new("sysctl")
        .args(["-n", "hw.memsize"])
        .output()
        .ok()
        .and_then(|out| String::from_utf8(out.stdout).ok())
        .and_then(|text| text.trim().parse().ok())
        .unwrap_or(0)
}

/// Where `libLiteRt` and its Metal accelerator are: the bundle's Frameworks, or `src-tauri/lib` (or
/// `GOTS_LITERT_DIR`) while developing.
fn runtime_dir<R: Runtime>(app: &AppHandle<R>) -> PathBuf {
    if let Some(dir) = std::env::var_os("GOTS_LITERT_DIR") {
        return PathBuf::from(dir);
    }
    if cfg!(debug_assertions) {
        return PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("lib");
    }
    app.path()
        .resource_dir()
        .map(|resources| resources.join("../Frameworks"))
        .unwrap_or_else(|_| PathBuf::from("."))
}

pub fn state<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<State> {
    let data = app.path().app_data_dir()?;
    let config = app.path().app_config_dir()?;
    let dictation = Dictation::new(data.join("models"), runtime_dir(app), total_memory());
    // Apple Speech's helper is the `gots-speech` sidecar, which Tauri puts beside the app's own
    // binary in a bundle and in a development build alike.
    #[cfg(target_os = "macos")]
    let dictation = match std::env::current_exe() {
        Ok(exe) => dictation.with_apple(
            exe.with_file_name("gots-speech"),
            std::env::temp_dir().join("gots-speech"),
        ),
        Err(_) => dictation,
    };
    Ok(State {
        dictation: Arc::new(dictation),
        settings: SettingsFile::new(config.join("hold.json")),
    })
}

/// Makes the overlay window, hidden, and starts listening for the key when hold to dictate is on.
pub fn setup<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, OVERLAY, WebviewUrl::App("hold.html".into()))
        .title("Gots dictation")
        .inner_size(OVERLAY_WIDTH, OVERLAY_HEIGHT)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build()?
        .set_zoom(OVERLAY_ZOOM)?;
    let settings = app.state::<State>().settings.read();
    #[cfg(target_os = "macos")]
    {
        let handle = app.clone();
        crate::mac::listen(move |action| on_action(&handle, action));
        crate::mac::set_key(listened(&settings));
    }
    #[cfg(not(target_os = "macos"))]
    let _ = settings;
    Ok(())
}

/// The key moved: the overlay is shown before it is told to start, so its first frames are drawn.
fn on_action<R: Runtime>(app: &AppHandle<R>, action: Action) {
    let settings = app.state::<State>().settings.read();
    // Asked before the overlay shows, though it never takes focus, so the answer is the app the
    // person was typing in.
    #[cfg(target_os = "macos")]
    let target = matches!(action, Action::Start)
        .then(crate::mac::target)
        .flatten();
    #[cfg(not(target_os = "macos"))]
    let target: Option<Target> = None;
    let name = match action {
        Action::Start => {
            if let Err(error) = show_overlay(app, true) {
                log::warn!("couldn't show the dictation overlay: {error}");
            }
            "start"
        }
        Action::Stop => "stop",
        Action::Cancel => "cancel",
    };
    let _ = app.emit_to(
        OVERLAY,
        "hold://action",
        HoldEvent {
            action: name,
            settings,
            target,
        },
    );
}

/// Shows the overlay at the bottom centre of the screen the pointer is on, or hides it; never focused.
fn show_overlay<R: Runtime>(app: &AppHandle<R>, visible: bool) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window(OVERLAY) else {
        return Ok(());
    };
    if visible {
        let pointer = app.cursor_position().ok();
        let monitor = match pointer {
            Some(at) => app.monitor_from_point(at.x, at.y)?,
            None => None,
        }
        .or(app.primary_monitor()?);
        if let Some(monitor) = monitor {
            let scale = monitor.scale_factor();
            let area = monitor.work_area();
            let width = (OVERLAY_WIDTH * scale) as i32;
            let height = (OVERLAY_HEIGHT * scale) as i32;
            let x = area.position.x + (area.size.width as i32 - width) / 2;
            // The window sits on the Dock's edge; the page's own 12px padding is the gap, and
            // room for the card's shadow.
            let y = area.position.y + area.size.height as i32 - height;
            window.set_position(PhysicalPosition::new(x, y))?;
        }
    }
    #[cfg(target_os = "macos")]
    {
        let ns_window = window.ns_window()? as usize;
        app.run_on_main_thread(move || {
            crate::mac::float(ns_window as *mut std::ffi::c_void, visible)
        })?;
    }
    #[cfg(not(target_os = "macos"))]
    if visible {
        window.show()?;
    } else {
        window.hide()?;
    }
    Ok(())
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn dictation_available(state: tauri::State<'_, State>) -> Availability {
    let problem = state.dictation.problem();
    Availability {
        available: state.dictation.available(),
        problem,
    }
}

#[tauri::command]
pub fn dictation_state(state: tauri::State<'_, State>) -> ModelsState {
    state.dictation.store.state()
}

/// Downloads a model, answering once it is verified or with why it failed. The page polls
/// `dictation_state` for the percent meanwhile.
#[tauri::command]
pub async fn dictation_download(
    state: tauri::State<'_, State>,
    model: String,
) -> Result<(), String> {
    let dictation = state.dictation.clone();
    blocking(move || dictation.store.download(&model, |_| {})).await
}

#[tauri::command]
pub fn dictation_remove(state: tauri::State<'_, State>, model: String) -> Result<(), String> {
    if model == gots_dictation::catalogue::SMART_ID
        || state
            .dictation
            .store
            .selected()
            .is_some_and(|one| one.id == model)
    {
        state.dictation.release();
    }
    state.dictation.store.remove(&model)
}

#[tauri::command]
pub fn dictation_select(state: tauri::State<'_, State>, model: String) -> Result<(), String> {
    state.dictation.store.select(&model)
}

#[tauri::command]
pub fn dictation_set_cleanup(state: tauri::State<'_, State>, mode: String) -> Result<(), String> {
    state.dictation.store.set_cleanup(&mode)
}

/// Developer › Dictation › Smart Cleanup, which the page owns and this side obeys.
#[tauri::command]
pub fn dictation_set_smart_switch(state: tauri::State<'_, State>, on: bool) -> Result<(), String> {
    state.dictation.store.set_smart_switch(on)
}

/// Hears one piece: `wav` is base64 of a 16 kHz mono 16-bit WAV.
#[tauri::command]
pub async fn dictation_transcribe(
    state: tauri::State<'_, State>,
    wav: String,
) -> Result<Heard, String> {
    let dictation = state.dictation.clone();
    blocking(move || {
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(wav.trim())
            .map_err(|error| error.to_string())?;
        dictation.transcribe_wav(&bytes).map(|text| Heard { text })
    })
    .await
}

#[tauri::command]
pub async fn dictation_clean(
    state: tauri::State<'_, State>,
    text: String,
) -> Result<Cleaned, String> {
    let dictation = state.dictation.clone();
    blocking(move || Ok(dictation.clean(&text))).await
}

#[tauri::command]
pub fn hold_settings(state: tauri::State<'_, State>) -> HoldSettings {
    state.settings.read()
}

#[tauri::command]
pub fn hold_set_settings(
    state: tauri::State<'_, State>,
    settings: HoldSettings,
) -> Result<(), String> {
    settings.key.combo()?;
    state.settings.write(&settings)?;
    #[cfg(target_os = "macos")]
    crate::mac::set_key(listened(&settings));
    if !settings.enabled {
        state.dictation.release();
    }
    Ok(())
}

/// What the tap listens for: the saved shortcut while hold to dictate is on.
#[cfg(target_os = "macos")]
fn listened(settings: &HoldSettings) -> Option<gots_dictation::hold::Combo> {
    settings
        .enabled
        .then(|| settings.key.combo().ok())
        .flatten()
}

/// While Settings records a new shortcut, the old one starts nothing, so pressing it to replace it
/// doesn't open the overlay.
#[tauri::command]
pub fn hold_recording(state: tauri::State<'_, State>, recording: bool) {
    #[cfg(target_os = "macos")]
    crate::mac::set_key(if recording {
        None
    } else {
        listened(&state.settings.read())
    });
    #[cfg(not(target_os = "macos"))]
    let _ = (state, recording);
}

#[tauri::command]
pub fn hold_permissions() -> serde_json::Value {
    #[cfg(target_os = "macos")]
    return serde_json::to_value(crate::mac::permissions()).unwrap_or_default();
    #[cfg(not(target_os = "macos"))]
    serde_json::json!({ "accessibility": false, "inputMonitoring": false })
}

#[tauri::command]
pub fn hold_request_permission(which: String) {
    #[cfg(target_os = "macos")]
    crate::mac::request(&which);
    #[cfg(not(target_os = "macos"))]
    let _ = which;
}

/// Quits and opens Gots again, for an Input Monitoring grant macOS only hands a new launch.
#[tauri::command]
pub fn hold_restart<R: Runtime>(app: AppHandle<R>) {
    app.restart();
}

#[tauri::command]
pub fn hold_overlay<R: Runtime>(app: AppHandle<R>, visible: bool) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    if !visible {
        crate::mac::take_over();
    }
    show_overlay(&app, visible).map_err(|error| error.to_string())
}

/// Copies a finished take's words, then pastes them into the app in front when something there has
/// focus and Accessibility is allowed; otherwise they stay on the clipboard.
#[tauri::command]
pub async fn hold_deliver<R: Runtime>(
    app: AppHandle<R>,
    text: String,
) -> Result<Delivered, String> {
    if text.trim().is_empty() {
        return Ok(Delivered {
            copied: false,
            pasted: false,
        });
    }
    #[cfg(target_os = "macos")]
    {
        let (send, receive) = std::sync::mpsc::channel();
        app.run_on_main_thread(move || {
            let _ = send.send(crate::mac::copy(&text));
        })
        .map_err(|error| error.to_string())?;
        let copied = blocking(move || receive.recv().map_err(|error| error.to_string())).await?;
        if !copied {
            return Ok(Delivered {
                copied,
                pasted: false,
            });
        }
        // The pasteboard is read by the app that pastes, a moment after it changes.
        let pasted = blocking(|| {
            std::thread::sleep(std::time::Duration::from_millis(40));
            Ok(crate::mac::paste_if_focused())
        })
        .await?;
        Ok(Delivered { copied, pasted })
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        Ok(Delivered {
            copied: false,
            pasted: false,
        })
    }
}
