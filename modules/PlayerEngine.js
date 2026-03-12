/**
 * PlayerEngine.js - Core Audio Player Logic
 * Handles all audio playback, seeking, volume, and audio context management
 */

class PlayerEngine {
  constructor() {
    this.audio = new Audio();
    this.audioContext = null;
    this.analyser = null;
    this.source = null;
    this.gainNode = null;
    this.equalizerNodes = [];
    this.isInitialized = false;

    this.currentTrack = null;
    this.isPlaying = false;
    this.volume = 0.8;
    this.isMuted = false;
    this.previousVolume = 0.8;
    this.currentTime = 0;
    this.duration = 0;
    this.playbackRate = 1.0;

    this.repeatMode = 'none'; // none, one, all
    this.shuffleMode = false;

    this.callbacks = {
      onPlay: [],
      onPause: [],
      onEnded: [],
      onTimeUpdate: [],
      onDurationChange: [],
      onError: [],
      onLoaded: [],
      onVolumeChange: [],
      onSeek: []
    };

    this._bindAudioEvents();
  }

  _initAudioContext() {
    if (this.isInitialized) return;
    
    try {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.8;
      
      this.gainNode = this.audioContext.createGain();
      this.gainNode.gain.value = this.volume;

      // Create equalizer bands
      const frequencies = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];
      this.equalizerNodes = frequencies.map(freq => {
        const filter = this.audioContext.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        filter.gain.value = 0;
        return filter;
      });

      // Connect: source -> eq chain -> gain -> analyser -> destination
      this.source = this.audioContext.createMediaElementSource(this.audio);
      
      let prevNode = this.source;
      for (const eqNode of this.equalizerNodes) {
        prevNode.connect(eqNode);
        prevNode = eqNode;
      }
      prevNode.connect(this.gainNode);
      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.audioContext.destination);

      this.isInitialized = true;
    } catch (e) {
      console.error('AudioContext init failed:', e);
      // Fallback: use audio element directly
      this.audio.volume = this.volume;
    }
  }

  _bindAudioEvents() {
    this.audio.addEventListener('play', () => {
      this.isPlaying = true;
      this._emit('onPlay');
    });

    this.audio.addEventListener('pause', () => {
      this.isPlaying = false;
      this._emit('onPause');
    });

    this.audio.addEventListener('ended', () => {
      this.isPlaying = false;
      this._emit('onEnded');
    });

    this.audio.addEventListener('timeupdate', () => {
      this.currentTime = this.audio.currentTime;
      this._emit('onTimeUpdate', this.currentTime);
    });

    this.audio.addEventListener('durationchange', () => {
      this.duration = this.audio.duration || 0;
      this._emit('onDurationChange', this.duration);
    });

    this.audio.addEventListener('loadedmetadata', () => {
      this.duration = this.audio.duration || 0;
      this._emit('onLoaded', { duration: this.duration });
    });

    this.audio.addEventListener('error', (e) => {
      this._emit('onError', e);
    });

    this.audio.addEventListener('volumechange', () => {
      this._emit('onVolumeChange', this.audio.volume);
    });

    this.audio.addEventListener('seeking', () => {
      this._emit('onSeek', this.audio.currentTime);
    });
  }

  _emit(event, data) {
    if (this.callbacks[event]) {
      this.callbacks[event].forEach(cb => cb(data));
    }
  }

  on(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event].push(callback);
    }
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event] = this.callbacks[event].filter(cb => cb !== callback);
    }
  }

  async loadTrack(track) {
    this.currentTrack = track;
    
    // Build correct file:// URL for all platforms
    let src = track.path;
    if (!src.startsWith('http://') && !src.startsWith('https://') && !src.startsWith('file://')) {
      // Windows path like C:\Users\... -> file:///C:/Users/...
      // Unix path like /home/user/... -> file:///home/user/...
      const normalized = src.replace(/\\/g, '/');
      src = normalized.startsWith('/') 
        ? 'file://' + normalized
        : 'file:///' + normalized;
    }
    
    // Encode special characters in path (spaces, unicode, etc.)
    // But don't double-encode already encoded parts
    try {
      const urlObj = new URL(src);
      // Re-encode the pathname properly
      const decodedPath = decodeURIComponent(urlObj.pathname);
      urlObj.pathname = decodedPath.split('/').map(part => encodeURIComponent(part)).join('/');
      src = urlObj.toString();
    } catch(e) {
      // Fallback: manual encode
      src = src.replace(/ /g, '%20');
    }
    
    this.audio.src = src;
    this.audio.load();
    
    return new Promise((resolve, reject) => {
      const onLoad = () => {
        cleanup();
        resolve(track);
      };
      const onError = (e) => {
        cleanup();
        console.error('Audio load error:', src, e);
        reject(new Error('Cannot load: ' + track.path));
      };
      const cleanup = () => {
        this.audio.removeEventListener('loadedmetadata', onLoad);
        this.audio.removeEventListener('canplay', onLoad);
        this.audio.removeEventListener('error', onError);
      };
      // Use both events for better compatibility
      this.audio.addEventListener('canplay', onLoad, { once: true });
      this.audio.addEventListener('loadedmetadata', onLoad, { once: true });
      this.audio.addEventListener('error', onError, { once: true });
      
      // Timeout fallback after 10s
      setTimeout(() => { cleanup(); reject(new Error('Timeout loading: ' + track.path)); }, 10000);
    });
  }

  async play() {
    if (!this.audioContext) {
      this._initAudioContext();
    }
    if (this.audioContext && this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }
    
    try {
      await this.audio.play();
    } catch (e) {
      console.error('Play error:', e);
    }
  }

  pause() {
    this.audio.pause();
  }

  async togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  stop() {
    this.audio.pause();
    this.audio.currentTime = 0;
    this.isPlaying = false;
  }

  seek(time) {
    if (!isNaN(time) && isFinite(time)) {
      this.audio.currentTime = Math.max(0, Math.min(time, this.duration));
    }
  }

  seekByPercent(percent) {
    this.seek(this.duration * (percent / 100));
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.audio.volume = this.volume;
    if (this.gainNode) {
      this.gainNode.gain.value = this.volume;
    }
    if (this.volume > 0) {
      this.isMuted = false;
    }
  }

  toggleMute() {
    if (this.isMuted) {
      this.audio.volume = this.previousVolume;
      this.volume = this.previousVolume;
      this.isMuted = false;
    } else {
      this.previousVolume = this.volume;
      this.audio.volume = 0;
      this.isMuted = true;
    }
  }

  setPlaybackRate(rate) {
    this.playbackRate = rate;
    this.audio.playbackRate = rate;
  }

  skipForward(seconds = 10) {
    this.seek(this.currentTime + seconds);
  }

  skipBackward(seconds = 10) {
    this.seek(this.currentTime - seconds);
  }

  setEQBand(bandIndex, gainValue) {
    if (this.equalizerNodes[bandIndex]) {
      this.equalizerNodes[bandIndex].gain.value = gainValue;
    }
  }

  setEQPreset(preset) {
    // preset is array of gain values for each band
    if (Array.isArray(preset)) {
      preset.forEach((gain, i) => this.setEQBand(i, gain));
    }
  }

  resetEQ() {
    this.equalizerNodes.forEach(node => {
      node.gain.value = 0;
    });
  }

  getAnalyserNode() {
    return this.analyser;
  }

  getFrequencyData() {
    if (!this.analyser) return new Uint8Array(0);
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteFrequencyData(dataArray);
    return dataArray;
  }

  getTimeDomainData() {
    if (!this.analyser) return new Uint8Array(0);
    const bufferLength = this.analyser.fftSize;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteTimeDomainData(dataArray);
    return dataArray;
  }

  toggleRepeat() {
    const modes = ['none', 'all', 'one'];
    const current = modes.indexOf(this.repeatMode);
    this.repeatMode = modes[(current + 1) % modes.length];
    return this.repeatMode;
  }

  toggleShuffle() {
    this.shuffleMode = !this.shuffleMode;
    return this.shuffleMode;
  }

  getProgress() {
    if (!this.duration) return 0;
    return (this.currentTime / this.duration) * 100;
  }

  destroy() {
    this.stop();
    this.audio.src = '';
    if (this.audioContext) {
      this.audioContext.close();
    }
  }
}

window.PlayerEngine = PlayerEngine;
