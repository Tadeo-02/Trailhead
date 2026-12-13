# Trailhead's app window (Tauri)

This folder is a small native program, written in Rust with [Tauri 2](https://v2.tauri.app). It opens a window and shows the Trailhead server in it, using the web engine the operating system already has:

- **Linux:** WebKitGTK (the engine behind GNOME Web, related to Safari's)
- **Windows:** WebView2 (Edge's engine, built into Windows 10 and 11)

No browser is involved, and since the engine isn't bundled the program is only about 5 MB. Electron, the better-known alternative, ships a whole copy of Chromium with every app (around 150 MB).

Setup and the Rust install steps are in the main [README](../../README.md#app-window). This file explains how it works, for learning.

## How it fits with the rest

```text
 app launcher / tray "Open Trailhead"
        │
        ▼
 node desktop/trailhead.js open          (Node)
        │ 1. starts the background host if needed:
        │      server (build/index.js on localhost:4280) + tray icon
        │ 2. starts the window:
        ▼
 desktop/shell/target/release/trailhead http://localhost:4280     (Rust + Tauri)
        └── a native window showing that address
```

The window is only a viewer. The server and the tray keep living in the Node host, so closing the window frees all of its memory while Trailhead stays one click away. We could have moved the tray into Tauri too, but then the Rust program would have to stay running all the time and take over starting the server, which the Node host already does well (and `npm run update` would replace the program that is running the update).

If the window isn't built, `desktop/window.js` falls back to a browser, so nothing breaks while Rust isn't installed.

## The files

| File                        | What it is                                                                                                                                                                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cargo.toml`                | The Rust equivalent of `package.json`: the program's name, its dependencies (Rust calls packages _crates_, from [crates.io](https://crates.io)) and build settings.                                                                                                           |
| `Cargo.lock`                | Like `package-lock.json`: the exact versions in use. Committed, so every build gets the same ones.                                                                                                                                                                            |
| `build.rs`                  | A _build script_: Cargo compiles and runs it before compiling the program. Here it lets Tauri read `tauri.conf.json` and, on Windows, embed the icon into the `.exe`.                                                                                                         |
| `tauri.conf.json`           | Tauri's settings: the app's name, its `identifier` (a unique reverse-domain name; WebKit keeps the window's cookies and storage in `~/.local/share/<identifier>`), the icons, and `frontendDist`, the folder of pages built into the program (just the "isn't running" page). |
| `capabilities/default.json` | Tauri's permission system: which native features (files, shell, notifications...) the page may call from JavaScript. Trailhead's page gets none: it's an ordinary web page that can't reach your computer.                                                                    |
| `src/main.rs`               | Where the program starts. It only calls `run()` from `lib.rs`.                                                                                                                                                                                                                |
| `src/lib.rs`                | All the code, about 150 lines, with comments throughout. Start reading here.                                                                                                                                                                                                  |
| `offline/index.html`        | Shown when the server doesn't answer. It retries every 2 seconds and switches to Trailhead once it does.                                                                                                                                                                      |
| `target/` (not committed)   | Cargo's build output. The finished program is `target/release/trailhead` (`trailhead.exe` on Windows).                                                                                                                                                                        |
| `gen/` (not committed)      | JSON schemas Tauri generates for editor autocompletion in the config files.                                                                                                                                                                                                   |

## What the code does

`run()` in `src/lib.rs` builds the app from a `tauri::Builder`, adds three official plugins, and opens one window:

- **`tauri-plugin-single-instance`**: if you click the shortcut while the window is open, the new copy tells the running one to come to the front, then quits.
- **`tauri-plugin-window-state`**: saves the window's size, position and maximized state when it closes and restores them next time.
- **`tauri-plugin-opener`**: hands links to the operating system, which opens them in your default browser (or calendar app, for `webcal:` links).

The window is made with `WebviewWindowBuilder`, which takes a few _handlers_, functions Tauri calls when something happens:

- `on_navigation`: before every page change. Trailhead pages stay; anything else goes to your browser (`stays_in_window` decides).
- `on_new_window`: for `target="_blank"` links. They open in your browser too: web views have no tabs, and your browser shows PDFs and images better.
- `on_document_title_changed`: keeps the window title in step with the page (_Home · Trailhead_).
- `on_download`: saves downloads to your Downloads folder and shows the file when done.

## Rust in this code, briefly

If you know TypeScript, most of it reads naturally. The parts that are new:

- **`Option<T>` and `Result<T, E>`** replace `null` and exceptions. A value that might be missing is `Some(x)` or `None`; an operation that can fail returns `Ok(x)` or `Err(e)`. The compiler makes you handle both.
- **`?`** at the end of a call means "if this failed, return the error from this function now", like an `await` that rethrows.
- **`let Some(x) = ... else { return false; };`** unpacks a value or leaves early.
- **`match`** is a `switch` that must cover every case.
- **Ownership:** each value has one owner. Closures passed to Tauri may run later on another thread, so they take their own copy with `move` and `.clone()` (see `open_main_window`).
- **`&`** passes a value by reference (borrowing it) instead of handing it over.
- **`let _ = window.set_focus();`** deliberately ignores a `Result` when failing doesn't matter.
- **`#[cfg(test)]`** marks code compiled only for `cargo test`. Tests sit in the same file, in `mod tests`.

## Commands

Run these in this folder (`desktop/shell`):

```sh
cargo build --release          # what npm run desktop:window does: builds target/release/trailhead
cargo run -- http://localhost:5173   # quick debug build, pointed at `npm run dev`
cargo test                     # the unit tests at the bottom of src/lib.rs
cargo fmt                      # format the code (like Prettier)
cargo clippy                   # Rust's linter (like ESLint)
```

A debug build (`cargo run`) compiles faster and prints errors to the terminal, so it's the one to use while experimenting. Release builds are optimized for size, which takes longer.

CI runs `cargo fmt --check`, `cargo clippy` and `cargo test` whenever this folder changes (`.github/workflows/app-window.yml`).

## Ideas to try next

Small, self-contained ways to learn more Tauri:

- A native notification when something lands in Hey! (`tauri-plugin-notification`).
- A global keyboard shortcut that brings the window forward (`tauri-plugin-global-shortcut`).
- An app menu with "Open in browser" and "Reload".
- Zoom with Ctrl + / Ctrl − (`WebviewWindowBuilder::zoom_hotkeys_enabled`).

## Troubleshooting

- **Blank or flickering window on Linux.** Some GPU drivers (often NVIDIA on Wayland) don't get along with WebKitGTK's renderer. Add `WEBKIT_DISABLE_DMABUF_RENDERER=1` to Trailhead's `.env`; the launcher passes `WEBKIT_*` lines on to the window.
- **The build fails on Linux with a missing `webkit2gtk-4.1` or `javascriptcoregtk`.** The system libraries aren't installed; see the pacman line in the main README.
- **The build fails on Windows with `link.exe not found`.** The C++ Build Tools are missing, or Rust uses the GNU toolchain: run `rustup default stable-msvc`.
- **Still opens in a browser.** Check `npm run desktop:window` finished, and that `.env` doesn't set `TRAILHEAD_WINDOW=browser`.
