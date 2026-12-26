// The web app is the whole of the main window: this crate is the frame around it — the window at
// `frontendDist`, links handed to the system browser, a log for a build nobody can debug on the
// machine that made it, and hold to dictate (`dictation.rs`), which needs a window and a key of its
// own outside the page. It also updates itself from the releases (`update.rs`, ADR 0311).
mod dictation;
#[cfg(target_os = "macos")]
mod mac;
mod update;

use tauri::{AppHandle, Manager, RunEvent, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;

/// Brings the main window back, which closing only hides while hold to dictate is on.
fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        // A link in a chat or on a code row opens outside the app: a Tauri webview draws no new
        // window of its own, so `window.open` in the page reaches this plugin instead.
        .plugin(tauri_plugin_opener::init())
        // `gots://` addresses, which the page reads for itself (`lib/desktop.ts`): a server's sign-in
        // ends in the browser and comes back through one (ADR 0324).
        .plugin(tauri_plugin_deep_link::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            let state = dictation::state(app.handle())?;
            app.manage(state);
            dictation::setup(app.handle())?;
            update::start(app.handle())?;
            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |_| show_main(&handle));
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window hides it while hold to dictate is on, as a Mac app does: the key
            // keeps working, and the Dock icon brings the window back.
            if let WindowEvent::CloseRequested { api, .. } = event
                && window.label() == "main"
                && window.state::<dictation::State>().settings.read().enabled
            {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            dictation::dictation_available,
            dictation::dictation_state,
            dictation::dictation_download,
            dictation::dictation_remove,
            dictation::dictation_select,
            dictation::dictation_set_cleanup,
            dictation::dictation_set_smart_switch,
            dictation::dictation_set_smart_engine,
            dictation::dictation_transcribe,
            dictation::dictation_clean,
            dictation::dictation_test_clean,
            dictation::dictation_test_hear,
            dictation::dictation_test_done,
            dictation::hold_settings,
            dictation::hold_set_settings,
            dictation::hold_recording,
            dictation::hold_permissions,
            dictation::hold_request_permission,
            dictation::hold_restart,
            dictation::hold_overlay,
            dictation::hold_card,
            dictation::hold_frames,
            dictation::hold_set_frame,
            dictation::hold_deliver,
            update::update_channel,
            update::set_update_channel,
            update::check_for_update,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Gots");
    app.run(|app, event| {
        #[cfg(target_os = "macos")]
        if let RunEvent::Reopen { .. } = event {
            show_main(app);
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app, event);
    });
}
