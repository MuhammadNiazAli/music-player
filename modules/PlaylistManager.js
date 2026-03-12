/**
 * PlaylistManager.js - Playlist & Queue Management
 */

class PlaylistManager {
  constructor() {
    this.playlists = new Map();
    this.currentPlaylistId = 'default';
    this.queue = [];
    this.originalQueue = [];
    this.currentIndex = -1;
    this.shuffleMode = false;
    this.repeatMode = 'none';
    this.history = [];
    this.maxHistory = 50;

    this._loadFromStorage();
    this._ensureDefaultPlaylist();
  }

  _ensureDefaultPlaylist() {
    if (!this.playlists.has('default')) {
      this.playlists.set('default', {
        id: 'default',
        name: 'All Tracks',
        tracks: [],
        created: Date.now(),
        modified: Date.now()
      });
    }
    if (!this.playlists.has('favorites')) {
      this.playlists.set('favorites', {
        id: 'favorites',
        name: '❤ Favorites',
        tracks: [],
        created: Date.now(),
        modified: Date.now()
      });
    }
    if (!this.playlists.has('recent')) {
      this.playlists.set('recent', {
        id: 'recent',
        name: '🕐 Recently Played',
        tracks: [],
        created: Date.now(),
        modified: Date.now()
      });
    }
  }

  _loadFromStorage() {
    try {
      const saved = localStorage.getItem('music_playlists');
      if (saved) {
        const data = JSON.parse(saved);
        this.playlists = new Map(Object.entries(data.playlists || {}));
        this.currentIndex = data.currentIndex || -1;
        this.currentPlaylistId = data.currentPlaylistId || 'default';
        this.queue = data.queue || [];
        this.originalQueue = [...this.queue];
        this.shuffleMode = data.shuffleMode || false;
        this.repeatMode = data.repeatMode || 'none';
      }
    } catch (e) {
      console.warn('Could not load playlists from storage');
    }
  }

  _saveToStorage() {
    try {
      const data = {
        playlists: Object.fromEntries(this.playlists),
        currentIndex: this.currentIndex,
        currentPlaylistId: this.currentPlaylistId,
        queue: this.queue,
        shuffleMode: this.shuffleMode,
        repeatMode: this.repeatMode
      };
      localStorage.setItem('music_playlists', JSON.stringify(data));
    } catch (e) {
      console.warn('Could not save playlists');
    }
  }

  createPlaylist(name) {
    const id = 'playlist_' + Date.now();
    const playlist = {
      id,
      name,
      tracks: [],
      created: Date.now(),
      modified: Date.now()
    };
    this.playlists.set(id, playlist);
    this._saveToStorage();
    return playlist;
  }

  deletePlaylist(id) {
    if (id === 'default' || id === 'favorites' || id === 'recent') return false;
    this.playlists.delete(id);
    if (this.currentPlaylistId === id) {
      this.currentPlaylistId = 'default';
    }
    this._saveToStorage();
    return true;
  }

  renamePlaylist(id, newName) {
    const playlist = this.playlists.get(id);
    if (playlist) {
      playlist.name = newName;
      playlist.modified = Date.now();
      this._saveToStorage();
    }
  }

  getAllPlaylists() {
    return Array.from(this.playlists.values());
  }

  getPlaylist(id) {
    return this.playlists.get(id);
  }

  addTracksToPlaylist(playlistId, tracks) {
    const playlist = this.playlists.get(playlistId);
    if (!playlist) return;

    const existingPaths = new Set(playlist.tracks.map(t => t.path));
    const newTracks = tracks.filter(t => !existingPaths.has(t.path));
    playlist.tracks.push(...newTracks);
    playlist.modified = Date.now();
    this._saveToStorage();
    return newTracks.length;
  }

  removeTrackFromPlaylist(playlistId, trackPath) {
    const playlist = this.playlists.get(playlistId);
    if (!playlist) return;
    playlist.tracks = playlist.tracks.filter(t => t.path !== trackPath);
    playlist.modified = Date.now();
    this._saveToStorage();
  }

  clearPlaylist(playlistId) {
    const playlist = this.playlists.get(playlistId);
    if (playlist) {
      playlist.tracks = [];
      playlist.modified = Date.now();
      this._saveToStorage();
    }
  }

  setQueue(tracks, startIndex = 0) {
    this.originalQueue = [...tracks];
    
    if (this.shuffleMode) {
      this.queue = this._shuffle([...tracks]);
      // Find the start track in shuffled queue
      const startTrack = tracks[startIndex];
      if (startTrack) {
        const idx = this.queue.findIndex(t => t.path === startTrack.path);
        if (idx > 0) {
          // Move start track to beginning
          this.queue.splice(idx, 1);
          this.queue.unshift(startTrack);
        }
        this.currentIndex = 0;
      }
    } else {
      this.queue = [...tracks];
      this.currentIndex = startIndex;
    }
    
    this._saveToStorage();
  }

  getCurrentTrack() {
    if (this.currentIndex < 0 || this.currentIndex >= this.queue.length) return null;
    return this.queue[this.currentIndex];
  }

  getNextTrack() {
    if (this.queue.length === 0) return null;
    
    if (this.repeatMode === 'one') {
      return this.queue[this.currentIndex];
    }
    
    if (this.currentIndex < this.queue.length - 1) {
      return this.queue[this.currentIndex + 1];
    } else if (this.repeatMode === 'all') {
      return this.queue[0];
    }
    return null;
  }

  getPrevTrack() {
    if (this.queue.length === 0) return null;
    
    if (this.currentIndex > 0) {
      return this.queue[this.currentIndex - 1];
    } else if (this.repeatMode === 'all') {
      return this.queue[this.queue.length - 1];
    }
    return null;
  }

  next() {
    if (this.queue.length === 0) return null;
    
    if (this.repeatMode === 'one') return this.getCurrentTrack();
    
    if (this.currentIndex < this.queue.length - 1) {
      this.currentIndex++;
    } else if (this.repeatMode === 'all') {
      this.currentIndex = 0;
    } else {
      return null;
    }
    
    const track = this.getCurrentTrack();
    this._addToHistory(track);
    this._saveToStorage();
    return track;
  }

  prev() {
    if (this.queue.length === 0) return null;
    
    if (this.history.length > 0) {
      const prevTrack = this.history.pop();
      const idx = this.queue.findIndex(t => t.path === prevTrack.path);
      if (idx >= 0) {
        this.currentIndex = idx;
        this._saveToStorage();
        return this.getCurrentTrack();
      }
    }
    
    if (this.currentIndex > 0) {
      this.currentIndex--;
    } else if (this.repeatMode === 'all') {
      this.currentIndex = this.queue.length - 1;
    }
    
    this._saveToStorage();
    return this.getCurrentTrack();
  }

  jumpToIndex(index) {
    if (index >= 0 && index < this.queue.length) {
      const current = this.getCurrentTrack();
      if (current) this._addToHistory(current);
      this.currentIndex = index;
      this._saveToStorage();
      return this.getCurrentTrack();
    }
    return null;
  }

  _addToHistory(track) {
    if (!track) return;
    this.history.push(track);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
    
    // Update recently played playlist
    const recent = this.playlists.get('recent');
    if (recent) {
      recent.tracks = recent.tracks.filter(t => t.path !== track.path);
      recent.tracks.unshift(track);
      if (recent.tracks.length > 50) recent.tracks.pop();
      recent.modified = Date.now();
    }
  }

  toggleFavorite(track) {
    const favorites = this.playlists.get('favorites');
    if (!favorites) return false;
    
    const idx = favorites.tracks.findIndex(t => t.path === track.path);
    if (idx >= 0) {
      favorites.tracks.splice(idx, 1);
      this._saveToStorage();
      return false;
    } else {
      favorites.tracks.unshift(track);
      this._saveToStorage();
      return true;
    }
  }

  isFavorite(track) {
    const favorites = this.playlists.get('favorites');
    if (!favorites) return false;
    return favorites.tracks.some(t => t.path === track.path);
  }

  toggleShuffle() {
    this.shuffleMode = !this.shuffleMode;
    const current = this.getCurrentTrack();
    
    if (this.shuffleMode) {
      this.queue = this._shuffle([...this.originalQueue]);
      if (current) {
        const idx = this.queue.findIndex(t => t.path === current.path);
        if (idx > 0) {
          this.queue.splice(idx, 1);
          this.queue.unshift(current);
        }
        this.currentIndex = 0;
      }
    } else {
      this.queue = [...this.originalQueue];
      if (current) {
        this.currentIndex = this.queue.findIndex(t => t.path === current.path);
      }
    }
    
    this._saveToStorage();
    return this.shuffleMode;
  }

  toggleRepeat() {
    const modes = ['none', 'all', 'one'];
    const idx = modes.indexOf(this.repeatMode);
    this.repeatMode = modes[(idx + 1) % modes.length];
    this._saveToStorage();
    return this.repeatMode;
  }

  _shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  search(query, playlistId = null) {
    const q = query.toLowerCase().trim();
    if (!q) return [];
    
    let tracks;
    if (playlistId) {
      const playlist = this.playlists.get(playlistId);
      tracks = playlist ? playlist.tracks : [];
    } else {
      tracks = this.playlists.get('default')?.tracks || [];
    }
    
    return tracks.filter(t => 
      (t.title || '').toLowerCase().includes(q) ||
      (t.artist || '').toLowerCase().includes(q) ||
      (t.album || '').toLowerCase().includes(q)
    );
  }

  getStats() {
    const allTracks = this.playlists.get('default')?.tracks || [];
    const totalDuration = allTracks.reduce((sum, t) => sum + (t.duration || 0), 0);
    const artists = new Set(allTracks.map(t => t.artist).filter(Boolean));
    const albums = new Set(allTracks.map(t => t.album).filter(Boolean));
    
    return {
      totalTracks: allTracks.length,
      totalDuration,
      artists: artists.size,
      albums: albums.size
    };
  }
}

window.PlaylistManager = PlaylistManager;
