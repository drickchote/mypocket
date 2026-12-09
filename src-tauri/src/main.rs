// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // No Wayland do GNOME uma janela não consegue ficar sempre por cima nem escolher a própria
    // posição. Pelo XWayland (GDK_BACKEND=x11) as duas coisas funcionam. Respeita o valor do usuário.
    #[cfg(target_os = "linux")]
    if std::env::var_os("GDK_BACKEND").is_none() {
        // SAFETY: ainda não há outras threads; é a primeira coisa que o processo faz.
        unsafe { std::env::set_var("GDK_BACKEND", "x11") };
    }

    mypocket_lib::run()
}
