// Runs before the Rust code compiles: reads tauri.conf.json and the
// capabilities/ folder, and on Windows embeds the icon into the .exe.
fn main() {
    tauri_build::build()
}
