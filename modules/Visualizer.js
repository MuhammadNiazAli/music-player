/**
 * Visualizer.js - Audio Visualizations
 */

class Visualizer {
  constructor(canvas) {
    this.canvas = canvas;
    if (!canvas) return;
    this.ctx = canvas.getContext('2d');
    this.analyser = null;
    this.animationId = null;
    this.isRunning = false;
    this.mode = 'bars'; // bars, wave, circle, particles
    this.colorScheme = 'neon';
    this.sensitivity = 1.5;
    this.particles = [];
    this.particleCount = 80;

    this._initParticles();
    this._bindResize();
  }

  _bindResize() {
    // Always observe the #view-nowplaying container for correct full dimensions
    const container = document.getElementById('view-nowplaying') || this.canvas.parentElement;
    if (!container) return;
    
    const ro = new ResizeObserver(() => this._resize());
    ro.observe(container);
    window.addEventListener('resize', () => this._resize());
    this._resize();
  }

  _resize() {
    // Use the actual view container dimensions for full-size canvas
    const container = document.getElementById('view-nowplaying') || this.canvas.parentElement;
    if (!container) return;
    
    const w = container.clientWidth;
    const h = container.clientHeight;
    
    if (w > 0 && h > 0) {
      this.canvas.width = w;
      this.canvas.height = h;
      this._initParticles(); // Re-init particles with new dimensions
    }
  }

  _initParticles() {
    this.particles = [];
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        x: Math.random() * (this.canvas.width || 400),
        y: Math.random() * (this.canvas.height || 200),
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.5,
        size: Math.random() * 3 + 1,
        opacity: Math.random() * 0.5 + 0.2,
        hue: Math.random() * 360
      });
    }
  }

  setAnalyser(analyser) {
    this.analyser = analyser;
  }

  setMode(mode) {
    this.mode = mode;
  }

  setColorScheme(scheme) {
    this.colorScheme = scheme;
  }

  _getColors(value, index, total) {
    const schemes = {
      neon: (v, i, t) => {
        const hue = (i / t) * 200 + 180; // Cyan to purple
        const l = 40 + v * 30;
        return `hsl(${hue}, 100%, ${l}%)`;
      },
      fire: (v, i, t) => {
        const hue = v * 60; // Red to yellow
        return `hsl(${hue}, 100%, ${30 + v * 30}%)`;
      },
      ocean: (v, i, t) => {
        const hue = 180 + (i / t) * 60;
        return `hsl(${hue}, 80%, ${30 + v * 40}%)`;
      },
      rainbow: (v, i, t) => {
        const hue = (i / t) * 360;
        return `hsl(${hue}, 90%, ${30 + v * 30}%)`;
      },
      monochrome: (v, i, t) => {
        const l = Math.round(v * 100);
        return `rgb(${l}, ${l}, ${l})`;
      }
    };

    const fn = schemes[this.colorScheme] || schemes.neon;
    return fn(value, index, total);
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this._animate();
  }

  stop() {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    this._clearCanvas();
  }

  _clearCanvas() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.fillStyle = 'rgba(8, 8, 16, 0.8)';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  _animate() {
    if (!this.isRunning) return;
    this.animationId = requestAnimationFrame(() => this._animate());

    const w = this.canvas.width;
    const h = this.canvas.height;

    // Fade effect
    this.ctx.fillStyle = 'rgba(8, 8, 16, 0.2)';
    this.ctx.fillRect(0, 0, w, h);

    let data;
    if (this.analyser) {
      if (this.mode === 'wave') {
        data = new Uint8Array(this.analyser.fftSize);
        this.analyser.getByteTimeDomainData(data);
      } else {
        data = new Uint8Array(this.analyser.frequencyBinCount);
        this.analyser.getByteFrequencyData(data);
      }
    } else {
      // Demo mode when no analyser
      const len = 128;
      data = new Uint8Array(len);
      const t = Date.now() / 1000;
      for (let i = 0; i < len; i++) {
        data[i] = Math.max(0, Math.min(255, 
          128 + Math.sin(t * 2 + i * 0.2) * 40 + 
          Math.sin(t * 3 + i * 0.1) * 20 +
          Math.random() * 10
        ));
      }
    }

    switch (this.mode) {
      case 'bars': this._drawBars(data); break;
      case 'wave': this._drawWave(data); break;
      case 'circle': this._drawCircle(data); break;
      case 'particles': this._drawParticles(data); break;
      case 'mirror': this._drawMirror(data); break;
      default: this._drawBars(data);
    }
  }

  _drawBars(data) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const barCount = Math.min(data.length, 80);
    const barWidth = (w / barCount) - 1;
    const step = Math.floor(data.length / barCount);

    for (let i = 0; i < barCount; i++) {
      const value = (data[i * step] / 255) * this.sensitivity;
      const barH = Math.min(value * h * 0.9, h);
      const x = i * (barWidth + 1);
      const y = h - barH;

      const color = this._getColors(value, i, barCount);
      
      // Bar glow
      this.ctx.shadowBlur = 8;
      this.ctx.shadowColor = color;
      
      // Gradient bar
      const gradient = this.ctx.createLinearGradient(x, y, x, h);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'rgba(0,0,0,0.1)');
      
      this.ctx.fillStyle = gradient;
      this.ctx.fillRect(x, y, barWidth, barH);
      
      // Top cap
      this.ctx.fillStyle = '#ffffff';
      this.ctx.fillRect(x, y - 2, barWidth, 2);
    }
    
    this.ctx.shadowBlur = 0;
  }

  _drawWave(data) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    
    this.ctx.beginPath();
    this.ctx.lineWidth = 2;
    
    const sliceWidth = w / data.length;
    let x = 0;

    for (let i = 0; i < data.length; i++) {
      const v = (data[i] / 128.0) * this.sensitivity;
      const y = (v * h) / 2;

      if (i === 0) {
        this.ctx.moveTo(x, y);
      } else {
        this.ctx.lineTo(x, y);
      }
      x += sliceWidth;
    }

    this.ctx.lineTo(w, h / 2);
    
    const color = this._getColors(0.8, 0, 1);
    this.ctx.strokeStyle = color;
    this.ctx.shadowBlur = 15;
    this.ctx.shadowColor = color;
    this.ctx.stroke();
    this.ctx.shadowBlur = 0;
  }

  _drawCircle(data) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.25;
    const barCount = Math.min(data.length, 120);
    const step = Math.floor(data.length / barCount);

    for (let i = 0; i < barCount; i++) {
      const value = (data[i * step] / 255) * this.sensitivity;
      const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
      const barH = value * radius * 0.8;
      
      const x1 = cx + Math.cos(angle) * radius;
      const y1 = cy + Math.sin(angle) * radius;
      const x2 = cx + Math.cos(angle) * (radius + barH);
      const y2 = cy + Math.sin(angle) * (radius + barH);

      const color = this._getColors(value, i, barCount);
      this.ctx.beginPath();
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = (2 * Math.PI * radius) / barCount * 0.7;
      this.ctx.shadowBlur = 5;
      this.ctx.shadowColor = color;
      this.ctx.moveTo(x1, y1);
      this.ctx.lineTo(x2, y2);
      this.ctx.stroke();
    }
    
    // Center circle
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, radius * 0.2, 0, Math.PI * 2);
    const avgVal = data.reduce((a, b) => a + b, 0) / data.length / 255;
    const centerColor = this._getColors(avgVal, 0, 1);
    this.ctx.fillStyle = centerColor;
    this.ctx.shadowBlur = 20;
    this.ctx.shadowColor = centerColor;
    this.ctx.fill();
    this.ctx.shadowBlur = 0;
  }

  _drawParticles(data) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const avgVolume = data.reduce((a, b) => a + b, 0) / data.length / 255;

    this.particles.forEach(p => {
      // Update position
      p.x += p.vx * (1 + avgVolume * 3);
      p.y += p.vy * (1 + avgVolume * 3);
      
      // Bounce
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;
      
      // Pulse with music
      const size = p.size * (1 + avgVolume * 4);
      p.hue = (p.hue + 0.5) % 360;
      
      const color = `hsla(${p.hue}, 90%, 60%, ${p.opacity + avgVolume * 0.5})`;
      
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      this.ctx.fillStyle = color;
      this.ctx.shadowBlur = 10;
      this.ctx.shadowColor = color;
      this.ctx.fill();
    });
    
    this.ctx.shadowBlur = 0;
  }

  _drawMirror(data) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const barCount = Math.min(data.length, 60);
    const barWidth = (w / barCount / 2) - 1;
    const step = Math.floor(data.length / barCount);

    for (let i = 0; i < barCount; i++) {
      const value = (data[i * step] / 255) * this.sensitivity;
      const barH = Math.min(value * h * 0.45, h * 0.45);
      
      const xLeft = (w / 2) - (i + 1) * (barWidth + 1);
      const xRight = (w / 2) + i * (barWidth + 1);
      
      const color = this._getColors(value, i, barCount);
      
      this.ctx.shadowBlur = 8;
      this.ctx.shadowColor = color;
      
      const gradL = this.ctx.createLinearGradient(xLeft, h/2 - barH, xLeft, h/2 + barH);
      gradL.addColorStop(0, 'rgba(0,0,0,0)');
      gradL.addColorStop(0.5, color);
      gradL.addColorStop(1, 'rgba(0,0,0,0)');
      
      this.ctx.fillStyle = gradL;
      this.ctx.fillRect(xLeft, h/2 - barH, barWidth, barH * 2);
      this.ctx.fillStyle = gradL;
      this.ctx.fillRect(xRight, h/2 - barH, barWidth, barH * 2);
    }
    this.ctx.shadowBlur = 0;
  }
}

window.Visualizer = Visualizer;
