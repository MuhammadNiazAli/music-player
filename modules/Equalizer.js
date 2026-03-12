/**
 * Equalizer.js - Audio Equalizer with Presets
 */

class Equalizer {
  constructor(playerEngine) {
    this.player = playerEngine;
    this.bands = [
      { freq: 60, label: '60Hz', gain: 0 },
      { freq: 170, label: '170Hz', gain: 0 },
      { freq: 310, label: '310Hz', gain: 0 },
      { freq: 600, label: '600Hz', gain: 0 },
      { freq: 1000, label: '1kHz', gain: 0 },
      { freq: 3000, label: '3kHz', gain: 0 },
      { freq: 6000, label: '6kHz', gain: 0 },
      { freq: 12000, label: '12kHz', gain: 0 },
      { freq: 14000, label: '14kHz', gain: 0 },
      { freq: 16000, label: '16kHz', gain: 0 }
    ];

    this.presets = {
      'Flat': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      'Bass Boost': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
      'Treble Boost': [0, 0, 0, 0, 0, 2, 4, 5, 6, 6],
      'Classical': [4, 3, 2, 0, 0, 0, 0, 3, 4, 5],
      'Rock': [4, 3, 0, -1, -2, 2, 3, 4, 4, 4],
      'Pop': [-1, 1, 3, 3, 2, 0, -1, -1, -1, -1],
      'Jazz': [3, 2, 1, 2, -2, -2, 0, 1, 2, 3],
      'Electronic': [4, 3, 0, -2, -1, 2, 4, 4, 3, 2],
      'Hip Hop': [5, 4, 2, 3, -1, -1, 2, 3, 2, 2],
      'Acoustic': [3, 2, 1, 1, 2, 3, 3, 2, 2, 2],
      'Vocal': [-2, -1, 0, 2, 4, 4, 3, 1, -1, -2],
      'Bass Reducer': [-4, -3, -2, -1, 0, 0, 0, 0, 0, 0],
      'Night Mode': [-3, -2, 0, 1, 2, 2, 2, 1, 0, -1],
      'Loudness': [5, 3, 0, 0, -1, 0, 0, 2, 4, 5],
      'Piano': [3, 2, 0, 2, 3, 2, 3, 4, 4, 3]
    };

    this.currentPreset = 'Flat';
    this.isEnabled = true;
    this._loadSettings();
  }

  _loadSettings() {
    try {
      const saved = localStorage.getItem('eq_settings');
      if (saved) {
        const data = JSON.parse(saved);
        this.bands.forEach((band, i) => {
          band.gain = data.gains?.[i] || 0;
        });
        this.currentPreset = data.preset || 'Flat';
        this.isEnabled = data.enabled !== undefined ? data.enabled : true;
        this._applyAll();
      }
    } catch (e) {}
  }

  _saveSettings() {
    try {
      localStorage.setItem('eq_settings', JSON.stringify({
        gains: this.bands.map(b => b.gain),
        preset: this.currentPreset,
        enabled: this.isEnabled
      }));
    } catch (e) {}
  }

  setBand(index, gain) {
    if (index >= 0 && index < this.bands.length) {
      this.bands[index].gain = Math.max(-12, Math.min(12, gain));
      if (this.isEnabled) {
        this.player.setEQBand(index, this.bands[index].gain);
      }
      this.currentPreset = 'Custom';
      this._saveSettings();
    }
  }

  _applyAll() {
    if (!this.isEnabled) {
      this.bands.forEach((_, i) => this.player.setEQBand(i, 0));
      return;
    }
    this.bands.forEach((band, i) => {
      this.player.setEQBand(i, band.gain);
    });
  }

  applyPreset(presetName) {
    const preset = this.presets[presetName];
    if (!preset) return false;
    
    this.currentPreset = presetName;
    preset.forEach((gain, i) => {
      this.bands[i].gain = gain;
    });
    
    this._applyAll();
    this._saveSettings();
    return true;
  }

  toggle() {
    this.isEnabled = !this.isEnabled;
    this._applyAll();
    this._saveSettings();
    return this.isEnabled;
  }

  reset() {
    this.applyPreset('Flat');
    this.currentPreset = 'Flat';
  }

  getBands() {
    return this.bands.map(b => ({ ...b }));
  }

  getPresetNames() {
    return Object.keys(this.presets);
  }

  getCurrentGains() {
    return this.bands.map(b => b.gain);
  }
}

window.Equalizer = Equalizer;
