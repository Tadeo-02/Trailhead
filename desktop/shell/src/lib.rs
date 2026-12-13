//! Trailhead's app window.
//!
//! This program doesn't run Trailhead itself: the Node launcher
//! (`desktop/trailhead.js`) keeps the server running in the background and then
//! starts this window with the server's address, for example
//!
//! ```text
//! trailhead http://localhost:4280
//! ```
//!
//! Tauri opens a native window and shows that address in the operating
//! system's own web engine (WebKitGTK on Linux, WebView2 on Windows), so no
//! browser is involved. The code below only adds desktop manners on top:
//! one window at a time, remembered size and position, links to other sites
//! in your normal browser, and downloads saved to your Downloads folder.

use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

/// The address used when the launcher passes none.
pub const DEFAULT_URL: &str = "http://localhost:4280";

/// The window's label: Tauri's name for it, used to find it again later.
const MAIN: &str = "main";

/// Reads the Trailhead address from the first command-line argument.
/// Anything that isn't an http(s) address falls back to [`DEFAULT_URL`].
pub fn server_url(arg: Option<String>) -> Url {
    arg.and_then(|text| Url::parse(&text).ok())
        .filter(|url| matches!(url.scheme(), "http" | "https") && url.host().is_some())
        .unwrap_or_else(|| Url::parse(DEFAULT_URL).expect("DEFAULT_URL is valid"))
}

/// Pages that belong in this window: Trailhead itself and the built-in
/// "isn't running" page. Everything else (other sites, `webcal:` links...)
/// goes to the operating system, which opens your default browser or app.
pub fn stays_in_window(app: &Url, target: &Url) -> bool {
    if target.origin() == app.origin() {
        return true;
    }
    match target.scheme() {
        // The page bundled with the app: tauri://localhost on Linux,
        // http://tauri.localhost on Windows.
        "tauri" | "about" | "data" | "blob" => true,
        "http" | "https" => target.host_str() == Some("tauri.localhost"),
        _ => false,
    }
}

/// True when something answers on the server's port, so the page will load.
pub fn is_reachable(url: &Url) -> bool {
    let (Some(host), Some(port)) = (url.host_str(), url.port_or_known_default()) else {
        return false;
    };
    let Ok(addresses) = (host, port).to_socket_addrs() else {
        return false;
    };
    addresses
        .into_iter()
        .any(|address| TcpStream::connect_timeout(&address, Duration::from_millis(500)).is_ok())
}

/// The bundled page shown when the server is down. It keeps checking and
/// switches to Trailhead once the server answers (see offline/index.html).
fn offline_page(url: &Url) -> WebviewUrl {
    let mut page = String::from("index.html?url=");
    page.extend(url::form_urlencoded::byte_serialize(
        url.as_str().as_bytes(),
    ));
    WebviewUrl::App(page.into())
}

/// Brings the existing window to the front (used when the shortcut is clicked again).
fn focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Hands a link to the operating system (default browser, calendar app...).
fn open_outside(app: &AppHandle, url: &Url) {
    if let Err(error) = app.opener().open_url(url.as_str(), None::<&str>) {
        eprintln!("could not open {url}: {error}");
    }
}

/// Creates the Trailhead window.
fn open_main_window(app: &AppHandle, url: Url) -> tauri::Result<()> {
    let start = if is_reachable(&url) {
        WebviewUrl::External(url.clone())
    } else {
        offline_page(&url)
    };

    // Closures given to the builder may run later, on other threads, so each
    // one gets its own copy of what it needs (`move` + clone).
    let nav_app = app.clone();
    let nav_url = url.clone();
    let popup_app = app.clone();
    let download_app = app.clone();

    WebviewWindowBuilder::new(app, MAIN, start)
        .title("Trailhead")
        .inner_size(1280.0, 860.0)
        .min_inner_size(480.0, 360.0)
        // Called before every page change. Returning false cancels it.
        .on_navigation(move |target| {
            if stays_in_window(&nav_url, target) {
                return true;
            }
            open_outside(&nav_app, target);
            false
        })
        // Called for target="_blank" links and window.open(). Trailhead uses
        // them for external links and for viewing files (PDFs, images), which
        // your browser shows better than a bare web view, so they all go there.
        .on_new_window(move |target, _features| {
            open_outside(&popup_app, &target);
            NewWindowResponse::Deny
        })
        // Keep the window title in step with the page's <title>.
        .on_document_title_changed(|window, title| {
            let _ = window.set_title(&title);
        })
        // "Download" buttons: Tauri saves to your Downloads folder by default
        // (adding " (1)" instead of overwriting); when it's done, show the file.
        .on_download(move |_webview, event| {
            if let DownloadEvent::Finished {
                path: Some(path),
                success: true,
                ..
            } = event
            {
                let _ = download_app.opener().reveal_item_in_dir(path);
            }
            true
        })
        .build()?;
    Ok(())
}

/// Starts the app. Called by main.rs.
pub fn run() {
    let url = server_url(std::env::args().nth(1));

    tauri::Builder::default()
        // Must be the first plugin: if Trailhead's window is already open,
        // this second copy tells the first one to come forward and then exits.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main(app)
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        // `setup` runs once, after Tauri has started and before the event loop.
        .setup(move |app| {
            open_main_window(app.handle(), url)?;
            Ok(())
        })
        // generate_context! reads tauri.conf.json and bundles the offline page
        // and icons into the binary at compile time.
        .run(tauri::generate_context!())
        .expect("error while running Trailhead");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(text: &str) -> Url {
        Url::parse(text).unwrap()
    }

    #[test]
    fn server_url_uses_the_argument() {
        let parsed = server_url(Some("http://localhost:5000".into()));
        assert_eq!(parsed.as_str(), "http://localhost:5000/");
    }

    #[test]
    fn server_url_falls_back_to_the_default() {
        for arg in [
            None,
            Some("not a url".into()),
            Some("file:///etc/passwd".into()),
        ] {
            assert_eq!(server_url(arg).as_str(), "http://localhost:4280/");
        }
    }

    #[test]
    fn trailhead_pages_stay_in_the_window() {
        let app = url("http://localhost:4280");
        assert!(stays_in_window(
            &app,
            &url("http://localhost:4280/projects/3")
        ));
        assert!(stays_in_window(&app, &url("tauri://localhost/index.html")));
        assert!(stays_in_window(
            &app,
            &url("http://tauri.localhost/index.html")
        ));
        assert!(stays_in_window(&app, &url("about:blank")));
    }

    #[test]
    fn other_places_open_outside() {
        let app = url("http://localhost:4280");
        assert!(!stays_in_window(
            &app,
            &url("https://github.com/Tadeo-02/Trailhead")
        ));
        assert!(!stays_in_window(&app, &url("http://localhost:5173/")));
        assert!(!stays_in_window(
            &app,
            &url("webcal://localhost:4280/projects/1/schedule.ics")
        ));
        assert!(!stays_in_window(&app, &url("mailto:someone@example.com")));
    }

    #[test]
    fn reachability_follows_the_port() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        assert!(is_reachable(&url(&format!("http://127.0.0.1:{port}"))));
        drop(listener);
        assert!(!is_reachable(&url(&format!("http://127.0.0.1:{port}"))));
    }

    #[test]
    fn offline_page_carries_the_address() {
        let WebviewUrl::App(path) = offline_page(&url("http://localhost:4280/")) else {
            panic!("expected the bundled page");
        };
        assert_eq!(
            path.to_str().unwrap(),
            "index.html?url=http%3A%2F%2Flocalhost%3A4280%2F"
        );
    }
}
