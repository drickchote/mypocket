mod migrations;

use tauri::{Manager, WindowEvent};

/// Mostra e foca a janela principal (usado pelo clique no widget).
#[tauri::command]
fn open_main(app: tauri::AppHandle) {
    show_window(&app, "main");
}

/// Só imprime em builds de depuração (usado pelos testes manuais da interface).
#[tauri::command]
fn debug_log(_message: String) {
    #[cfg(debug_assertions)]
    println!("[webview] {_message}");
}

fn show_window(app: &tauri::AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(migrations::DB_URL, migrations::migrations())
                .build(),
        )
        .on_window_event(|window, event| {
            // Fechar não encerra o app: as janelas só se escondem (sair pela bandeja).
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .setup(|app| {
            // Depuração: MYPOCKET_SHOW_MAIN=1 abre a janela principal ao iniciar.
            if std::env::var_os("MYPOCKET_SHOW_MAIN").is_some() {
                show_window(app.handle(), "main");
            }
            #[cfg(debug_assertions)]
            debug_eval::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![open_main, debug_log])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o My Pocket");
}

/// Só em builds de depuração: MYPOCKET_EVAL_DIR=<pasta> executa cada `<janela>-*.js` colocado
/// na pasta dentro da janela correspondente (usado para testar a interface sem mouse).
#[cfg(debug_assertions)]
mod debug_eval {
    use std::{fs, thread, time::Duration};
    use tauri::Manager;

    pub fn start(app: tauri::AppHandle) {
        let Some(dir) = std::env::var_os("MYPOCKET_EVAL_DIR") else { return };
        thread::spawn(move || loop {
            if let Ok(entries) = fs::read_dir(&dir) {
                let mut paths: Vec<_> = entries.flatten().map(|e| e.path()).collect();
                paths.sort();
                for path in paths {
                    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default().to_owned();
                    if !name.ends_with(".js") {
                        continue;
                    }
                    let label = name.split('-').next().unwrap_or("main").to_owned();
                    if let Ok(js) = fs::read_to_string(&path) {
                        if let Some(w) = app.get_webview_window(&label) {
                            let _ = w.eval(&js);
                        }
                    }
                    let _ = fs::remove_file(&path);
                }
            }
            thread::sleep(Duration::from_millis(250));
        });
    }
}
