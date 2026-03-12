/**
 * ui-handler.js — All DOM event bindings
 * Developer: Muhammad Niaz Ali
 */

document.addEventListener('DOMContentLoaded', () => setTimeout(bindUI, 120));

function bindUI() {
  bindTitlebar();
  bindSidebarNav();
  bindPlayerControls();
  bindProgressBar();
  bindVolumeSlider();
  bindLibraryActions();
  bindNowPlayingActions();
  bindContextMenu();
  bindPlaylistDialog();
  bindSearch();
  bindSettings();
  bindVizControls();
  bindGlobal();
  bindFavBtnsInBar();
}

// ── Titlebar ────────────────────────────────────────────────────
function bindTitlebar() {
  const api = window.electronAPI;
  if (!api) return;
  document.getElementById('btn-min')?.addEventListener('click', () => api.minimizeWindow());
  document.getElementById('btn-max')?.addEventListener('click', () => api.maximizeWindow());
  document.getElementById('btn-close')?.addEventListener('click', () => api.closeWindow());
}

// ── Sidebar Nav ─────────────────────────────────────────────────
function bindSidebarNav() {
  document.querySelectorAll('.nav-item[data-view]').forEach(el => {
    el.addEventListener('click', () => {
      const v = el.dataset.view;
      showView(v);
      navActivate(v);
    });
  });

  document.getElementById('btn-new-pl')?.addEventListener('click', () => {
    document.getElementById('new-pl-dialog').classList.add('open');
    document.getElementById('new-pl-name').value = '';
    setTimeout(() => document.getElementById('new-pl-name').focus(), 50);
  });
}

// ── Player Controls ─────────────────────────────────────────────
function bindPlayerControls() {
  // Play/Pause
  document.getElementById('btn-play')?.addEventListener('click', () => {
    if (player.currentTrack) player.togglePlay();
    else playFirstTrack();
  });

  // Next
  document.getElementById('btn-next')?.addEventListener('click', () => {
    if (playQueue.length) {
      const next = playQueue.shift(); renderQueueView(); playTrack(next);
    } else {
      const t = playlist.next(); if (t) playTrack(t);
    }
  });

  // Prev (restart if > 3s played, else real prev)
  document.getElementById('btn-prev')?.addEventListener('click', () => {
    if (player.currentTime > 3) { player.seek(0); }
    else { const t = playlist.prev(); if (t) playTrack(t); }
  });

  // Shuffle
  document.getElementById('btn-shuffle')?.addEventListener('click', () => {
    const on = playlist.toggleShuffle();
    document.getElementById('btn-shuffle').classList.toggle('on', on);
    showToast(on ? '🔀 Shuffle On' : 'Shuffle Off');
  });

  // Repeat
  document.getElementById('btn-repeat')?.addEventListener('click', () => {
    const mode = playlist.toggleRepeat();
    updateRepeatBtn(mode);
    const lbl = { none: 'Repeat Off', all: '🔁 Repeat All', one: '🔂 Repeat One' };
    showToast(lbl[mode]);
  });

  // Mini Now Playing shortcut
  document.getElementById('btn-mini')?.addEventListener('click', () => {
    showView('nowplaying'); navActivate('nowplaying');
  });

  // EQ toggle
  document.getElementById('btn-eq-toggle')?.addEventListener('click', () => {
    document.getElementById('eq-panel').classList.toggle('open');
  });
}

// ── Progress Bar ────────────────────────────────────────────────
function bindProgressBar() {
  const track = document.getElementById('prog-track');
  if (!track) return;
  let dragging = false;

  const seek = (e) => {
    const r = track.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - r.left, r.width));
    player.seekByPercent((x / r.width) * 100);
  };

  track.addEventListener('mousedown', e => { dragging = true; seek(e); });
  document.addEventListener('mousemove', e => { if (dragging) seek(e); });
  document.addEventListener('mouseup', () => { dragging = false; });
}

// ── Volume ──────────────────────────────────────────────────────
function bindVolumeSlider() {
  const slider = document.getElementById('vol-slider');
  if (slider) {
    slider.addEventListener('input', () => {
      player.setVolume(slider.value / 100);
      updateVolumeUI();
    });
  }

  document.getElementById('btn-mute')?.addEventListener('click', () => {
    player.toggleMute();
    updateVolumeUI();
  });
}

// ── Library Actions ─────────────────────────────────────────────
function bindLibraryActions() {
  document.getElementById('btn-add-folder')?.addEventListener('click', addFolder);
  document.getElementById('btn-add-folder-2')?.addEventListener('click', addFolder);
  document.getElementById('btn-add-files')?.addEventListener('click', addFiles);
}

// ── Now Playing Actions ─────────────────────────────────────────
function bindNowPlayingActions() {
  // Fav on NP page
  document.getElementById('np-fav-btn')?.addEventListener('click', () => {
    const t = player.currentTrack;
    if (!t) return;
    const btn = document.getElementById('np-fav-btn');
    toggleFav(t, null);
    const isFav = playlist.isFavorite(t);
    btn.classList.toggle('active', isFav);
    btn.classList.toggle('fav-on', isFav);
  });

  // EQ from NP
  document.getElementById('np-eq-btn')?.addEventListener('click', () => {
    document.getElementById('eq-panel').classList.toggle('open');
  });

  // Add to queue from NP
  document.getElementById('np-queue-btn')?.addEventListener('click', () => {
    const t = player.currentTrack;
    if (t) { addToQueue(t); }
    else showToast('No track playing');
  });

  // Info
  document.getElementById('np-info-btn')?.addEventListener('click', () => {
    const t = player.currentTrack;
    if (!t) { showToast('No track playing'); return; }
    const bits = t.bitrate ? `${Math.round(t.bitrate/1000)}kbps` : '';
    const sr = t.sampleRate ? `${t.sampleRate}Hz` : '';
    const info = [t.title, t.artist, t.album, bits, sr].filter(Boolean).join(' · ');
    showToast(info, 3500);
  });
}

// ── Fav btn in player bar ───────────────────────────────────────
function bindFavBtnsInBar() {
  document.getElementById('pb-fav-btn')?.addEventListener('click', () => {
    const t = player.currentTrack;
    if (!t) return;
    toggleFav(t, document.getElementById('pb-fav-btn'));
  });
}

// ── Context Menu Bindings ───────────────────────────────────────
function bindContextMenu() {
  document.getElementById('ctx-play')?.addEventListener('click', () => {
    if (ctxTracks && ctxIndex >= 0) playFromList(ctxTracks, ctxIndex);
    hideCtxMenu();
  });

  document.getElementById('ctx-play-next')?.addEventListener('click', () => {
    if (ctxTrack) {
      playQueue.unshift(ctxTrack);
      renderQueueView();
      showToast('⏭ Playing next: ' + ctxTrack.title);
    }
    hideCtxMenu();
  });

  document.getElementById('ctx-add-queue')?.addEventListener('click', () => {
    if (ctxTrack) addToQueue(ctxTrack);
    hideCtxMenu();
  });

  document.getElementById('ctx-fav')?.addEventListener('click', () => {
    if (ctxTrack) {
      const btn = document.querySelector(`.fav-btn[data-path="${CSS.escape(ctxTrack.path)}"]`);
      toggleFav(ctxTrack, btn);
    }
    hideCtxMenu();
  });

  document.getElementById('ctx-add-pl')?.addEventListener('click', () => {
    if (!ctxTrack) { hideCtxMenu(); return; }
    // Show list of playlists
    const custom = playlist.getAllPlaylists().filter(p => !['default','favorites','recent'].includes(p.id));
    if (!custom.length) {
      showToast('No playlists — create one first');
    } else {
      // Simple prompt — could be enhanced with a submenu
      const names = custom.map((p, i) => `${i+1}. ${p.name}`).join('\n');
      const idx = parseInt(prompt(`Add to playlist:\n${names}\nEnter number:`));
      if (!isNaN(idx) && idx >= 1 && idx <= custom.length) {
        playlist.addTracksToPlaylist(custom[idx-1].id, [ctxTrack]);
        renderSidebar();
        showToast(`Added to ${custom[idx-1].name}`);
      }
    }
    hideCtxMenu();
  });

  document.getElementById('ctx-remove')?.addEventListener('click', () => {
    if (ctxTrack) {
      playlist.removeTrackFromPlaylist('default', ctxTrack.path);
      renderTrackList(playlist.getPlaylist('default')?.tracks || [], 'track-list');
      renderStats();
      showToast('Removed from library');
    }
    hideCtxMenu();
  });
}

// ── Playlist Dialog ─────────────────────────────────────────────
function bindPlaylistDialog() {
  document.getElementById('btn-pl-cancel')?.addEventListener('click', () => {
    document.getElementById('new-pl-dialog').classList.remove('open');
  });

  document.getElementById('btn-pl-create')?.addEventListener('click', createPlaylist);

  document.getElementById('new-pl-name')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') createPlaylist();
    else if (e.key === 'Escape') document.getElementById('new-pl-dialog').classList.remove('open');
  });

  // Playlist view actions
  document.getElementById('btn-play-pl')?.addEventListener('click', () => {
    if (!currentPlViewId) return;
    const t = playlist.getPlaylist(currentPlViewId)?.tracks || [];
    if (t.length) playFromList(t, 0); else showToast('Playlist is empty');
  });

  document.getElementById('btn-del-pl')?.addEventListener('click', () => {
    if (!currentPlViewId) return;
    const pl = playlist.getPlaylist(currentPlViewId);
    if (pl && confirm(`Delete "${pl.name}"?`)) {
      playlist.deletePlaylist(currentPlViewId);
      renderSidebar();
      showView('library'); navActivate('library');
    }
  });

  // Favorites play all
  document.getElementById('btn-play-favs')?.addEventListener('click', () => {
    const t = playlist.getPlaylist('favorites')?.tracks || [];
    if (t.length) playFromList(t, 0); else showToast('No favorites yet');
  });

  // Clear recent
  document.getElementById('btn-clear-recent')?.addEventListener('click', () => {
    recentlyPlayed = [];
    try { localStorage.removeItem('recently_played'); } catch(e) {}
    document.getElementById('recent-list').innerHTML = '';
    showToast('Recent history cleared');
  });

  // Clear queue
  document.getElementById('btn-clear-queue')?.addEventListener('click', () => {
    playQueue = [];
    renderQueueView();
    showToast('Queue cleared');
  });
}

function createPlaylist() {
  const name = document.getElementById('new-pl-name')?.value?.trim();
  if (!name) return;
  playlist.createPlaylist(name);
  document.getElementById('new-pl-dialog').classList.remove('open');
  renderSidebar();
  showToast(`✓ Created "${name}"`);
}

// ── Search ──────────────────────────────────────────────────────
function bindSearch() {
  let timeout;
  const input = document.getElementById('search-input');
  if (!input) return;

  input.addEventListener('input', () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      const q = input.value.trim();
      const results = q ? searchAll(q) : (playlist.getPlaylist('default')?.tracks || []);
      renderTrackList(results, 'track-list');
    }, 180);
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { input.value = ''; renderTrackList(playlist.getPlaylist('default')?.tracks || [], 'track-list'); }
  });
}

// Enhanced search — searches title, artist, album, genre, filename
function searchAll(q) {
  const lower = q.toLowerCase();
  const all = playlist.getPlaylist('default')?.tracks || [];
  return all.filter(t =>
    (t.title || '').toLowerCase().includes(lower) ||
    (t.artist || '').toLowerCase().includes(lower) ||
    (t.album || '').toLowerCase().includes(lower) ||
    (t.genre || '').toLowerCase().includes(lower) ||
    (t.fileName || '').toLowerCase().includes(lower)
  );
}

// ── Settings ────────────────────────────────────────────────────
function bindSettings() {
  document.getElementById('s-speed')?.addEventListener('change', e => {
    player.setPlaybackRate(parseFloat(e.target.value));
    showToast(`Speed: ${e.target.value}x`);
  });

  document.getElementById('s-viz-color')?.addEventListener('change', e => {
    if (visualizer) visualizer.setColorScheme(e.target.value);
  });

  document.getElementById('s-viz-sens')?.addEventListener('change', e => {
    if (visualizer) visualizer.sensitivity = parseFloat(e.target.value);
  });

  document.getElementById('s-viz-on')?.addEventListener('change', e => {
    if (visualizer) { if (e.target.checked) visualizer.start(); else visualizer.stop(); }
  });

  document.getElementById('btn-rescan')?.addEventListener('click', async () => {
    showToast('🔍 Re-scanning...');
    await autoScan();
  });

  document.getElementById('btn-clear-lib')?.addEventListener('click', () => {
    if (confirm('Clear all tracks from library? This cannot be undone.')) {
      playlist.clearPlaylist('default');
      renderTrackList([], 'track-list');
      renderStats();
      showToast('Library cleared');
    }
  });
}

// ── Visualizer Controls ─────────────────────────────────────────
function bindVizControls() {
  document.querySelectorAll('.viz-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.viz-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (visualizer) visualizer.setMode(btn.dataset.viz);
    });
  });
}

// ── Global Clicks ────────────────────────────────────────────────
function bindGlobal() {
  document.addEventListener('click', e => {
    const menu = document.getElementById('ctx-menu');
    if (menu && !menu.contains(e.target)) hideCtxMenu();

    const dlg = document.getElementById('new-pl-dialog');
    if (dlg && e.target === dlg) dlg.classList.remove('open');
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      hideCtxMenu();
      document.getElementById('new-pl-dialog')?.classList.remove('open');
      document.getElementById('eq-panel')?.classList.remove('open');
    }
  });
}
