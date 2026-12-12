'use strict';

class RoomScreen {
  constructor(root, config, onMediaChange) {
    this.config = config;
    this.onMediaChange = onMediaChange;
    this.layer = null;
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
    this.credit = root.querySelector('.film-credit');
    this.creditTitle = root.querySelector('#film-title');
    this.creditCaption = root.querySelector('#film-caption');
    this.fullscreen.addEventListener('click', () => this.openFullscreen());
  }

  get video() {
    return this.layer?.video;
  }

  get failed() {
    return !this.layer || this.layer.failed;
  }

  setTrack(track) {
    const source = track.backgroundVideo || this.config.backgroundVideo;
    const compatible = track.compatibleVideo ||
      (source === this.config.backgroundVideo ? this.config.compatibleVideo : null);
    this.creditTitle.textContent = track.videoTitle || track.title;
    this.creditCaption.hidden = source !== this.config.backgroundVideo;
    this.setStatus('');
    const sources = this.preferCompatible ? [compatible, source] : [source, compatible];
    this.sources = [...new Set(sources.filter(Boolean))];
    this.load(0);
  }

  load(index, resumeTime = 0) {
    this.removeLayer();
    const source = this.sources[index];
    if (!source) {
      this.paint();
      this.onMediaChange();
      return;
    }

    const video = document.createElement('video');
    const layer = { video, source, failed: false };
    this.layer = layer;
    video.className = 'room-video';
    video.loop = video.muted = video.defaultMuted = video.playsInline = true;
    video.preload = 'auto';
    video.tabIndex = -1;

    if (resumeTime > 0) {
      video.addEventListener('loadedmetadata', () => {
        if (this.layer === layer && Number.isFinite(video.duration) && video.duration > 0) {
          video.currentTime = resumeTime % video.duration;
        }
      }, { once: true });
    }

    for (const event of ['loadeddata', 'canplay', 'seeked', 'waiting', 'play', 'playing', 'pause']) {
      video.addEventListener(event, change => {
        if (this.layer !== layer) return;
        this.paint();
        this.onMediaChange(change);
      });
    }
    const fail = () => {
      if (this.layer !== layer || layer.failed) return;
      if (this.sources[index + 1]) {
        this.load(index + 1, video.currentTime);
        return;
      }
      layer.failed = true;
      this.paint();
      this.onMediaChange();
    };
    video.addEventListener('error', fail);
    this.videoLayers.append(video);
    if (source.endsWith('.m3u8')) {
      this.attachStream(layer, fail).catch(fail);
    } else {
      video.src = source;
    }
    this.paint();
    this.onMediaChange();
  }

  async attachStream(layer, fail) {
    const { video, source } = layer;
    const { default: Hls } = await import('./vendor/hls/hls.light.mjs');
    if (this.layer !== layer) return;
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
  }

  removeLayer() {
    if (!this.layer) return;
    const { video, stream } = this.layer;
    this.layer = null;
    video.pause();
    stream?.destroy();
    video.removeAttribute('src');
    video.load();
    video.remove();
  }

  retry() {
    if (this.layer?.failed) this.load(0, this.video.currentTime);
  }

  paint() {
    const video = this.video;
    const ready = !this.failed && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
    this.placeholder.hidden = ready;
    this.credit.hidden = !ready;
    this.controls.hidden = !ready;
    this.fullscreen.hidden = !video || (!this.container.requestFullscreen && !video.webkitEnterFullscreen);
  }

  paintTransport(wantsPlayback) {
    const label = wantsPlayback ? 'Pause audio and video' : 'Play audio and video';
    this.toggle.setAttribute('aria-label', label);
    this.toggle.title = label;
    this.toggleIcon.setAttribute('href', wantsPlayback ? '#i-pause' : '#i-play');
    const placeholderLabel = this.failed ? 'Retry playback' : label;
    if (this.retryButton.textContent !== placeholderLabel) this.retryButton.textContent = placeholderLabel;
  }

  setStatus(message) {
    this.status.hidden = !message;
    if (this.status.textContent !== message) this.status.textContent = message;
  }

  async openFullscreen() {
    const video = this.video;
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
