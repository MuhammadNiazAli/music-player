/**
 * notification.js - Desktop Notification Integration
 */

class NotificationManager {
  constructor() {
    this.enabled = Notification.permission === 'granted';
    this.requestPermission();
  }

  async requestPermission() {
    if (Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      this.enabled = perm === 'granted';
    }
  }

  showTrackNotification(track) {
    if (!this.enabled || !document.hidden) return;

    const title = track.title || 'Now Playing';
    const body = [track.artist, track.album].filter(Boolean).join(' — ');

    const notification = new Notification(title, {
      body: body || 'Music Player Pro',
      icon: track.coverArt || undefined,
      silent: true,
      tag: 'now-playing'
    });

    notification.onclick = () => {
      if (window.electronAPI) window.electronAPI.minimizeWindow();
      window.focus();
    };

    setTimeout(() => notification.close(), 4000);
  }
}

// Initialize and bind to player events after renderer is ready
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    if (typeof player !== 'undefined') {
      const notifManager = new NotificationManager();
      player.on('onPlay', () => {
        if (player.currentTrack) {
          notifManager.showTrackNotification(player.currentTrack);
        }
      });
    }
  }, 500);
});
