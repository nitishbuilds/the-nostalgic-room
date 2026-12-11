'use strict';

class RoomScreen {
  constructor(root, config, reducedMotion) {
    this.root = root;
    this.config = config;
    this.reducedMotion = reducedMotion;
    this.layers = new Map();
    this.wanted = new Map();
    this.active = null;
    this.userPaused = null;
    this.container = root.querySelector('#room-screen');
    this.videoLayers = root.querySelector('#video-layers');
    this.placeholder = root.querySelector('#film-placeholder');
    this.status = root.querySelector('#film-status');
    this.toggle = root.querySelector('#film-toggle');
    this.toggleIcon = root.querySelector('#film-toggle-icon');
    this.fullscreen = root.querySelector('#film-fullscreen');
    this.controls = root.querySelector('#film-controls');
    this.retryButton = root.querySelector('#film-retry');
    // Browsers on iOS share the device's media decoder, including in-app browsers.
    this.preferCompatible = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    this.compatibleVideos = new Map([config, ...config.tracks]
      .filter(item => item.backgroundVideo && item.compatibleVideo)
      .map(item => [item.backgroundVideo, item.compatibleVideo]));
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
    this.retryButton.addEventListener('click', () => {
      this.userPaused = false;
      for (const source of this.wanted.keys()) {
        const layer = this.layers.get(source);
        if (!layer?.failed) continue;
        this.removeLayer(source, layer);
        this.load(source);
      }
      this.syncPlayback();
      this.paint();
    });
    reducedMotion.addEventListener('change', () => this.syncPlayback());
  }

  get paused() {
    return this.userPaused ?? this.reducedMotion.matches;
  }

  setFocus(left, right, mix) {
    const leftSource = left.backgroundVideo || this.config.backgroundVideo || '';
    const rightSource = right.backgroundVideo || this.config.backgroundVideo || '';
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
    const compatible = this.compatibleVideos.get(source);
    const layer = { video, compatible, url: null, ready: false, failed: false };
    this.layers.set(source, layer);
    video.className = 'room-video';
    video.loop = video.muted = video.defaultMuted = video.playsInline = true;
    video.preload = 'auto';
    video.tabIndex = -1;
    const ready = () => {
      layer.ready = true;
      this.paint();
    };
    video.addEventListener('loadeddata', ready);
    video.addEventListener('playing', ready);
    video.addEventListener('error', () => {
      if (video.error && layer.url) this.recover(layer, layer.url);
    });
    this.videoLayers.append(video);
    this.openSource(layer, (this.preferCompatible && compatible) || source);
  }

  openSource(layer, url) {
    const { video } = layer;
    layer.url = url;
    if (url.endsWith('.m3u8')) {
      const fail = () => this.recover(layer, url);
      this.attachStream(url, layer, fail).catch(fail);
    } else {
      video.src = url;
      if (!this.paused) this.play(video);
    }
  }

  recover(layer, url) {
    if (layer.failed || !layer.video.isConnected || layer.url !== url) return;
    layer.ready = false;
    const stream = layer.stream;
    layer.stream = null;
    const alternate = layer.compatible && layer.compatible !== url;
    layer.url = null;
    layer.failed = !alternate;
    stream?.destroy();
    if (alternate) this.openSource(layer, layer.compatible);
    this.paint();
  }

  async attachStream(source, layer, fail) {
    const { video } = layer;
    const { default: Hls } = await import('./vendor/hls/hls.light.mjs');
    if (!video.isConnected || layer.url !== source) return;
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

  removeLayer(source, layer) {
    this.layers.delete(source);
    layer.video.remove();
    layer.video.pause();
    layer.stream?.destroy();
    layer.video.removeAttribute('src');
    layer.video.load();
  }

  paint() {
    const visible = [...this.wanted].filter(([source]) => this.layers.get(source)?.ready);
    const loading = [...this.wanted].some(([source]) => source && !this.layers.get(source)?.failed);
    if (!visible.length && loading && this.layers.get(this.active)?.ready) visible.push([this.active, 1]);
    const previousSource = this.active;
    this.active = visible.reduce((best, entry) => !best || entry[1] > best[1] ? entry : best, null)?.[0] ?? null;

    if (previousSource !== this.active) {
      const title = this.trackCredits.get(this.active);
      this.credit.hidden = !this.active;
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
        this.removeLayer(source, layer);
      } else {
        layer.video.style.opacity = appearance.get(source)?.opacity ?? 0;
        layer.video.style.zIndex = appearance.get(source)?.order ?? 0;
      }
    }

    this.placeholder.hidden = Boolean(this.active);
    const retryLabel = loading ? 'Play video' : 'Retry video';
    if (this.retryButton.textContent !== retryLabel) this.retryButton.textContent = retryLabel;
    this.controls.hidden = !this.active;
    const video = this.layers.get(this.active)?.video;
    this.fullscreen.hidden = !video || (!this.container.requestFullscreen && !video.webkitEnterFullscreen);
    if (!loading && !this.active && [...this.wanted.keys()].some(Boolean)) {
      this.setStatus('The video could not load. Tap Retry video to try again.');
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
