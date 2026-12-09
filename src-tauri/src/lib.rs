mod migrations;
mod quote;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{LogicalSize, Manager, PhysicalPosition, WindowEvent};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

/// Mostra e foca a janela principal (usado pelo clique no widget).
#[tauri::command]
fn open_main(app: tauri::AppHandle) {
    show_window(&app, "main");
}

/// Busca a cotação USD→BRL na internet (AwesomeAPI, com Frankfurter de reserva).
#[tauri::command]
async fn fetch_usd_brl() -> Result<quote::Quote, String> {
    quote::fetch_usd_brl().await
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
    let mut builder = tauri::Builder::default();
    #[cfg(desktop)]
    {
        // Abrir o app de novo (ex.: pelo menu de aplicativos) só mostra a tela da instância aberta.
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                show_window(app, "main");
            }))
            .plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                None,
            ));
    }
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(migrations::DB_URL, migrations::migrations())
                .build(),
        )
        .plugin(
            // Lembra posição e tamanho (não a visibilidade: a tela principal sempre começa oculta).
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::POSITION | StateFlags::SIZE)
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
            build_tray(app)?;
            setup_widget(app.handle());
            place_widget_first_run(app.handle());
            #[cfg(debug_assertions)]
            debug_eval::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![open_main, fetch_usd_brl, debug_log])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o My Pocket");
}

fn toggle_widget(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("widget") {
        if w.is_visible().unwrap_or(false) {
            let _ = w.hide();
        } else {
            let _ = w.show();
            let _ = w.set_always_on_top(true);
        }
    }
}

/// Ícone na bandeja (AppIndicator no Ubuntu): mostrar/ocultar o widget, abrir a tela e sair.
fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "abrir", "Abrir My Pocket", true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "widget", "Mostrar/ocultar widget", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "sair", "Sair", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &toggle, &separator, &quit])?;

    let mut tray = TrayIconBuilder::with_id("principal")
        .tooltip("My Pocket")
        .menu(&menu)
        // No Linux o clique sempre abre o menu; nos outros sistemas o clique esquerdo abre a tela.
        .show_menu_on_left_click(cfg!(target_os = "linux"))
        .on_menu_event(|app, event| match event.id.as_ref() {
            "abrir" => show_window(app, "main"),
            "widget" => toggle_widget(app),
            "sair" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_window(tray.app_handle(), "main");
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Reforça as propriedades do widget. No Linux a GtkWindow tem altura natural de 200 px e ignora
/// a altura menor da configuração; por isso o tamanho é imposto direto no GTK.
fn setup_widget(app: &tauri::AppHandle) {
    let Some(w) = app.get_webview_window("widget") else { return };
    let size = LogicalSize::new(WIDGET_WIDTH, WIDGET_HEIGHT);
    let _ = w.set_size(size);
    #[cfg(target_os = "linux")]
    if let Ok(gw) = w.gtk_window() {
        use gtk::prelude::*;
        let (width, height) = (WIDGET_WIDTH as i32, WIDGET_HEIGHT as i32);
        gw.set_default_size(width, height);
        gw.set_size_request(width, height);
        gw.resize(width, height);
    }
    let _ = w.set_skip_taskbar(true);
    let _ = w.set_always_on_top(true);
    // O gerenciador de janelas só aplica "sempre por cima" depois que a janela é mapeada.
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(800));
        let _ = w.set_always_on_top(true);
    });
}

const WIDGET_WIDTH: f64 = 320.0;
const WIDGET_HEIGHT: f64 = 150.0;

/// Na primeira execução (sem posição salva), coloca o widget no canto superior direito.
fn place_widget_first_run(app: &tauri::AppHandle) {
    let saved = app
        .path()
        .app_config_dir()
        .ok()
        .and_then(|dir| std::fs::read_to_string(dir.join(app.filename())).ok())
        .is_some_and(|json| json.contains("\"widget\""));
    if saved {
        return;
    }
    let Some(w) = app.get_webview_window("widget") else { return };
    let Ok(Some(monitor)) = w.primary_monitor() else { return };
    let Ok(size) = w.outer_size() else { return };
    let scale = monitor.scale_factor();
    let margin = (24.0 * scale) as i32;
    let x = monitor.position().x + monitor.size().width as i32 - size.width as i32 - margin;
    let y = monitor.position().y + (48.0 * scale) as i32;
    let _ = w.set_position(PhysicalPosition::new(x, y));
    let _ = app.save_window_state(StateFlags::POSITION | StateFlags::SIZE);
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
