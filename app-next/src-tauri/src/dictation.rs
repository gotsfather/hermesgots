//! Hold to dictate and the Mac's own models, as commands the page calls and events the overlay hears.
//!
//! The engine (`gots-dictation`) hears and tidies; this file wires it to the app: the model card in
//! Settings, the composer's mic, the hold key, the overlay window at the bottom of the screen and the
//! clipboard. The overlay is a page of its own (`hold.html`) in a window that never takes focus: the
//! key's start and stop reach it as events, it records and shows the take, and it hands the finished
//! words back to `hold_deliver`, which copies them and pastes them into the app in front.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use base64::Engine as _;
use gots_dictation::hold::Action;
use gots_dictation::overlay::{MAX_ZOOM, MIN_ZOOM};
use gots_dictation::settings::{HoldSettings, SettingsFile};
use gots_dictation::{Cleaned, Dictation, ModelsState};
use serde::Serialize;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Runtime, WebviewUrl,
    WebviewWindowBuilder,
};

pub const OVERLAY: &str = "hold";
/// The overlay page's size in CSS pixels: room for the Dune view, which the compact bar sits at the
/// foot of. It is drawn at a zoom, so the window is the page times the zoom, in points.
const PAGE_WIDTH: f64 = 640.0;
const PAGE_HEIGHT: f64 = 240.0;
/// The zoom an overlay starts at, before it is resized by a corner.
const START_ZOOM: f64 = 0.375;
/// The gap between the overlay's card and the Dock where it starts, in points.
const DOCK_GAP: f64 = 12.0;
/// The page's own inset around the card, in CSS pixels (`p-4` in `hold-overlay-view.tsx`).
const PAGE_INSET: f64 = 16.0;

pub struct State {
    pub dictation: Arc<Dictation>,
    pub settings: SettingsFile,
    pub overlay: Mutex<Overlay>,
    overlay_file: PathBuf,
}

/// Where the person left the overlay and the zoom they gave it; no place until it is first dragged.
#[derive(Debug, Clone, Copy, Serialize, serde::Deserialize)]
pub struct Placement {
    #[serde(default)]
    pub x: Option<f64>,
    #[serde(default)]
    pub y: Option<f64>,
    pub zoom: f64,
}

/// The overlay as it stands: its placement, its window's top left while it shows, and where the page
/// says its card is, in CSS pixels, so a press can be told to be on it.
#[derive(Debug, Clone, Copy)]
pub struct Overlay {
    pub placement: Placement,
    origin: Option<LogicalPosition<f64>>,
    card: Option<(f64, f64, f64, f64)>,
    /// The origin and zoom a drag started from.
    start: Option<(LogicalPosition<f64>, f64)>,
}

impl Overlay {
    fn size(&self) -> LogicalSize<f64> {
        LogicalSize::new(
            PAGE_WIDTH * self.placement.zoom,
            PAGE_HEIGHT * self.placement.zoom,
        )
    }

    /// The card on screen, for the tap.
    #[cfg(target_os = "macos")]
    fn on_screen(&self) -> Option<crate::mac::Card> {
        let (origin, (x, y, width, height)) = (self.origin?, self.card?);
        let zoom = self.placement.zoom;
        Some(crate::mac::Card {
            x: origin.x + x * zoom,
            y: origin.y + y * zoom,
            width: width * zoom,
            height: height * zoom,
        })
    }
}

fn read_placement(path: &PathBuf) -> Placement {
    std::fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Placement>(&bytes).ok())
        .map(|placement| Placement {
            zoom: placement.zoom.clamp(MIN_ZOOM, MAX_ZOOM),
            ..placement
        })
        .unwrap_or(Placement {
            x: None,
            y: None,
            zoom: START_ZOOM,
        })
}

fn write_placement(path: &PathBuf, placement: &Placement) {
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(bytes) = serde_json::to_vec(placement)
        && let Err(error) = std::fs::write(path, bytes)
    {
        log::warn!("couldn't keep the overlay's place: {error}");
    }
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
    let overlay_file = config.join("hold-overlay.json");
    Ok(State {
        dictation: Arc::new(dictation),
        settings: SettingsFile::new(config.join("hold.json")),
        overlay: Mutex::new(Overlay {
            placement: read_placement(&overlay_file),
            origin: None,
            card: None,
            start: None,
        }),
        overlay_file,
    })
}

/// Makes the overlay window, hidden, and starts listening for the key when hold to dictate is on.
pub fn setup<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let overlay = *app.state::<State>().overlay.lock().unwrap();
    let size = overlay.size();
    WebviewWindowBuilder::new(app, OVERLAY, WebviewUrl::App("hold.html".into()))
        .title("Gots dictation")
        .inner_size(size.width, size.height)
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
        .set_zoom(overlay.placement.zoom)?;
    let settings = app.state::<State>().settings.read();
    // On from the last launch: the model is loaded now, not at the first take.
    let dictation = app.state::<State>().dictation.clone();
    dictation.set_standby(settings.keeps_model());
    refill(&dictation);
    #[cfg(target_os = "macos")]
    {
        let handle = app.clone();
        let dragging = app.clone();
        crate::mac::listen(
            move |action| on_action(&handle, action),
            move |dragged| on_drag(&dragging, dragged),
        );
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

/// A card dragged or resized from a corner: the window follows the pointer, or grows and shrinks
/// about its bottom centre; letting go keeps where it is and its size for the next take.
#[cfg(target_os = "macos")]
fn on_drag<R: Runtime>(app: &AppHandle<R>, dragged: crate::mac::Dragged) {
    let Some(window) = app.get_webview_window(OVERLAY) else {
        return;
    };
    let state = app.state::<State>();
    // The window is moved with the lock let go: a sync command (`hold_card`) runs on the main
    // thread, which the window's own calls may wait on.
    let mut guard = state.overlay.lock().unwrap();
    let overlay = &mut *guard;
    let Some(origin) = overlay.origin else {
        return;
    };
    let mut resized = None;
    let (from, from_zoom) = *overlay
        .start
        .get_or_insert((origin, overlay.placement.zoom));
    match dragged.drag {
        crate::mac::Drag::Move => {
            overlay.origin = Some(LogicalPosition::new(
                from.x + dragged.dx,
                from.y + dragged.dy,
            ));
        }
        crate::mac::Drag::Resize { side, rise } => {
            let (x, y, width, height) = overlay.card.unwrap_or((
                PAGE_INSET,
                PAGE_INSET,
                PAGE_WIDTH - 2.0 * PAGE_INSET,
                PAGE_HEIGHT - 2.0 * PAGE_INSET,
            ));
            let card = gots_dictation::overlay::Card {
                x,
                y,
                width,
                height,
            };
            let zoom = gots_dictation::overlay::zoom_after(
                from_zoom,
                width * from_zoom,
                height * from_zoom,
                (side, rise),
                dragged.dx,
                dragged.dy,
            );
            // The card's own bottom centre holds still, not the window's, which sits under the
            // page's inset.
            let (x, y) =
                gots_dictation::overlay::origin_after((from.x, from.y), from_zoom, card, zoom);
            overlay.placement.zoom = zoom;
            overlay.origin = Some(LogicalPosition::new(x, y));
            resized = Some((overlay.size(), zoom));
        }
    }
    let origin = overlay.origin.unwrap_or(origin);
    crate::mac::set_card(overlay.on_screen());
    let kept = dragged.done.then(|| {
        overlay.start = None;
        overlay.placement.x = Some(origin.x);
        overlay.placement.y = Some(origin.y);
        overlay.placement
    });
    drop(guard);
    if let Some((size, zoom)) = resized {
        let _ = window.set_size(size);
        let _ = window.set_zoom(zoom);
    }
    let _ = window.set_position(origin);
    if let Some(placement) = kept {
        write_placement(&state.overlay_file, &placement);
    }
}

/// Shows the overlay where it was left, or at the bottom centre of the screen the pointer is on, or
/// hides it; never focused.
fn show_overlay<R: Runtime>(app: &AppHandle<R>, visible: bool) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window(OVERLAY) else {
        return Ok(());
    };
    let state = app.state::<State>();
    if visible {
        // Read and written in two short holds: the monitor and window calls between them wait on
        // the main thread, where a sync command like `hold_card` would be waiting on this lock.
        let placement = state.overlay.lock().unwrap().placement;
        let size = LogicalSize::new(PAGE_WIDTH * placement.zoom, PAGE_HEIGHT * placement.zoom);
        let saved = match (placement.x, placement.y) {
            (Some(x), Some(y)) => Some(LogicalPosition::new(x, y)),
            _ => None,
        };
        // A place on a screen that is gone is forgotten for the bottom centre of this one.
        let saved = match saved {
            Some(at) => {
                let monitors = app.available_monitors()?;
                monitors
                    .iter()
                    .any(|monitor| {
                        let scale = monitor.scale_factor();
                        let area = monitor.work_area();
                        let (x, y) = (
                            area.position.x as f64 / scale,
                            area.position.y as f64 / scale,
                        );
                        let (w, h) = (
                            area.size.width as f64 / scale,
                            area.size.height as f64 / scale,
                        );
                        let (cx, cy) = (at.x + size.width / 2.0, at.y + size.height / 2.0);
                        cx >= x && cx <= x + w && cy >= y && cy <= y + h
                    })
                    .then_some(at)
            }
            None => None,
        };
        let origin = match saved {
            Some(at) => Some(at),
            None => {
                let pointer = app.cursor_position().ok();
                let monitor = match pointer {
                    Some(at) => app.monitor_from_point(at.x, at.y)?,
                    None => None,
                }
                .or(app.primary_monitor()?);
                monitor.map(|monitor| {
                    let scale = monitor.scale_factor();
                    let area = monitor.work_area();
                    let left = area.position.x as f64 / scale;
                    let top = area.position.y as f64 / scale;
                    let width = area.size.width as f64 / scale;
                    let height = area.size.height as f64 / scale;
                    // The page's own inset is part of the gap above the Dock.
                    let lift = (DOCK_GAP - PAGE_INSET * placement.zoom).max(0.0);
                    LogicalPosition::new(
                        left + (width - size.width) / 2.0,
                        top + height - size.height - lift,
                    )
                })
            }
        };
        if let Some(origin) = origin {
            window.set_size(size)?;
            window.set_position(origin)?;
        }
        let mut overlay = state.overlay.lock().unwrap();
        overlay.origin = origin;
        #[cfg(target_os = "macos")]
        crate::mac::set_card(overlay.on_screen());
    } else {
        let mut overlay = state.overlay.lock().unwrap();
        overlay.origin = None;
        overlay.start = None;
        #[cfg(target_os = "macos")]
        crate::mac::set_card(None);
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

/// Loads the chosen model, or lets it go, on a thread of its own, as `Dictation::settle` decides.
fn settle(dictation: &Arc<Dictation>) {
    let dictation = dictation.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if let Err(error) = dictation.settle() {
            log::warn!("couldn't load the transcription model ahead of a take: {error}");
        }
    });
}

/// After a change of model or a cleanup: on standby the chosen model is loaded again, and with
/// dictation off the composer's takes keep whatever they loaded.
fn refill(dictation: &Arc<Dictation>) {
    if dictation.on_standby() {
        settle(dictation);
    }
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

/// Off the main thread, since releasing a model waits for one still loading.
#[tauri::command]
pub async fn dictation_remove(state: tauri::State<'_, State>, model: String) -> Result<(), String> {
    let dictation = state.dictation.clone();
    blocking(move || {
        if model == gots_dictation::catalogue::SMART_ID
            || dictation
                .store
                .selected()
                .is_some_and(|one| one.id == model)
        {
            dictation.release();
        }
        let removed = dictation.store.remove(&model);
        refill(&dictation);
        removed
    })
    .await
}

#[tauri::command]
pub fn dictation_select(state: tauri::State<'_, State>, model: String) -> Result<(), String> {
    state.dictation.store.select(&model)?;
    refill(&state.dictation);
    Ok(())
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
    blocking(move || {
        let cleaned = dictation.clean(&text);
        // Smart took the transcription model's place; the next take finds it back.
        refill(&dictation);
        Ok(cleaned)
    })
    .await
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
    state.dictation.set_standby(settings.keeps_model());
    settle(&state.dictation);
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

/// Where the page drew its card, in CSS pixels from the overlay's top left, so a press on it drags it.
#[tauri::command]
pub fn hold_card(state: tauri::State<'_, State>, x: f64, y: f64, width: f64, height: f64) {
    let mut overlay = state.overlay.lock().unwrap();
    overlay.card = (width > 0.0 && height > 0.0).then_some((x, y, width, height));
    #[cfg(target_os = "macos")]
    if overlay.origin.is_some() {
        crate::mac::set_card(overlay.on_screen());
    }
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
