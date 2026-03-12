/**
 * KeyboardShortcuts.js - Keyboard Shortcut Handling
 */

class KeyboardShortcuts {
  constructor() {
    this.shortcuts = new Map();
    this.enabled = true;
    this._bindEvents();
  }

  _bindEvents() {
    document.addEventListener('keydown', (e) => this._handleKeyDown(e));
  }

  _handleKeyDown(e) {
    if (!this.enabled) return;
    
    // Ignore shortcuts when typing in input fields
    const tag = e.target.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target.contentEditable === 'true') {
      return;
    }

    const key = this._getKeyString(e);
    const handler = this.shortcuts.get(key);
    
    if (handler) {
      e.preventDefault();
      handler(e);
    }
  }

  _getKeyString(e) {
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('ctrl');
    if (e.altKey) parts.push('alt');
    if (e.shiftKey) parts.push('shift');
    parts.push(e.key.toLowerCase());
    return parts.join('+');
  }

  register(keys, handler, description = '') {
    if (Array.isArray(keys)) {
      keys.forEach(k => this.shortcuts.set(k.toLowerCase(), handler));
    } else {
      this.shortcuts.set(keys.toLowerCase(), handler);
    }
  }

  unregister(keys) {
    if (Array.isArray(keys)) {
      keys.forEach(k => this.shortcuts.delete(k.toLowerCase()));
    } else {
      this.shortcuts.delete(keys.toLowerCase());
    }
  }

  enable() { this.enabled = true; }
  disable() { this.enabled = false; }
}

window.KeyboardShortcuts = KeyboardShortcuts;
