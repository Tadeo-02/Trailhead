# 0006: Desktop app: a Node host plus a small Tauri window

Status: accepted, 2026-12-13.

## Context

The owner wants Trailhead to feel like a desktop app on Arch Linux and Windows, without shipping a whole browser.

## Decision

`desktop/` (plain Node) runs the built server on `localhost:4280`, a tray icon and the shortcut. `desktop/shell`
is a Tauri 2 (Rust) window, about 5 MB, that shows that URL with the system web engine. Without a built window it
falls back to the browser. `npm run update` works only on `main`: it pulls, installs, backs up, pushes the schema, builds the app and the
window, refreshes the shortcut, and restarts the server if it was running.

## Consequences

- Closing the window frees memory; the server and tray keep running.
- Rust changes must pass `cargo fmt`, `cargo clippy --all-targets -- -D warnings` and `cargo test`.
- Every setup step is written for both Arch Linux and Windows.
