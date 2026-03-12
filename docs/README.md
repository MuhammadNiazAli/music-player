# 🎵 Music Player Pro

A professional desktop music player built with Electron.js featuring auto music detection, visualizer, equalizer, and playlist management.

## Features

- 🎵 **Auto Music Detection** — Scan any folder and auto-detect all audio files
- 🎨 **5 Visualizer Modes** — Bars, Wave, Circle, Particles, Mirror
- 🎛 **10-Band Equalizer** — 15+ presets (Rock, Pop, Jazz, Classical, etc.)
- ❤ **Favorites & Playlists** — Create and manage playlists
- 🔀 **Shuffle & Repeat** — All standard playback modes
- 🖥 **System Tray** — Minimize to tray, control from taskbar
- ⌨ **Keyboard Shortcuts** — Full keyboard control
- 🎹 **Media Keys** — Play/Pause, Next, Previous
- 🔔 **Desktop Notifications** — Track change notifications

## Supported Formats

MP3, WAV, FLAC, AAC, OGG, M4A, WMA, OPUS, AIFF, ALAC

## Quick Start

```bash
npm install
npm start
```

## Build

```bash
npm run build:win    # Windows (.exe)
npm run build:mac    # macOS (.dmg)
npm run build:linux  # Linux (.AppImage)
```

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| Space | Play / Pause |
| ← / → | Previous / Next |
| ↑ / ↓ | Volume Up / Down |
| M | Mute |
| S | Toggle Shuffle |
| R | Toggle Repeat |
| Ctrl+F | Search |

## Architecture

```
music-player-pro/
├── main/main.js          # Electron main process
├── preload/preload.js    # Secure IPC bridge
├── modules/
│   ├── PlayerEngine.js   # Audio engine (Web Audio API)
│   ├── PlaylistManager.js# Playlist & queue management
│   ├── FileScanner.js    # Auto music file detection
│   ├── Visualizer.js     # Canvas visualizations
│   ├── Equalizer.js      # 10-band EQ with presets
│   └── KeyboardShortcuts.js
├── renderer/
│   ├── renderer.js       # App orchestration
│   ├── ui-handler.js     # DOM event bindings
│   └── notification.js   # Desktop notifications
├── styles/styles.css     # Dark neon theme
└── index.html            # Main window
```

## License

MIT
