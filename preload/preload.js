const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // File & Folder Operations
  openFolderDialog: () => ipcRenderer.invoke('open-folder-dialog'),
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  scanFolder: (folderPath) => ipcRenderer.invoke('scan-folder', folderPath),
  getMusicMetadata: (filePath) => ipcRenderer.invoke('get-music-metadata', filePath),
  getDefaultMusicFolder: () => ipcRenderer.invoke('get-default-music-folder'),
  getAutoScanFolders: () => ipcRenderer.invoke('get-auto-scan-folders'),
  quickScanFolder: (folderPath) => ipcRenderer.invoke('quick-scan-folder', folderPath),
  fileExists: (filePath) => ipcRenderer.invoke('file-exists', filePath),
  readFileAsBuffer: (filePath) => ipcRenderer.invoke('read-file-as-buffer', filePath),

  // Window Controls
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  maximizeWindow: () => ipcRenderer.invoke('maximize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),

  // App Info
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),

  // Player State
  updatePlayerState: (state) => ipcRenderer.send('update-player-state', state),

  // Event Listeners
  onMediaPlayPause: (callback) => ipcRenderer.on('media-play-pause', callback),
  onMediaNext: (callback) => ipcRenderer.on('media-next', callback),
  onMediaPrev: (callback) => ipcRenderer.on('media-prev', callback),
  onTrayPlayPause: (callback) => ipcRenderer.on('tray-play-pause', callback),
  onTrayNext: (callback) => ipcRenderer.on('tray-next', callback),
  onTrayPrev: (callback) => ipcRenderer.on('tray-prev', callback),

  // Remove listeners
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel),

  // Platform info
  platform: process.platform
});
