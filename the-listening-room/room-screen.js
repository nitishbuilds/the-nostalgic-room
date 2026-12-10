'use strict';

class RoomScreen {
  constructor(root, config, reducedMotion) {
    this.root = root;
    this.config = config;
    this.reducedMotion = reducedMotion;
    this.layers = new Map();
    this.wanted = new Map();
    this.active = null;
    this.localSource = null;
    this.userPaused = null;
    this.container = root.querySelector('#room-screen');
    this.videoLayers = root.querySelector('#video-layers');
    this.placeholder = root.querySelector('#film-placeholder');
    this.status = root.querySelector('#film-status');
    this.toggle = root.querySelector('#film-toggle');
    this.toggleIcon = root.querySelector('#film-toggle-icon');
    this.fullscreen = root.querySelector('#film-fullscreen');
    this.controls = root.querySelector('#film-controls');
    this.fileInput = root.querySelector('#film-file');
    this.credit = root.querySelector('.film-credit');
    this.creditTitle = root.querySelector('#film-title');
    this.creditCaption = root.querySelector('#film-caption');
    this.defaultCredit = this.creditTitle.textContent;
    this.trackCredits = new Map(config.tracks.filter(track => track.backgroundVideo && track.backgroundVideo !== config.backgroundVideo)
      .map(track => [track.backgroundVideo, track.videoTitle || track.title]));

    this.toggle.addEventListener('click', () => {
      this.userPaused = !this.paused;
      this.syncPlayback();
    });
    this.fullscreen.addEventListener('click', () => this.openFullscreen());
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files[0];
      if (!file) return;
      const previousSource = this.localSource;
      this.localSource = URL.createObjectURL(file);
      this.setFocus(this.left, this.right, this.mix);
      if (previousSource) URL.revokeObjectURL(previousSource);
    });
    reducedMotion.addEventListener('change', () => this.syncPlayback());
  }

  get paused() {
    return this.userPaused ?? this.reducedMotion.matches;
  }

  setFocus(left, right, mix) {
    this.left = left;
    this.right = right;
    this.mix = mix;
    const leftSource = this.localSource || left.backgroundVideo || this.config.backgroundVideo || '';
    const rightSource = this.localSource || right.backgroundVideo || this.config.backgroundVideo || '';
    const wanted = leftSource === rightSource || mix <= 0
      ? new Map([[leftSource, 1]])
      : new Map(mix >= 1 ? [[rightSource, 1]] : [[leftSource, 1 - mix], [rightSource, mix]]);
    const sameSources = wanted.size === this.wanted.size && [...wanted.keys()].every(source => this.wanted.has(source));
    if (sameSources && [...wanted].every(([source, weight]) => weight === this.wanted.get(source))) return;
    this.wanted = wanted;
    if (!sameSources) {
      for (const source of wanted.keys()) {
        if (source && !this.layers.has(source)) this.load(source);
      }
    }
    this.paint();
  }

  load(source) {
    const video = document.createElement('video');
    const layer = { video, ready: false, failed: false };
    this.layers.set(source, layer);
    video.className = 'room-video';
    video.loop = video.muted = video.defaultMuted = video.playsInline = true;
    video.preload = 'auto';
    video.tabIndex = -1;
    video.addEventListener('loadeddata', () => {
      layer.ready = true;
      this.paint();
    });
    video.addEventListener('playing', () => {
      layer.ready = true;
      this.paint();
    });
    const fail = () => {
      if (layer.failed || !video.isConnected) return;
      layer.failed = true;
      layer.ready = false;
      layer.stream?.destroy();
      layer.stream = null;
      this.paint();
    };
    video.addEventListener('error', fail);
    this.videoLayers.append(video);
    if (source.endsWith('.m3u8')) {
      this.attachStream(source, layer, fail).catch(fail);
    } else {
      video.src = source;
      if (!this.paused) this.play(video);
    }
  }

  async attachStream(source, layer, fail) {
    const { video } = layer;
    const { default: Hls } = await import('./vendor/hls/hls.light.mjs');
    if (!video.isConnected) return;
    if (Hls.isSupported()) {
      const stream = new Hls({ enableWorker: false, maxBufferLength: 14, backBufferLength: 14 });
      layer.stream = stream;
      stream.on(Hls.Events.ERROR, (_event, error) => {
        if (error.fatal) fail();
      });
      stream.loadSource(source);
      stream.attachMedia(video);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = source;
    } else {
      throw new Error('Streaming is unavailable.');
    }
    if (!this.paused) this.play(video);
  }

  paint() {
    const visible = [...this.wanted].filter(([source]) => this.layers.get(source)?.ready);
    const loading = [...this.wanted].some(([source]) => source && !this.layers.get(source)?.failed);
    if (!visible.length && loading && this.layers.get(this.active)?.ready) visible.push([this.active, 1]);
    const previousSource = this.active;
    this.active = visible.reduce((best, entry) => !best || entry[1] > best[1] ? entry : best, null)?.[0] ?? null;

    if (previousSource !== this.active) {
      const title = this.trackCredits.get(this.active);
      this.credit.hidden = !this.active || this.active === this.localSource;
      this.creditTitle.textContent = title ?? this.defaultCredit;
      this.creditCaption.hidden = Boolean(title);
    }

    // Source-over composition gives both videos their requested share during a crossfade.
    const total = visible.reduce((sum, entry) => sum + entry[1], 0);
    const appearance = new Map(visible.map(([source, weight], index) => [source, {
      opacity: index === 0 ? 1 : weight / total,
      order: index + 1,
    }]));
    for (const [source, layer] of this.layers) {
      if (!this.wanted.has(source) && !appearance.has(source)) {
        this.layers.delete(source);
        layer.video.pause();
        layer.stream?.destroy();
        layer.video.removeAttribute('src');
        layer.video.load();
        layer.video.remove();
      } else {
        layer.video.style.opacity = appearance.get(source)?.opacity ?? 0;
        layer.video.style.zIndex = appearance.get(source)?.order ?? 0;
      }
    }

    this.placeholder.hidden = Boolean(this.active) || loading;
    this.controls.hidden = !this.active;
    const video = this.layers.get(this.active)?.video;
    this.fullscreen.hidden = !video || (!this.container.requestFullscreen && !video.webkitEnterFullscreen);
    if (!loading && !this.active && [...this.wanted.keys()].some(Boolean)) {
      this.setStatus('This browser could not play the concert video.');
    } else {
      this.setStatus('');
    }
  }

  setStatus(message) {
    this.status.hidden = !message;
    if (this.status.textContent !== message) this.status.textContent = message;
  }

  play(video) {
    video.play().catch(error => {
      if (error.name !== 'NotAllowedError' || !video.isConnected) return;
      this.userPaused = true;
      this.syncPlayback();
    });
  }

  startPlayback() {
    this.userPaused = false;
    this.syncPlayback();
  }

  syncPlayback() {
    for (const { video, failed } of this.layers.values()) {
      if (this.paused) video.pause();
      else if (!failed && video.paused) this.play(video);
    }
    const label = this.paused ? 'Play video' : 'Pause video';
    this.toggle.setAttribute('aria-label', label);
    this.toggle.title = label;
    this.toggleIcon.setAttribute('href', this.paused ? '#i-play' : '#i-pause');
  }

  async openFullscreen() {
    const video = this.layers.get(this.active)?.video;
    if (!video) return;
    try {
      if (this.container.requestFullscreen) await this.container.requestFullscreen();
      else video.webkitEnterFullscreen?.();
    } catch {
      if (video.webkitSupportsFullscreen) {
        video.webkitEnterFullscreen();
      } else {
        this.setStatus('Fullscreen is unavailable in this browser.');
      }
    }
  }
}
