const { contextBridge, ipcRenderer } = require('electron');

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

if (isLocalHost) {
  contextBridge.exposeInMainWorld('electronAPI', {
    isElectron: true,
    setDockState: (payload) => ipcRenderer.invoke('electron:set-dock-state', payload),
    setWindowSize: (size) => ipcRenderer.invoke('electron:set-window-size', size),
    setAlwaysOnTop: (enabled) => ipcRenderer.invoke('electron:set-always-on-top', Boolean(enabled)),
    setOpacity: (opacity) => ipcRenderer.invoke('electron:set-opacity', opacity),
    hideToTray: () => ipcRenderer.invoke('electron:hide-to-tray'),
    quitApp: () => ipcRenderer.invoke('electron:quit-app'),
    getVersion: () => ipcRenderer.invoke('electron:get-version'),
    openGoogleAuthWindow: () => ipcRenderer.invoke('electron:open-google-auth'),
    sendGoogleAuthResult: (payload) => ipcRenderer.invoke('electron:google-auth-result', payload),
    closeGoogleAuthWindow: () => ipcRenderer.invoke('electron:close-google-auth'),
    onToggleDock: (callback) => {
      const handler = () => callback();
      ipcRenderer.on('electron:toggle-dock', handler);
      return () => ipcRenderer.removeListener('electron:toggle-dock', handler);
    },
    onAlwaysOnTopChanged: (callback) => {
      const handler = (_event, enabled) => callback(Boolean(enabled));
      ipcRenderer.on('electron:always-on-top-changed', handler);
      return () => ipcRenderer.removeListener('electron:always-on-top-changed', handler);
    },
    onGoogleAuthResult: (callback) => {
      const handler = (_event, payload) => callback(payload);
      ipcRenderer.on('electron:google-auth-result', handler);
      return () => ipcRenderer.removeListener('electron:google-auth-result', handler);
    },
  });
}
