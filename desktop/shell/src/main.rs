// The program's entry point. All the real code is in lib.rs (so tests can use it).

// On Windows, don't open a console window next to the app (release builds only,
// so `cargo run` still shows println! output while you experiment).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    trailhead_shell::run();
}
