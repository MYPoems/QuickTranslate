//! Isolated native UI smoke mode. Compiled out of release builds.
use std::path::PathBuf;
use tauri::{Emitter, Listener, Manager};

pub fn directory() -> Option<PathBuf> {
    std::env::var_os("QUICKTRANSLATE_QA_DIR")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
}

pub fn setup(app: &tauri::AppHandle) {
    if directory().is_none() {
        return;
    }
    app.state::<crate::app::AppState>().set_popup_pinned(true);
    let handle = app.clone();
    app.once("popup-ready", move |_| {
        crate::window::show_popup(&handle);
        if let Some(window) = handle.get_webview_window("popup") { let _ = window.set_title("QuickTranslate QA — isolated data"); }
        let _ = handle.emit_to("popup", "translation-state", serde_json::json!({
            "requestId": 1, "status": "success", "sourceKind": "ocr",
            "result": { "sourceText": "这是中文原文的第一段，用于检查悬浮窗的排版。\n这是第二段，检查换行与滚动。", "translation": "This is the first paragraph, for checking the popup's layout.\nThis is the second paragraph, for checking line breaks and scrolling.", "detectedLanguage": "chinese", "targetLanguage": "english", "provider": "QA fixture", "model": "offline", "cached": true }
        }));
        crate::window::show_settings(&handle);
        if let Some(window) = handle.get_webview_window("settings") { let _ = window.set_title("QuickTranslate QA 设置 — isolated data"); }
    });
}
