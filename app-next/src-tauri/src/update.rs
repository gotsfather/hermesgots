// The Mac app updates itself from the repository's GitHub releases, without the App Store (ADR 0311).
//
// The shell asks the release feed a little after launch and then every few hours. A newer release is
// downloaded and put in place of the bundle on disk while the window stays open, and only then is the
// user asked: restart now, or later, which is the next launch. Nothing here touches the page.
//
// A build made without the updater's public key (a local `tauri build`, a pull request's run before
// the repository has a key) has no `plugins.updater` in its config, so it never asks: the plugin
// would refuse to load without the key, and a shell that cannot check is still a working app.

use std::thread;
use std::time::Duration;

use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_updater::UpdaterExt;

/// Long enough for the window and its first sync to settle before a download competes with them.
const FIRST_CHECK: Duration = Duration::from_secs(30);
/// A Mac that stays open for days still hears of a release the same day.
const EVERY: Duration = Duration::from_secs(6 * 60 * 60);

/// Whether this build was given the updater's config, which carries the key every update is
/// checked against.
fn configured(app: &AppHandle) -> bool {
    app.config().plugins.0.contains_key("updater")
}

/// Starts the checks, once, at boot.
pub fn start(app: &AppHandle) -> tauri::Result<()> {
    if !configured(app) {
        log::info!("no updater config in this build: it does not update itself");
        return Ok(());
    }
    app.plugin(tauri_plugin_dialog::init())?;
    app.plugin(tauri_plugin_updater::Builder::new().build())?;
    let app = app.clone();
    // A thread of its own rather than a task: it sleeps for hours, and the only async call it makes
    // is the check, which it blocks on.
    thread::spawn(move || {
        thread::sleep(FIRST_CHECK);
        loop {
            match tauri::async_runtime::block_on(install(&app)) {
                // Installed: the bundle on disk is the new one, so a later check would only fetch it
                // again. One question, and the next launch is the new version either way.
                Ok(Some(version)) => {
                    ask_to_restart(&app, &version);
                    return;
                }
                Ok(None) => {}
                // Offline, the feed unreachable, a bundle the user can't write: the app keeps working
                // and the next check tries again.
                Err(error) => log::warn!("update check failed: {error}"),
            }
            thread::sleep(EVERY);
        }
    });
    Ok(())
}

/// Checks the feed and installs a newer release; answers its version, or nothing when this one is
/// the newest.
async fn install(app: &AppHandle) -> tauri_plugin_updater::Result<Option<String>> {
    let Some(update) = app.updater()?.check().await? else {
        return Ok(None);
    };
    log::info!("installing Gots {}", update.version);
    update.download_and_install(|_, _| {}, || {}).await?;
    Ok(Some(update.version))
}

fn ask_to_restart(app: &AppHandle, version: &str) {
    let handle = app.clone();
    app.dialog()
        .message(format!("Gots {version} is ready."))
        .title("Update installed")
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Restart".into(),
            "Later".into(),
        ))
        .show(move |restart| {
            if restart {
                handle.restart();
            }
        });
}
