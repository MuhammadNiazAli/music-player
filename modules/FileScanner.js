/**
 * FileScanner.js - Auto Music File Detection & Scanning
 */

class FileScanner {
  constructor() {
    this.isScanning = false;
    this.scanProgress = 0;
    this.scannedCount = 0;
    this.totalFiles = 0;
    this.callbacks = {
      onProgress: [],
      onTrackFound: [],
      onComplete: [],
      onError: []
    };
    // ALL audio formats
    this.supportedExtensions = new Set([
      'mp3', 'mp2', 'mp1',
      'wav', 'wave',
      'flac', 'fla',
      'aac', 'm4a', 'm4b', 'm4p', 'm4r',
      'ogg', 'oga', 'ogx',
      'wma',
      'opus',
      'aiff', 'aif', 'aifc',
      'alac', 'ape', 'wv', 'mpc',
      'ac3', 'dts', 'au', 'snd',
      'webm', 'caf', 'dsf', 'dff',
      'ra', 'rm', 'amr', '3gp'
    ]);
  }

  on(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event].push(callback);
    }
  }

  _emit(event, data) {
    if (this.callbacks[event]) {
      this.callbacks[event].forEach(cb => cb(data));
    }
  }

  async scanFolder(folderPath) {
    if (this.isScanning) return;
    this.isScanning = true;
    this.scannedCount = 0;
    this.scanProgress = 0;

    try {
      // Get file list from main process
      const files = await window.electronAPI.scanFolder(folderPath);
      this.totalFiles = files.length;

      if (files.length === 0) {
        this._emit('onComplete', { tracks: [], folder: folderPath });
        this.isScanning = false;
        return;
      }

      const tracks = [];
      const batchSize = 10;

      for (let i = 0; i < files.length; i += batchSize) {
        const batch = files.slice(i, i + batchSize);
        
        const batchResults = await Promise.allSettled(
          batch.map(file => this._processFile(file))
        );

        for (const result of batchResults) {
          if (result.status === 'fulfilled' && result.value) {
            tracks.push(result.value);
            this._emit('onTrackFound', result.value);
          }
        }

        this.scannedCount = Math.min(i + batchSize, files.length);
        this.scanProgress = Math.round((this.scannedCount / this.totalFiles) * 100);
        this._emit('onProgress', {
          progress: this.scanProgress,
          scanned: this.scannedCount,
          total: this.totalFiles,
          found: tracks.length
        });

        // Yield to UI thread
        await new Promise(resolve => setTimeout(resolve, 0));
      }

      this._emit('onComplete', { tracks, folder: folderPath });
    } catch (e) {
      this._emit('onError', e);
    } finally {
      this.isScanning = false;
    }
  }

  async scanFiles(filePaths) {
    const tracks = [];
    for (const filePath of filePaths) {
      const file = {
        path: filePath,
        name: filePath.split(/[/\\]/).pop()
      };
      const track = await this._processFile(file);
      if (track) tracks.push(track);
    }
    return tracks;
  }

  async _processFile(file) {
    try {
      const metadata = await window.electronAPI.getMusicMetadata(file.path);
      
      return {
        ...metadata,
        id: this._generateId(file.path),
        path: file.path,
        fileName: file.name,
        title: metadata.title || this._cleanFileName(file.name),
        artist: metadata.artist || 'Unknown Artist',
        album: metadata.album || 'Unknown Album',
        duration: metadata.duration || 0,
        addedAt: Date.now()
      };
    } catch (e) {
      // Fallback with basic info
      return {
        id: this._generateId(file.path),
        path: file.path,
        fileName: file.name,
        title: this._cleanFileName(file.name),
        artist: 'Unknown Artist',
        album: 'Unknown Album',
        duration: 0,
        coverArt: null,
        addedAt: Date.now()
      };
    }
  }

  _generateId(path) {
    let hash = 0;
    for (let i = 0; i < path.length; i++) {
      const char = path.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return 'track_' + Math.abs(hash).toString(36);
  }

  _cleanFileName(filename) {
    // Remove extension and clean up
    return filename
      .replace(/\.[^/.]+$/, '')
      .replace(/^\d+[\.\s\-_]+/, '') // Remove leading track numbers
      .replace(/[_-]+/g, ' ')
      .trim();
  }

  async autoDetectMusicFolders() {
    if (window.electronAPI && window.electronAPI.getAutoScanFolders) {
      return await window.electronAPI.getAutoScanFolders();
    }
    const defaultFolder = await window.electronAPI.getDefaultMusicFolder();
    return [defaultFolder];
  }

  formatDuration(seconds) {
    if (!seconds || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
}

window.FileScanner = FileScanner;
