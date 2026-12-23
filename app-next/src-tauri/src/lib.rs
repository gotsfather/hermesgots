// The web app is the whole of the window: this crate is the frame around it — one window at
// `frontendDist`, links handed to the system browser, and a log for a build nobody can debug on the
// machine that made it. On a Mac it also updates itself from the releases (`update.rs`).
#[cfg(desktop)]
mod update;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // The page reads and switches the update channel (Settings › Updates); only a desktop updates.
    #[cfg(desktop)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        update::update_channel,
        update::set_update_channel
    ]);
    builder
        // A link in a chat or on a code row opens outside the app: a Tauri webview draws no new
        // window of its own, so `window.open` in the page reaches this plugin instead.
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            #[cfg(desktop)]
            update::start(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Gots");
}
