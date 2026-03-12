/**
 * renderer.js — Music Player Pro
 * Developer: Muhammad Niaz Ali
 */

// ── Globals ──────────────────────────────────────────────────────
let player, playlist, scanner, visualizer, equalizer, shortcuts;
let currentView = 'nowplaying';
let ctxTrack = null, ctxTracks = null, ctxIndex = -1;
let currentPlViewId = null;
let playQueue = []; // manual queue
let recentlyPlayed = []; // in-memory recent list

// ── Init ─────────────────────────────────────────────────────────
async function initApp() {
  player   = new PlayerEngine();
  playlist = new PlaylistManager();
  scanner  = new FileScanner();
  equalizer = new Equalizer(player);
  shortcuts = new KeyboardShortcuts();

  // Visualizer
  const canvas = document.getElementById('viz-canvas');
  visualizer = new Visualizer(canvas);
  visualizer.setAnalyser(player.getAnalyserNode());
  visualizer.start();

  // Init subsystems
  bindPlayerEvents();
  bindScannerEvents();
  bindKeyboardShortcuts();
  bindMediaKeys();
  initEQ();
  renderSidebar();
  renderStats();
  updateTransportUI();

  // App version
  if (window.electronAPI) {
    try { document.getElementById('app-ver').textContent = await window.electronAPI.getAppVersion(); } catch(e){}
  }

  // Load library
  const saved = playlist.getPlaylist('default')?.tracks || [];
  if (saved.length > 0) {
    renderTrackList(saved, 'track-list');
    renderStats();
    updateSidebarCounts();
    showView('library');
    navActivate('library');
    showToast(`🎵 Loaded ${saved.length} tracks`);
  } else {
    showView('library');
    navActivate('library');
    await autoScan();
  }

  // Load recently played from storage
  try {
    const r = localStorage.getItem('recently_played');
    if (r) recentlyPlayed = JSON.parse(r);
  } catch(e) {}
}

// ── Auto Scan ────────────────────────────────────────────────────
async function autoScan() {
  if (!window.electronAPI) return;
  try {
    showToast('🔍 Scanning for music...');
    const folders = await window.electronAPI.getAutoScanFolders();
    let allFiles = [];
    for (const f of folders) {
      try { allFiles = allFiles.concat(await window.electronAPI.quickScanFolder(f)); } catch(e){}
    }
    if (!allFiles.length) { showToast('No music found — click Add Folder'); return; }
    await processScanFiles(allFiles, folders.join(', '));
  } catch(e) { hideScanOverlay(); }
}

async function processScanFiles(files, label) {
  showScanOverlay(label, files.length);
  const tracks = [];
  const batch = 15;
  for (let i = 0; i < files.length; i += batch) {
    const chunk = files.slice(i, i + batch);
    const results = await Promise.allSettled(chunk.map(f => buildTrack(f)));
    results.forEach(r => { if (r.status === 'fulfilled' && r.value) tracks.push(r.value); });
    updateScanProgress(Math.round(((i+batch)/files.length)*100), tracks.length, files.length, chunk[0]?.name || '');
    await yieldUI();
  }
  hideScanOverlay();
  if (tracks.length) {
    playlist.addTracksToPlaylist('default', tracks);
    const all = playlist.getPlaylist('default').tracks;
    renderTrackList(all, 'track-list');
    renderStats(); updateSidebarCounts();
    showToast(`✓ Found ${tracks.length} tracks`);
  } else {
    showToast('No playable files found');
  }
}

async function buildTrack(file) {
  const meta = await window.electronAPI.getMusicMetadata(file.path);
  const name = file.name || file.path.split(/[/\\]/).pop();
  return {
    ...meta,
    id: 'trk_' + hashStr(file.path).toString(36),
    path: file.path,
    fileName: name,
    title: (meta.title || cleanName(name)).trim(),
    artist: (meta.artist || 'Unknown Artist').trim(),
    album: (meta.album || 'Unknown Album').trim(),
    genre: meta.genre || '',
    duration: meta.duration || 0,
    addedAt: Date.now()
  };
}

// ── Player Events ────────────────────────────────────────────────
function bindPlayerEvents() {
  player.on('onPlay', () => {
    document.getElementById('play-icon').setAttribute('d', 'M6 19h4V5H6v14zm8-14v14h4V5h-4z');
    document.getElementById('play-icon').closest('svg').setAttribute('viewBox','0 0 24 24');
    setPlayIcon(true);
    document.getElementById('art-wrap')?.classList.add('playing');
    document.getElementById('pb-left')?.classList.add('pb-playing');
    if (window.electronAPI) window.electronAPI.updatePlayerState({ isPlaying: true, currentTrack: player.currentTrack });
  });

  player.on('onPause', () => {
    setPlayIcon(false);
    document.getElementById('art-wrap')?.classList.remove('playing');
    document.getElementById('pb-left')?.classList.remove('pb-playing');
    if (window.electronAPI) window.electronAPI.updatePlayerState({ isPlaying: false });
  });

  player.on('onEnded', handleTrackEnd);

  player.on('onTimeUpdate', t => {
    const pct = player.duration ? (t / player.duration) * 100 : 0;
    const fill = document.getElementById('prog-fill');
    if (fill) fill.style.width = pct + '%';
    const cur = document.getElementById('t-cur');
    if (cur) cur.textContent = fmtDur(t);
  });

  player.on('onDurationChange', d => {
    const el = document.getElementById('t-tot');
    if (el) el.textContent = fmtDur(d);
  });

  player.on('onError', () => {
    showToast('⚠ Cannot play this file');
    setTimeout(() => { const n = playlist.next(); if (n) playTrack(n); }, 1200);
  });
}

function setPlayIcon(isPlaying) {
  const svg = document.getElementById('play-icon');
  if (!svg) return;
  if (isPlaying) {
    svg.setAttribute('viewBox','0 0 24 24');
    svg.innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
  } else {
    svg.setAttribute('viewBox','0 0 24 24');
    svg.innerHTML = '<polygon points="5,3 19,12 5,21"/>';
  }
}

// ── Scanner Events ───────────────────────────────────────────────
function bindScannerEvents() {
  scanner.on('onProgress', ({ progress, found, scanned, total }) => {
    updateScanProgress(progress, found, total, '');
  });
  scanner.on('onTrackFound', t => {
    const el = document.getElementById('scan-file');
    if (el) el.textContent = t.title || t.fileName || '';
  });
  scanner.on('onComplete', ({ tracks }) => {
    hideScanOverlay();
    if (!tracks.length) { showToast('No audio files found'); return; }
    const added = playlist.addTracksToPlaylist('default', tracks);
    const all = playlist.getPlaylist('default').tracks;
    renderTrackList(all, 'track-list');
    renderStats(); updateSidebarCounts();
    showToast(`✓ Added ${added} tracks`);
  });
  scanner.on('onError', () => { hideScanOverlay(); showToast('Scan error'); });
}

// ── Keyboard Shortcuts ───────────────────────────────────────────
function bindKeyboardShortcuts() {
  shortcuts.register(' ', () => player.currentTrack ? player.togglePlay() : playFirstTrack());
  shortcuts.register('arrowleft', () => { const t = playlist.prev(); if (t) playTrack(t); });
  shortcuts.register('arrowright', () => { const t = playlist.next(); if (t) playTrack(t); });
  shortcuts.register('arrowup', () => { player.setVolume(Math.min(1, player.volume + 0.05)); updateVolumeUI(); });
  shortcuts.register('arrowdown', () => { player.setVolume(Math.max(0, player.volume - 0.05)); updateVolumeUI(); });
  shortcuts.register('m', () => { player.toggleMute(); updateVolumeUI(); });
  shortcuts.register('s', () => { const on = playlist.toggleShuffle(); document.getElementById('btn-shuffle').classList.toggle('on', on); showToast(on ? '🔀 Shuffle On' : 'Shuffle Off'); });
  shortcuts.register('r', () => { const m = playlist.toggleRepeat(); updateRepeatBtn(m); });
  shortcuts.register('e', () => document.getElementById('eq-panel').classList.toggle('open'));
  shortcuts.register('ctrl+f', () => { showView('library'); navActivate('library'); document.getElementById('search-input')?.focus(); });
}

function bindMediaKeys() {
  if (!window.electronAPI) return;
  window.electronAPI.onMediaPlayPause?.(() => player.currentTrack ? player.togglePlay() : playFirstTrack());
  window.electronAPI.onMediaNext?.(() => { const t = playlist.next(); if (t) playTrack(t); });
  window.electronAPI.onMediaPrev?.(() => { const t = playlist.prev(); if (t) playTrack(t); });
  window.electronAPI.onTrayPlayPause?.(() => player.togglePlay());
  window.electronAPI.onTrayNext?.(() => { const t = playlist.next(); if (t) playTrack(t); });
  window.electronAPI.onTrayPrev?.(() => { const t = playlist.prev(); if (t) playTrack(t); });
}

// ── EQ Init ──────────────────────────────────────────────────────
function initEQ() {
  const container = document.getElementById('eq-bands');
  const presetSel = document.getElementById('eq-preset');
  if (!container || !presetSel) return;

  const bands = equalizer.getBands();
  container.innerHTML = '';

  bands.forEach((b, i) => {
    const div = document.createElement('div');
    div.className = 'eq-band';
    div.innerHTML = `
      <div class="eq-val" id="eq-v-${i}">${fmtGain(b.gain)}</div>
      <div class="eq-sl-wrap">
        <input type="range" class="eq-sl" id="eq-sl-${i}" min="-12" max="12" step="0.5" value="${b.gain}">
      </div>
      <div class="eq-freq">${b.label}</div>`;
    container.appendChild(div);
    div.querySelector('.eq-sl').addEventListener('input', e => {
      const v = parseFloat(e.target.value);
      equalizer.setBand(i, v);
      document.getElementById(`eq-v-${i}`).textContent = fmtGain(v);
      presetSel.value = '';
    });
  });

  // Presets
  presetSel.innerHTML = '<option value="">Custom</option>';
  equalizer.getPresetNames().forEach(name => {
    const opt = document.createElement('option');
    opt.value = name; opt.textContent = name;
    if (name === equalizer.currentPreset) opt.selected = true;
    presetSel.appendChild(opt);
  });

  presetSel.addEventListener('change', () => {
    if (presetSel.value) { equalizer.applyPreset(presetSel.value); refreshEQSliders(); }
  });

  document.getElementById('eq-reset')?.addEventListener('click', () => {
    equalizer.reset(); presetSel.value = 'Flat'; refreshEQSliders();
  });

  document.getElementById('eq-close')?.addEventListener('click', () => {
    document.getElementById('eq-panel').classList.remove('open');
  });
}

function refreshEQSliders() {
  equalizer.getBands().forEach((b, i) => {
    const sl = document.getElementById(`eq-sl-${i}`);
    const vl = document.getElementById(`eq-v-${i}`);
    if (sl) sl.value = b.gain;
    if (vl) vl.textContent = fmtGain(b.gain);
  });
}

// ── Playback Core ────────────────────────────────────────────────
async function playTrack(track, tracks, index) {
  if (!track) return;
  try {
    await player.loadTrack(track);
    await player.play();
    updateNowPlayingUI(track);
    updatePlayerBarUI(track);
    highlightPlaying(track);
    addToRecent(track);

    // Update titlebar
    const tb = document.getElementById('tb-now-playing');
    if (tb) tb.textContent = `${track.title || '?'} — ${track.artist || '?'}`;
  } catch(e) {
    console.error('playTrack error:', e);
    showToast('⚠ Cannot play: ' + (track.title || track.fileName || ''));
    setTimeout(() => { const n = playlist.next(); if (n) playTrack(n); }, 1200);
  }
}

function playFromList(tracks, index) {
  playlist.setQueue(tracks, index);
  const t = playlist.getCurrentTrack();
  if (t) playTrack(t);
}

function playFirstTrack() {
  const tracks = playlist.getPlaylist('default')?.tracks || [];
  if (tracks.length) playFromList(tracks, 0);
}

function handleTrackEnd() {
  if (playlist.repeatMode === 'one') { player.seek(0); player.play(); return; }
  // Check manual queue first
  if (playQueue.length > 0) {
    const next = playQueue.shift();
    renderQueueView();
    playTrack(next);
    return;
  }
  const next = playlist.next();
  if (next) playTrack(next);
  else { setPlayIcon(false); document.getElementById('art-wrap')?.classList.remove('playing'); }
}

// ── Recently Played ──────────────────────────────────────────────
function addToRecent(track) {
  recentlyPlayed = recentlyPlayed.filter(t => t.path !== track.path);
  recentlyPlayed.unshift({ ...track });
  if (recentlyPlayed.length > 100) recentlyPlayed.pop();
  try { localStorage.setItem('recently_played', JSON.stringify(recentlyPlayed.slice(0, 100))); } catch(e){}

  // Also update PlaylistManager recent
  const recent = playlist.getPlaylist('recent');
  if (recent) {
    recent.tracks = recent.tracks.filter(t => t.path !== track.path);
    recent.tracks.unshift(track);
    if (recent.tracks.length > 100) recent.tracks.pop();
    playlist._saveToStorage?.();
  }

  // If recent view is open, refresh it
  if (currentView === 'recent') renderTrackList(recentlyPlayed, 'recent-list', 'recent');
}

// ── Queue ────────────────────────────────────────────────────────
function addToQueue(track) {
  playQueue.push(track);
  renderQueueView();
  showToast(`Added to queue: ${track.title}`);
}

function renderQueueView() {
  const all = [...playQueue];
  const cur = player.currentTrack;
  if (cur) all.unshift(cur);
  renderTrackList(all, 'queue-list', 'queue');
}

// ── UI Updates ───────────────────────────────────────────────────
function updateNowPlayingUI(track) {
  document.getElementById('np-title').textContent = track.title || 'Unknown';
  document.getElementById('np-artist').textContent = track.artist || 'Unknown Artist';
  document.getElementById('np-album').textContent = track.album || '';

  const art = document.getElementById('np-art');
  if (track.coverArt) {
    art.src = track.coverArt;
    document.getElementById('np-bg').style.backgroundImage = `url(${track.coverArt})`;
  } else {
    art.src = 'assets/default-cover.jpg';
    document.getElementById('np-bg').style.backgroundImage = '';
  }

  // Badges
  const badges = document.getElementById('np-badges');
  badges.innerHTML = '';
  const ext = (track.path || '').split('.').pop().toUpperCase();
  if (ext) badges.innerHTML += `<span class="np-badge badge-fmt">${ext}</span>`;
  if (track.genre) badges.innerHTML += `<span class="np-badge badge-genre">${track.genre}</span>`;
  if (track.year) badges.innerHTML += `<span class="np-badge badge-year">${track.year}</span>`;

  // Fav
  const isFav = playlist.isFavorite(track);
  const npFav = document.getElementById('np-fav-btn');
  if (npFav) {
    npFav.classList.toggle('active', isFav);
    npFav.classList.toggle('fav-on', isFav);
  }
}

function updatePlayerBarUI(track) {
  document.getElementById('pb-title').textContent = track.title || 'Unknown';
  document.getElementById('pb-artist').textContent = track.artist || '—';
  const thumb = document.getElementById('pb-thumb');
  thumb.src = track.coverArt || 'assets/default-cover.jpg';

  const pbFav = document.getElementById('pb-fav-btn');
  const isFav = playlist.isFavorite(track);
  if (pbFav) { pbFav.classList.toggle('active', isFav); }
}

function updateTransportUI() {
  updateVolumeUI();
  document.getElementById('btn-shuffle').classList.toggle('on', playlist.shuffleMode);
  updateRepeatBtn(playlist.repeatMode);
}

function updateVolumeUI() {
  const pct = player.isMuted ? 0 : player.volume * 100;
  const fill = document.getElementById('vol-fill');
  const knob = document.getElementById('vol-knob');
  const slider = document.getElementById('vol-slider');
  if (fill) fill.style.width = pct + '%';
  if (knob) knob.style.left = pct + '%';
  if (slider) slider.value = Math.round(pct);

  const icon = document.getElementById('vol-icon');
  if (icon) {
    if (player.isMuted || pct === 0) {
      icon.innerHTML = '<polygon points="11,5 6,9 2,9 2,15 6,15 11,19"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>';
    } else if (pct < 50) {
      icon.innerHTML = '<polygon points="11,5 6,9 2,9 2,15 6,15 11,19"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>';
    } else {
      icon.innerHTML = '<polygon points="11,5 6,9 2,9 2,15 6,15 11,19"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>';
    }
  }
}

function updateRepeatBtn(mode) {
  const btn = document.getElementById('btn-repeat');
  if (!btn) return;
  btn.classList.toggle('on', mode !== 'none');
  btn.title = mode === 'one' ? 'Repeat: One' : mode === 'all' ? 'Repeat: All' : 'Repeat: Off';

  const svg = btn.querySelector('svg');
  if (!svg) return;
  if (mode === 'one') {
    svg.innerHTML = '<polyline points="17,1 21,5 17,9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7,23 3,19 7,15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><text x="11" y="14" font-size="6" fill="currentColor" text-anchor="middle" font-weight="bold">1</text>';
  } else {
    svg.innerHTML = '<polyline points="17,1 21,5 17,9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7,23 3,19 7,15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>';
  }
}

function highlightPlaying(track) {
  document.querySelectorAll('.track-row').forEach(el => el.classList.remove('playing'));
  const el = document.querySelector(`.track-row[data-path="${CSS.escape(track.path)}"]`);
  if (el) { el.classList.add('playing'); el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
}

// ── Track List Render ────────────────────────────────────────────
function renderTrackList(tracks, containerId, listType = 'default') {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!tracks || !tracks.length) {
    // Keep the existing empty state if present, else clear
    if (!container.querySelector('.empty-state')) container.innerHTML = '';
    return;
  }

  const curPath = player.currentTrack?.path;
  const frag = document.createDocumentFragment();

  tracks.forEach((track, i) => {
    const div = document.createElement('div');
    div.className = 'track-row' + (track.path === curPath ? ' playing' : '');
    div.dataset.path = track.path;
    div.dataset.index = i;
    div.dataset.list = listType;

    const isFav = playlist.isFavorite(track);
    const ext = (track.path || '').split('.').pop().toUpperCase();

    div.innerHTML = `
      <div class="tr-num">
        <span class="num-txt">${i + 1}</span>
        <div class="eq-anim">
          <span></span><span></span><span></span><span></span>
        </div>
      </div>
      <div class="tr-info">
        <div class="tr-title" title="${esc(track.title || track.fileName)}">${esc(track.title || track.fileName || 'Unknown')}</div>
        <div class="tr-artist">${esc(track.artist || 'Unknown Artist')} ${ext ? `<span style="color:var(--text-4);margin-left:4px">${ext}</span>` : ''}</div>
      </div>
      <div class="tr-album" title="${esc(track.album || '')}">${esc(track.album || '—')}</div>
      <div class="tr-genre">${esc(track.genre || '—')}</div>
      <div class="tr-dur">${fmtDur(track.duration)}</div>
      <button class="fav-btn ${isFav ? 'active' : ''}" data-path="${esc(track.path)}" title="Favorite">
        <svg viewBox="0 0 24 24" fill="${isFav ? 'var(--pink)' : 'none'}" stroke="currentColor" stroke-width="2">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
        </svg>
      </button>`;

    // Play on double-click
    div.addEventListener('dblclick', () => playFromList(tracks, i));

    // Right click
    div.addEventListener('contextmenu', e => {
      e.preventDefault();
      showCtxMenu(e, track, tracks, i);
    });

    // Fav button
    div.querySelector('.fav-btn').addEventListener('click', e => {
      e.stopPropagation();
      toggleFav(track, div.querySelector('.fav-btn'));
    });

    frag.appendChild(div);
  });

  container.innerHTML = '';
  container.appendChild(frag);
}

function toggleFav(track, btn) {
  const isFav = playlist.toggleFavorite(track);
  if (btn) {
    btn.classList.toggle('active', isFav);
    const path = btn.querySelector('path');
    if (path) path.setAttribute('fill', isFav ? 'var(--pink)' : 'none');
  }
  updateSidebarCounts();

  // Update NP fav button
  if (player.currentTrack?.path === track.path) {
    const npFav = document.getElementById('np-fav-btn');
    if (npFav) { npFav.classList.toggle('active', isFav); npFav.classList.toggle('fav-on', isFav); }
    const pbFav = document.getElementById('pb-fav-btn');
    if (pbFav) pbFav.classList.toggle('active', isFav);
  }
  showToast(isFav ? '❤ Added to Favorites' : 'Removed from Favorites');
}

// ── Views ─────────────────────────────────────────────────────────
function showView(id) {
  currentView = id;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const map = { nowplaying:'view-nowplaying', library:'view-library', favorites:'view-favorites', recent:'view-recent', queue:'view-queue', playlist:'view-playlist', settings:'view-settings' };
  const el = document.getElementById(map[id] || 'view-' + id);
  if (el) el.classList.add('active');

  // Populate on demand
  if (id === 'nowplaying') {
    // Force canvas to recalculate full size after view becomes visible
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (visualizer) visualizer._resize();
      });
    });
  } else if (id === 'favorites') renderTrackList(playlist.getPlaylist('favorites')?.tracks || [], 'favs-list', 'favorites');
  else if (id === 'recent') renderTrackList(recentlyPlayed, 'recent-list', 'recent');
  else if (id === 'queue') renderQueueView();
  else if (id === 'library') {
    const q = document.getElementById('search-input')?.value?.trim() || '';
    const tracks = q ? playlist.search(q) : (playlist.getPlaylist('default')?.tracks || []);
    renderTrackList(tracks, 'track-list');
  }
}

function showPlaylistView(id) {
  currentPlViewId = id;
  const pl = playlist.getPlaylist(id);
  if (!pl) return;
  document.getElementById('pl-view-title').textContent = pl.name;
  document.getElementById('btn-del-pl').style.display = ['default','favorites','recent'].includes(id) ? 'none' : '';
  renderTrackList(pl.tracks, 'pl-list', id);
  showView('playlist');
}

function navActivate(id) {
  document.querySelectorAll('.nav-item[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === id));
}

// ── Sidebar ───────────────────────────────────────────────────────
function renderSidebar() {
  const container = document.getElementById('sb-playlists');
  const custom = playlist.getAllPlaylists().filter(p => !['default','favorites','recent'].includes(p.id));

  if (!custom.length) {
    container.innerHTML = '<div style="padding:4px 10px;font-size:11px;color:var(--text-3)">No playlists</div>';
    return;
  }

  container.innerHTML = custom.map(p => `
    <div class="pl-sb-item" data-pl-id="${p.id}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span>
      <span class="pl-sb-count">${p.tracks.length}</span>
    </div>`).join('');

  container.querySelectorAll('.pl-sb-item').forEach(el => {
    el.addEventListener('click', () => { showPlaylistView(el.dataset.plId); navActivate(''); });
  });
}

function updateSidebarCounts() {
  const lib = document.getElementById('lib-count');
  const fav = document.getElementById('fav-count');
  if (lib) lib.textContent = playlist.getPlaylist('default')?.tracks.length || 0;
  if (fav) fav.textContent = playlist.getPlaylist('favorites')?.tracks.length || 0;
}

// ── Stats ──────────────────────────────────────────────────────────
function renderStats() {
  const s = playlist.getStats();
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('stat-tracks', s.totalTracks.toLocaleString());
  set('stat-artists', s.artists.toLocaleString());
  set('stat-albums', s.albums.toLocaleString());
  set('stat-time', fmtTotalDur(s.totalDuration));
  updateSidebarCounts();
  const empty = document.getElementById('empty-lib');
  if (empty) empty.style.display = s.totalTracks ? 'none' : 'flex';
}

// ── Add Music ──────────────────────────────────────────────────────
async function addFolder() {
  if (!window.electronAPI) return;
  const path = await window.electronAPI.openFolderDialog();
  if (!path) return;
  showScanOverlay(path, 0);
  await scanner.scanFolder(path);
}

async function addFiles() {
  if (!window.electronAPI) return;
  const paths = await window.electronAPI.openFileDialog();
  if (!paths?.length) return;
  showToast(`⏳ Loading ${paths.length} file(s)...`);
  const tracks = [];
  for (const p of paths) {
    try {
      const f = { path: p, name: p.split(/[/\\]/).pop() };
      tracks.push(await buildTrack(f));
    } catch(e) {}
  }
  if (!tracks.length) { showToast('No valid files'); return; }
  const added = playlist.addTracksToPlaylist('default', tracks);
  const all = playlist.getPlaylist('default').tracks;
  renderTrackList(all, 'track-list');
  renderStats(); updateSidebarCounts();
  showToast(`✓ Added ${added} track${added !== 1 ? 's' : ''}`);
  showView('library'); navActivate('library');
  if (!player.isPlaying) playFromList(all, all.length - added);
}

// ── Context Menu ───────────────────────────────────────────────────
function showCtxMenu(e, track, tracks, index) {
  ctxTrack = track; ctxTracks = tracks; ctxIndex = index;
  const menu = document.getElementById('ctx-menu');
  menu.classList.add('open');
  const x = Math.min(e.clientX, window.innerWidth - 190);
  const y = Math.min(e.clientY, window.innerHeight - 220);
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  const favTxt = document.getElementById('ctx-fav-txt');
  if (favTxt) favTxt.textContent = playlist.isFavorite(track) ? 'Remove from Favorites' : 'Add to Favorites';
}

function hideCtxMenu() { document.getElementById('ctx-menu').classList.remove('open'); ctxTrack = null; }

// ── Scan Overlay ───────────────────────────────────────────────────
function showScanOverlay(label, total) {
  document.getElementById('scan-path').textContent = label;
  document.getElementById('scan-stats').textContent = `Scanning... (${total} files)`;
  document.getElementById('scan-fill').style.width = '0%';
  document.getElementById('scan-overlay').classList.add('open');
}

function updateScanProgress(pct, found, total, file) {
  document.getElementById('scan-fill').style.width = Math.min(pct, 100) + '%';
  document.getElementById('scan-stats').textContent = `${found} tracks loaded (${Math.min(found + (total - found), total)} / ${total})`;
  if (file) document.getElementById('scan-file').textContent = file;
}

function hideScanOverlay() { document.getElementById('scan-overlay').classList.remove('open'); }

// ── Toast ──────────────────────────────────────────────────────────
function showToast(msg, dur = 2500) {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transition='opacity 0.3s'; setTimeout(() => t.remove(), 300); }, dur);
}

// ── Helpers ────────────────────────────────────────────────────────
function fmtDur(s) {
  if (!s || isNaN(s) || !isFinite(s)) return '0:00';
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${m}:${ss.toString().padStart(2,'0')}`;
}

function fmtTotalDur(s) {
  if (!s) return '0m';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

function fmtGain(g) { return (g > 0 ? '+' : '') + parseFloat(g).toFixed(1); }

function esc(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(31, h) + s.charCodeAt(i) | 0;
  return Math.abs(h);
}

function cleanName(n) {
  return n.replace(/\.[^/.]+$/, '').replace(/^\d+[\.\s\-_]+/, '').replace(/[_]+/g, ' ').trim();
}

function yieldUI() { return new Promise(r => setTimeout(r, 0)); }

// ── Boot ──────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', initApp);
