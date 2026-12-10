// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // On GNOME's Wayland a window cannot stay always on top nor choose its own position.
    // Through XWayland (GDK_BACKEND=x11) both work. Respects the user's value.
    #[cfg(target_os = "linux")]
    if std::env::var_os("GDK_BACKEND").is_none() {
        // SAFETY: there are no other threads yet; this is the first thing the process does.
        unsafe { std::env::set_var("GDK_BACKEND", "x11") };
    }

    mypocket_lib::run()
}
