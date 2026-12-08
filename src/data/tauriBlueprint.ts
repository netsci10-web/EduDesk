export interface BlueprintFile {
  id: string;
  filename: string;
  language: string;
  summary: string;
  code: string;
}

export interface CrateRecommendation {
  crate: string;
  role: string;
  reason: string;
  platformNote: string;
}

export const CRATE_RECOMMENDATIONS: CrateRecommendation[] = [
  {
    crate: 'tauri (v2) + features=["tray-icon", "macos-private-api"]',
    role: '코어 런타임 & 시스템 트레이',
    reason: 'Electron 대비 메모리 1/5 수준(약 35~55MB). 구형 교실 PC에서도 한글/PPT와 동시 실행 시 버벅임 없음.',
    platformNote: 'Windows 10/11 (WebView2), macOS 12+',
  },
  {
    crate: 'tauri-plugin-global-shortcut',
    role: '전역 단축키 (Alt+Space / Ctrl+Shift+T)',
    reason: '수업 PPT 전체화면 중에도 포커스 이동 없이 즉시 위젯을 펼치거나 접음.',
    platformNote: 'OS 레벨 키 후킹 지원',
  },
  {
    crate: 'window-vibrancy',
    role: '반투명 Acrylic / Mica / Blur 효과',
    reason: '단순 CSS opacity보다 시인성이 높으며, 수업 중 칠판/교과서 화면 위에서도 가독성 확보.',
    platformNote: 'Win11 apply_mica / Win10 apply_acrylic / macOS apply_vibrancy',
  },
  {
    crate: 'tauri-plugin-http',
    role: 'NEIS · 기상청 · 에어코리아 API 호출',
    reason: '브라우저 CORS 제약을 우회하여 Rust reqwest로 공공데이터 포털 API를 직접 안전하게 호출.',
    platformNote: 'API 키를 로컬 설정 파일에만 안전 보관',
  },
  {
    crate: 'tauri-plugin-store & autostart',
    role: '학급 명단·설정 로컬 영구 저장 및 자동 실행',
    reason: '아침 교실 PC 부팅 시 자동으로 화면 가장자리에 대기 상태로 조용히 실행.',
    platformNote: 'JSON 기반 로컬 암호화/저장',
  },
];

export const ARCHITECTURE_PILLARS = [
  {
    step: '01',
    title: '좌·우 엣지 도킹 & 슬라이드 탭 (Window Manipulation)',
    detail:
      '메인 위젯 창을 decorations: false, transparent: true, skipTaskbar: true로 띄우고, 접힘 상태에서는 모니터 좌측(x=0) 또는 우측(x=screen_w - 18)에 18px 폭의 슬림 탭만 남깁니다. 마우스 진입(mouseenter) 또는 클릭 시 Rust set_position + set_size로 420px 대시보드를 부드럽게 펼칩니다.',
  },
  {
    step: '02',
    title: '항상 위(Always-on-Top) & 투명도 조절 (window-vibrancy)',
    detail:
      'WebviewWindow::set_always_on_top(true)로 교실 PPT·전자교과서 위에 고정합니다. Windows에서는 window_vibrancy::apply_acrylic(window, Some((255,255,255,alpha))) 또는 CSS 루트 알파 채널을 동적으로 조절해 수업 방해를 최소화합니다.',
  },
  {
    step: '03',
    title: '시스템 트레이 & 전역 단축키 (Tray + Global Shortcut)',
    detail:
      'TrayIconBuilder로 작업표시줄 트레이 메뉴(위젯 열기/닫기, 항상 위 토글, 도킹 좌/우 전환, 타이머 바로가기, 종료)를 등록하고, tauri-plugin-global-shortcut으로 Alt+Space 호출을 바인딩합니다.',
  },
  {
    step: '04',
    title: 'OS 다크 모드 실시간 동기화 (ThemeChanged)',
    detail:
      'Rust WindowEvent::ThemeChanged(theme) 이벤트를 감지해 프론트엔드로 emit("os-theme-changed", theme)을 전송하거나, window.matchMedia("(prefers-color-scheme: dark)")와 연동해 야간 업무 시 눈 피로를 줄입니다.',
  },
];

export const TAURI_BLUEPRINT_FILES: BlueprintFile[] = [
  {
    id: 'cargo',
    filename: 'src-tauri/Cargo.toml',
    language: 'toml',
    summary: 'Tauri v2 코어, 트레이 아이콘, 전역 단축키, 반투명 블러, HTTP 및 자동실행 플러그인 의존성',
    code: `[package]
name = "edudesk-widget"
version = "0.1.0"
edition = "2021"

[dependencies]
tauri = { version = "2.2", features = ["tray-icon", "macos-private-api"] }
tauri-plugin-global-shortcut = "2.2"
tauri-plugin-http = "2.2"
tauri-plugin-store = "2.2"
tauri-plugin-autostart = "2.2"
window-vibrancy = "0.5"
serde = { version = "1", features = ["derive"] }
serde_json = "1"

[target.'cfg(windows)'.dependencies]
windows-sys = { version = "0.59", features = ["Win32_UI_WindowsAndMessaging"] }`,
  },
  {
    id: 'conf',
    filename: 'src-tauri/tauri.conf.json',
    language: 'json',
    summary: '프레임리스(decorations: false), 투명 배경, 항상 위, 작업표시줄 숨김 웹뷰 창 설정',
    code: `{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "에듀데스크",
  "version": "0.1.0",
  "identifier": "kr.school.edudesk.widget",
  "app": {
    "macOSPrivateApi": true,
    "windows": [
      {
        "label": "widget",
        "title": "에듀데스크",
        "width": 440,
        "height": 860,
        "resizable": false,
        "decorations": false,
        "transparent": true,
        "alwaysOnTop": true,
        "skipTaskbar": true,
        "shadow": true,
        "visible": true
      }
    ],
    "security": {
      "csp": "default-src 'self'; connect-src 'self' https://open.neis.go.kr https://apis.data.go.kr https://api.open-meteo.com"
    }
  }
}`,
  },
  {
    id: 'librs',
    filename: 'src-tauri/src/lib.rs',
    language: 'rust',
    summary: '엣지 도킹 창 위치 제어, 항상 위, 투명도/Vibrancy, 트레이 메뉴, 전역 단축키, OS 다크모드 연동',
    code: `use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use window_vibrancy::{apply_acrylic, apply_vibrancy, NSVisualEffectMaterial};

#[tauri::command]
fn set_widget_always_on_top(window: WebviewWindow, enabled: bool) -> Result<(), String> {
    window.set_always_on_top(enabled).map_err(|e| e.to_string())
}

/// 좌/우 모니터 가장자리 도킹 및 접힘(20px 탭) / 펼침(440px 패널) 전환
#[tauri::command]
fn set_dock_state(
    window: WebviewWindow,
    side: String,
    expanded: bool,
) -> Result<(), String> {
    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or("No active monitor")?;

    let screen = monitor.size();
    let scale = monitor.scale_factor();
    let width_px = ((if expanded { 440.0 } else { 24.0 }) * scale) as u32;
    let height_px = ((screen.height as f64) * 0.88) as u32;
    let y_px = ((screen.height - height_px) / 2) as i32;
    let x_px = if side == "left" {
        0
    } else {
        (screen.width as i32) - (width_px as i32)
    };

    window.set_size(PhysicalSize::new(width_px, height_px)).map_err(|e| e.to_string())?;
    window.set_position(PhysicalPosition::new(x_px, y_px)).map_err(|e| e.to_string())?;
    Ok(())
}

/// Windows Acrylic / macOS Vibrancy 적용 + 투명도 조절
#[tauri::command]
fn apply_widget_vibrancy(window: WebviewWindow, dark: bool, alpha: u8) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let tint = if dark { (15, 23, 42, alpha) } else { (248, 250, 252, alpha) };
        apply_acrylic(&window, Some(tint)).map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        let _ = (dark, alpha);
        apply_vibrancy(&window, NSVisualEffectMaterial::HudWindow, None, Some(16.0))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        if let Some(win) = app.get_webview_window("widget") {
                            let _ = win.emit("toggle-widget-panel", ());
                            let _ = win.set_focus();
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            let widget = app.get_webview_window("widget").unwrap();

            // 1. 전역 단축키 등록 (Alt + Space)
            let shortcut = Shortcut::new(Some(Modifiers::ALT), Code::Space);
            app.global_shortcut().register(shortcut)?;

            // 2. 시스템 트레이 메뉴 구성
            let toggle_i = MenuItem::with_id(app, "toggle", "위젯 열기/접기 (Alt+Space)", true, None::<&str>)?;
            let top_i = MenuItem::with_id(app, "ontop", "항상 위 모드 전환", true, None::<&str>)?;
            let dock_i = MenuItem::with_id(app, "dock", "도킹 방향 전환 (좌/우)", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "종료", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&toggle_i, &top_i, &dock_i, &quit_i])?;

            TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| {
                    if let Some(win) = app.get_webview_window("widget") {
                        match event.id.as_ref() {
                            "toggle" => { let _ = win.emit("toggle-widget-panel", ()); }
                            "ontop" => { let _ = win.emit("toggle-always-on-top", ()); }
                            "dock" => { let _ = win.emit("switch-dock-side", ()); }
                            "quit" => app.exit(0),
                            _ => {}
                        }
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event {
                        if let Some(win) = tray.app_handle().get_webview_window("widget") {
                            let _ = win.emit("toggle-widget-panel", ());
                        }
                    }
                })
                .build(app)?;

            // 3. OS 테마(다크/라이트) 변경 실시간 감지
            let w_clone = widget.clone();
            widget.on_window_event(move |event| {
                if let WindowEvent::ThemeChanged(theme) = event {
                    let mode = format!("{:?}", theme).to_lowercase();
                    let _ = w_clone.emit("os-theme-changed", mode);
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_widget_always_on_top,
            set_dock_state,
            apply_widget_vibrancy
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}`,
  },
  {
    id: 'neis',
    filename: 'src/services/neisApi.ts',
    language: 'typescript',
    summary: 'Tauri HTTP 플러그인을 이용한 NEIS 시간표·급식 및 에어코리아 미세먼지 연동 클라이언트',
    code: `import { fetch } from '@tauri-apps/plugin-http';

export interface NeisParams {
  apiKey: string;
  officeCode: string; // 예: B10 (서울특별시교육청)
  schoolCode: string; // 예: 7010536
  grade: string;      // 예: "5"
  classNm: string;    // 예: "2"
  ymd: string;        // YYYYMMDD
}

// 1. 초등학교 시간표 조회 (NEIS elsTimetable)
export async function fetchElementaryTimetable(p: NeisParams) {
  const qs = new URLSearchParams({
    KEY: p.apiKey,
    Type: 'json',
    ATPT_OFCDC_SC_CODE: p.officeCode,
    SD_SCHUL_CODE: p.schoolCode,
    ALL_TI_YMD: p.ymd,
    GRADE: p.grade,
    CLASS_NM: p.classNm,
  });
  const res = await fetch(\`https://open.neis.go.kr/hub/elsTimetable?\${qs}\`);
  const json = await res.json();
  return json.elsTimetable?.[1]?.row ?? [];
}

// 2. 오늘의 급식 식단 및 18종 알레르기 정보 조회 (NEIS mealServiceDietInfo)
export async function fetchTodaySchoolMeal(p: NeisParams) {
  const qs = new URLSearchParams({
    KEY: p.apiKey,
    Type: 'json',
    ATPT_OFCDC_SC_CODE: p.officeCode,
    SD_SCHUL_CODE: p.schoolCode,
    MLSV_YMD: p.ymd,
  });
  const res = await fetch(\`https://open.neis.go.kr/hub/mealServiceDietInfo?\${qs}\`);
  const json = await res.json();
  return json.mealServiceDietInfo?.[1]?.row?.[0] ?? null;
}

// 3. 에어코리아 실시간 미세먼지(PM10/PM2.5) 조회
export async function fetchAirKoreaStation(serviceKey: string, stationName: string) {
  const qs = new URLSearchParams({
    serviceKey,
    returnType: 'json',
    stationName,
    dataTerm: 'DAILY',
    ver: '1.3',
  });
  const res = await fetch(
    \`https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getMsrstnAcctoRltmMesureDnsty?\${qs}\`
  );
  const json = await res.json();
  return json.response?.body?.items?.[0] ?? null;
}`,
  },
];
