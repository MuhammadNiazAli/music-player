const { app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage, shell, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let mainWindow;
let tray;
let isQuitting = false;

// Keep a reference to prevent garbage collection
let playerState = {
  isPlaying: false,
  currentTrack: null,
  volume: 1.0
};

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    transparent: false,
    backgroundColor: '#0a0a0f',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false // Allow loading local audio files
    },
    icon: path.join(__dirname, '../assets/icon.png'),
    titleBarStyle: 'hidden',
    show: false
  });

  mainWindow.loadFile(path.join(__dirname, '../index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (process.argv.includes('--dev')) {
      mainWindow.webContents.openDevTools();
    }
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  // Create a simple tray icon using nativeImage
  const iconPath = path.join(__dirname, '../assets/icon.png');
  let trayIcon;
  
  try {
    trayIcon = nativeImage.createFromPath(iconPath);
    if (trayIcon.isEmpty()) {
      trayIcon = nativeImage.createEmpty();
    }
    trayIcon = trayIcon.resize({ width: 16, height: 16 });
  } catch (e) {
    trayIcon = nativeImage.createEmpty();
  }

  tray = new Tray(trayIcon);
  
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Music Player Pro', enabled: false },
    { type: 'separator' },
    { label: 'Show/Hide', click: () => { mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show(); } },
    { type: 'separator' },
    { label: 'Play/Pause', click: () => { mainWindow.webContents.send('tray-play-pause'); } },
    { label: 'Next Track', click: () => { mainWindow.webContents.send('tray-next'); } },
    { label: 'Previous Track', click: () => { mainWindow.webContents.send('tray-prev'); } },
    { type: 'separator' },
    { label: 'Quit', click: () => { isQuitting = true; app.quit(); } }
  ]);

  tray.setToolTip('Music Player Pro');
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
    }
  });
}

// IPC Handlers
ipcMain.handle('open-folder-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Select Music Folder'
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('open-file-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'All Audio Files',
        extensions: [
          'mp3', 'mp2', 'wav', 'wave', 'flac', 'fla',
          'aac', 'm4a', 'm4b', 'ogg', 'oga', 'wma',
          'opus', 'aiff', 'aif', 'aifc', 'alac', 'ape',
          'wv', 'mpc', 'ac3', 'dts', 'au', 'webm', 'caf'
        ]
      },
      { name: 'MP3 Files', extensions: ['mp3', 'mp2'] },
      { name: 'Lossless Audio', extensions: ['flac', 'wav', 'aiff', 'aif', 'alac', 'ape', 'wv'] },
      { name: 'AAC / M4A', extensions: ['aac', 'm4a', 'm4b'] },
      { name: 'OGG / Opus', extensions: ['ogg', 'oga', 'opus'] },
      { name: 'All Files', extensions: ['*'] }
    ],
    title: 'Select Music Files'
  });
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle('scan-folder', async (event, folderPath) => {
  return await scanMusicFolder(folderPath);
});

ipcMain.handle('get-music-metadata', async (event, filePath) => {
  return await getMusicMetadata(filePath);
});

ipcMain.handle('get-default-music-folder', async () => {
  const musicDir = path.join(os.homedir(), 'Music');
  return fs.existsSync(musicDir) ? musicDir : os.homedir();
});

// New: Get all common music locations to auto-scan
ipcMain.handle('get-auto-scan-folders', async () => {
  const home = os.homedir();
  const candidates = [
    path.join(home, 'Music'),
    path.join(home, 'Downloads'),
    path.join(home, 'Desktop'),
    path.join(home, 'Documents'),
    // Windows specific
    path.join(home, 'My Music'),
    'C:\\Users\\Public\\Music',
    // Linux/Mac
    path.join(home, 'music'),
    path.join(home, 'downloads'),
  ];
  return candidates.filter(p => {
    try { return fs.existsSync(p) && fs.statSync(p).isDirectory(); } catch { return false; }
  });
});

// Scan a folder and return files immediately (no metadata, just paths)
ipcMain.handle('quick-scan-folder', async (event, folderPath) => {
  return await scanMusicFolder(folderPath);
});

ipcMain.handle('minimize-window', () => {
  mainWindow.minimize();
});

ipcMain.handle('maximize-window', () => {
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
  return mainWindow.isMaximized();
});

ipcMain.handle('close-window', () => {
  mainWindow.hide();
});

ipcMain.handle('open-external', async (event, url) => {
  await shell.openExternal(url);
});

ipcMain.on('update-player-state', (event, state) => {
  playerState = { ...playerState, ...state };
  if (tray) {
    const status = state.isPlaying ? '▶' : '⏸';
    const title = state.currentTrack ? `${status} ${state.currentTrack.title || 'Unknown'}` : 'Music Player Pro';
    tray.setToolTip(title.substring(0, 50));
  }
});

ipcMain.handle('read-file-as-buffer', async (event, filePath) => {
  try {
    const buffer = fs.readFileSync(filePath);
    return buffer;
  } catch (e) {
    return null;
  }
});

ipcMain.handle('file-exists', async (event, filePath) => {
  return fs.existsSync(filePath);
});

ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

async function scanMusicFolder(folderPath) {
  // ALL possible audio extensions
  const audioExtensions = new Set([
    '.mp3', '.mp2', '.mp1',
    '.wav', '.wave',
    '.flac', '.fla',
    '.aac', '.m4a', '.m4b', '.m4p', '.m4r',
    '.ogg', '.oga', '.ogx',
    '.wma', '.wmv',
    '.opus',
    '.aiff', '.aif', '.aifc',
    '.alac',
    '.ape',
    '.mpc', '.mp+', '.mpp',
    '.wv',
    '.spx',
    '.tta',
    '.mid', '.midi',
    '.amr',
    '.3gp', '.3g2',
    '.webm',
    '.caf',
    '.dsf', '.dff',
    '.ra', '.rm', '.rmvb',
    '.ac3', '.ec3',
    '.dts',
    '.au', '.snd'
  ]);

  const files = [];

  function walkDir(dir) {
    try {
      const items = fs.readdirSync(dir, { withFileTypes: true });
      for (const item of items) {
        try {
          const fullPath = path.join(dir, item.name);
          if (item.isDirectory()) {
            // Skip hidden folders and system folders
            if (!item.name.startsWith('.') && item.name !== 'System Volume Information') {
              walkDir(fullPath);
            }
          } else if (item.isFile()) {
            const ext = path.extname(item.name).toLowerCase();
            if (audioExtensions.has(ext)) {
              const stat = fs.statSync(fullPath);
              // Skip very small files (< 10KB, likely corrupt/empty)
              if (stat.size > 10240) {
                files.push({
                  path: fullPath,
                  name: item.name,
                  size: stat.size,
                  modified: stat.mtime.toISOString()
                });
              }
            }
          }
        } catch (e) {
          // Skip files/dirs we can't access
        }
      }
    } catch (e) {
      // Skip directories we can't read
    }
  }

  walkDir(folderPath);
  return files;
}

async function getMusicMetadata(filePath) {
  try {
    let mm;
    try {
      mm = require('music-metadata');
    } catch (e) {
      return getBasicMetadata(filePath);
    }

    const metadata = await mm.parseFile(filePath, {
      duration: true,
      skipCovers: false,
      includeChapters: false
    });
    const tags = metadata.common;
    
    let coverArt = null;
    if (tags.picture && tags.picture.length > 0) {
      const pic = tags.picture[0];
      // Fix: music-metadata returns format as mime type like 'image/jpeg'
      let mimeType = pic.format;
      if (!mimeType.includes('/')) {
        mimeType = 'image/' + mimeType.toLowerCase().replace('jpg', 'jpeg');
      }
      coverArt = `data:${mimeType};base64,${Buffer.from(pic.data).toString('base64')}`;
    }

    return {
      title: tags.title || path.basename(filePath, path.extname(filePath)),
      artist: (tags.artist || tags.albumartist || 'Unknown Artist').trim(),
      album: (tags.album || 'Unknown Album').trim(),
      year: tags.year || null,
      genre: (tags.genre && tags.genre.length > 0) ? tags.genre[0] : null,
      track: tags.track?.no || null,
      duration: metadata.format.duration || 0,
      bitrate: metadata.format.bitrate || 0,
      sampleRate: metadata.format.sampleRate || 0,
      codec: metadata.format.codec || path.extname(filePath).slice(1).toUpperCase(),
      coverArt: coverArt,
      path: filePath
    };
  } catch (e) {
    console.error('Metadata error for', filePath, e.message);
    return getBasicMetadata(filePath);
  }
}

function getBasicMetadata(filePath) {
  const name = path.basename(filePath, path.extname(filePath));
  // Try to parse "Artist - Title" format
  const parts = name.split(' - ');
  return {
    title: parts.length > 1 ? parts.slice(1).join(' - ').trim() : name,
    artist: parts.length > 1 ? parts[0].trim() : 'Unknown Artist',
    album: 'Unknown Album',
    year: null,
    genre: null,
    duration: 0,
    bitrate: 0,
    sampleRate: 0,
    coverArt: null,
    path: filePath
  };
}

// App event handlers
app.whenReady().then(() => {
  createWindow();
  createTray();

  // Register global media keys
  globalShortcut.register('MediaPlayPause', () => {
    if (mainWindow) mainWindow.webContents.send('media-play-pause');
  });
  globalShortcut.register('MediaNextTrack', () => {
    if (mainWindow) mainWindow.webContents.send('media-next');
  });
  globalShortcut.register('MediaPreviousTrack', () => {
    if (mainWindow) mainWindow.webContents.send('media-prev');
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow.show();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
