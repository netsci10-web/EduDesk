export interface ElectronDockPayload {
  mode: 'expanded' | 'tab' | 'clock';
  side: 'left' | 'right';
  tabDisplayMode: 'always' | 'hover';
  columnCount: number;
  alwaysOnTop: boolean;
  opacity: number;
  windowWidth?: number;
  windowHeightRatio?: number;
}

export interface ElectronGoogleAuthPayload {
  idToken?: string | null;
  accessToken?: string | null;
  error?: string | null;
}

export interface ElectronDesktopAPI {
  isElectron: boolean;
  setDockState: (payload: ElectronDockPayload) => Promise<void>;
  setWindowSize?: (size: { width?: number; heightRatio?: number }) => Promise<void>;
  setAlwaysOnTop: (enabled: boolean) => Promise<boolean>;
  setOpacity: (opacity: number) => Promise<void>;
  hideToTray: () => Promise<void>;
  quitApp: () => Promise<void>;
  getVersion: () => Promise<string>;
  openGoogleAuthWindow?: () => Promise<void>;
  sendGoogleAuthResult?: (payload: ElectronGoogleAuthPayload) => Promise<void>;
  closeGoogleAuthWindow?: () => Promise<void>;
  onToggleDock: (callback: () => void) => () => void;
  onAlwaysOnTopChanged: (callback: (enabled: boolean) => void) => () => void;
  onGoogleAuthResult?: (callback: (payload: ElectronGoogleAuthPayload) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronDesktopAPI;
  }
}
