'use strict';

const $ = id => document.getElementById(id);
const config = window.ROOM_CONFIG;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const room = $('room');
const stage = $('stage');
const scene = $('scene');
const backdrop = $('backdrop') || scene;
const roomImage = $('room-image');
const playerCover = $('player-cover');
const roomIcon = './assets/room-icon.png';
const modeDialog = $('mode-dialog');
const tracks = config.tracks.map((defaults, index) => ({
  ...defaults,
  index,
  position: clamp(defaults.position, -1, 1),
  cover: defaults.cover || roomIcon,
}));
const audio = new RoomAudio(tracks.map(track => track.position));
const home = nearestTrack(0).position;
const cardSpacing = tracks.slice(1).reduce((gap, track, index) =>
  Math.min(gap, track.position - tracks[index].position), Infinity);

let mode = null;
let look = home;
let target = home;
let travel = 0;
let backdropTravel = 0;
let pointerOffset = null;
let frame = 0;
let previousFrameTime = 0;
let focused = null;
let drag = null;
let lastDragEnd = -Infinity;
let motionAttempt = 0;
let motionTimer = 0;
let motionCentre = null;
let lastMotion = null;
let motionOffset = 0;
let motionLook = 0;
let audioWanted = false;
let transportRequest = 0;
let focusRequest = 0;
let muted = false;

// Song cards and their matching controls share the same configuration.
$('customize-button')?.remove();
$('customize-dialog')?.remove();
$('compass-buttons').style.setProperty('--compass-hit', Math.min(100 / tracks.length, 25) + '%');
for (const track of tracks) {
  const label = 'Look toward ' + track.title;
  const card = $('card-template').content.firstElementChild.cloneNode(true);
  card.querySelector('img').src = track.cover;
  card.querySelector('.card-art').classList.toggle('default-art', track.cover === roomIcon);
  card.querySelector('.card-position').textContent = track.artist || '';
  card.querySelector('.card-title').textContent = track.title;
  card.setAttribute('aria-label', label);
  card.title = track.title;
  track.card = card;
  card.addEventListener('focus', () => {
    if (card.matches(':focus-visible')) lookFromControl(track.position);
  });
  card.addEventListener('click', event => {
    if (event.detail && performance.now() - lastDragEnd < 270) return;
    lookFromControl(track.position);
  });
  $('cards').append(card);

  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'button compass-button';
  marker.style.setProperty('--mark', mark(track.position));
  marker.setAttribute('aria-label', label);
  marker.title = track.title;
  marker.addEventListener('click', () => lookFromControl(track.position));
  track.marker = marker;
  $('compass-buttons').append(marker);
}

function nearestTrack(position) {
  return tracks.reduce((best, track) =>
    Math.abs(track.position - position) < Math.abs(best.position - position) ? track : best
  );
}

function resizeScene() {
  const { width, height } = stage.getBoundingClientRect();
  backdropTravel = Math.min(width * 0.06, 88);
  // Keep the song cards apart without over-zooming the backdrop.
  travel = Math.max(width * 0.34, height * 0.44, (tracks[0].card.offsetWidth + 18) / cardSpacing);
  if (mode) {
    const overscan = backdrop === scene ? travel : backdropTravel;
    backdrop.style.setProperty('--room-overscan', Math.ceil(2 * overscan + 4) + 'px');
  }
  for (const track of tracks) {
    track.card.style.setProperty('--card-offset', track.position * travel + 'px');
  }
  renderLook();
}

function mark(position) {
  return (position + 1) * 50 + '%';
}

function renderLook() {
  scene.style.setProperty('--room-shift', (-look * travel) + 'px');
  backdrop.style.setProperty('--backdrop-shift', (-look * backdropTravel) + 'px');
  $('compass-needle').style.setProperty('--look', mark(look));
  // Map the cursor into the moving scene so the nearest visible card wins.
  const soundLook = pointerOffset === null ? look : clamp(look + pointerOffset / travel, -1, 1);
  const distance = Number.isFinite(cardSpacing) ? cardSpacing : 1;
  for (const track of tracks) {
    const focus = 1 - clamp(Math.abs(track.position - soundLook) / (distance * 2.6), 0, 1);
    track.card.style.setProperty('--depth', focus.toFixed(3));
  }
  room.style.setProperty('--light-x', (50 + soundLook * 16) + '%');
  audio.setLook(soundLook);
  visuals.setLook(soundLook);

  const nearest = nearestTrack(soundLook);
  if (focused !== nearest) {
    focused = nearest;
    for (const track of tracks) {
      track.card.setAttribute('aria-pressed', String(track === nearest));
      track.marker.setAttribute('aria-pressed', String(track === nearest));
    }
    playerCover.src = nearest.cover;
    playerCover.closest('.now-playing').classList.toggle('default-art', nearest.cover === roomIcon);
    const title = $('now-title');
    title.textContent = nearest.title;
    if (!reduceMotion.matches && room.dataset.mode) {
      title.getAnimations().forEach(animation => animation.cancel());
      title.animate([
        { opacity: 0.25, transform: 'translateY(6px)', filter: 'blur(4px)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
      ], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    if (audioWanted) prepareFocusedAudio();
  }
}

function setTarget(value) {
  target = clamp(value, -1, 1);
  if (reduceMotion.matches) {
    look = target;
    renderLook();
  } else if (!frame) {
    if (target === look) {
      renderLook();
    } else {
      previousFrameTime = performance.now();
      frame = requestAnimationFrame(step);
    }
  }
}

function step(time) {
  frame = 0;
  const smoothing = 1 - Math.exp(-Math.max(1, time - previousFrameTime) / 95);
  previousFrameTime = time;
  look += (target - look) * smoothing;
  if (Math.abs(target - look) < 0.001 || reduceMotion.matches) look = target;
  renderLook();
  if (target !== look) frame = requestAnimationFrame(step);
}

function lookFromControl(position) {
  pointerOffset = null;
  motionOffset = position - motionLook;
  setTarget(position);
}

function finishDrag(event) {
  if (drag?.id !== event.pointerId) return;
  if (drag.moved) lastDragEnd = performance.now();
  drag = null;
  delete room.dataset.dragging;
}

window.addEventListener('pointerup', finishDrag);
window.addEventListener('pointercancel', finishDrag);
stage.addEventListener('lostpointercapture', event => {
  if (event.target === stage) finishDrag(event);
});

stage.addEventListener('pointerdown', event => {
  if (!mode || !event.isPrimary || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: target, moved: false };
});

stage.addEventListener('pointermove', event => {
  if (!mode || !event.isPrimary) return;

  if (drag?.id === event.pointerId) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true;
      stage.setPointerCapture(event.pointerId);
      room.dataset.dragging = '';
    }
    if (drag.moved) lookFromControl(clamp(drag.from - dx / (stage.clientWidth * 0.42), -1, 1));
    return;
  }

  if (mode === 'pc' && event.pointerType === 'mouse' && event.buttons === 0) {
    const bounds = stage.getBoundingClientRect();
    pointerOffset = event.clientX - bounds.left - bounds.width / 2;
    setTarget(pointerOffset / bounds.width * 2.3);
  }
});

window.addEventListener('keydown', event => {
  if (!mode || modeDialog.open || event.target instanceof HTMLInputElement) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();

  const nearestTarget = pointerOffset !== null ? focused.index : nearestTrack(target).index;
  const next = clamp(nearestTarget + (event.key === 'ArrowRight' ? 1 : -1), 0, tracks.length - 1);
  lookFromControl(tracks[next].position);
});

window.addEventListener('resize', resizeScene);
$('recenter').addEventListener('click', () => {
  motionCentre = lastMotion;
  motionOffset = home;
  motionLook = 0;
  pointerOffset = null;
  setTarget(home);
});

// Phone: calculate heading from the back of the device and roll from gravity.
const radians = degrees => degrees * Math.PI / 180;
const degrees = angle => angle * 180 / Math.PI;
const signedAngle = angle => ((angle + 540) % 360) - 180;

function readOrientation(event) {
  if (event.beta === null || event.gamma === null) return null;
  const beta = radians(event.beta);
  const gamma = radians(event.gamma);
  const alpha = radians(event.alpha ?? 0);
  const screenAngle = screen.orientation?.angle ?? window.orientation ?? 0;
  const screenTurn = radians(screenAngle);
  const x = -Math.cos(alpha) * Math.sin(gamma) - Math.sin(alpha) * Math.sin(beta) * Math.cos(gamma);
  const y = -Math.sin(alpha) * Math.sin(gamma) + Math.cos(alpha) * Math.sin(beta) * Math.cos(gamma);
  const slope = Math.cos(beta) * Math.sin(gamma) * Math.cos(screenTurn) + Math.sin(beta) * Math.sin(screenTurn);

  return {
    heading: event.alpha !== null && Math.hypot(x, y) >= 0.45 ? degrees(Math.atan2(x, y)) : null,
    roll: degrees(Math.asin(clamp(slope, -1, 1))),
    screenAngle,
  };
}

function onOrientation(event) {
  if (mode !== 'phone' || modeDialog.open) return;
  const motion = readOrientation(event);
  if (!motion) return;

  clearTimeout(motionTimer);
  setHint('Tilt or swipe to look around');
  lastMotion = motion;
  if (!motionCentre || motion.screenAngle !== motionCentre.screenAngle) {
    motionCentre = motion;
    motionOffset = target;
    motionLook = 0;
    return;
  }

  const turn = motion.heading !== null && motionCentre.heading !== null
    ? signedAngle(motion.heading - motionCentre.heading) / 32
    : 0;
  const tilt = (motion.roll - motionCentre.roll) / 27;
  const combined = Math.abs(turn) > Math.abs(tilt) ? turn : tilt;
  motionLook = Math.abs(combined) < 0.035 ? 0 : clamp(combined, -1, 1);
  if (!drag) setTarget(motionOffset + motionLook);
}

function setHint(message) {
  if ($('movement-hint').textContent !== message) $('movement-hint').textContent = message;
}

async function enableOrientation(attempt) {
  if (!window.DeviceOrientationEvent) {
    setHint('Swipe to look around');
    return;
  }

  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      // Safari requires this call to happen in the Phone button's tap handler.
      const permission = await DeviceOrientationEvent.requestPermission();
      if (attempt !== motionAttempt) return;
      if (permission !== 'granted') {
        setHint('Motion is off. Swipe to look around');
        return;
      }
    }

    window.addEventListener('deviceorientation', onOrientation);
    motionTimer = setTimeout(() => {
      if (attempt === motionAttempt && !lastMotion) setHint('Swipe to look around');
    }, 1500);
  } catch {
    if (attempt === motionAttempt) setHint('Motion is unavailable. Swipe to look around');
  }
}

function selectMode(selected) {
  const attempt = ++motionAttempt;
  clearTimeout(motionTimer);
  window.removeEventListener('deviceorientation', onOrientation);
  mode = selected;
  pointerOffset = null;
  motionCentre = lastMotion = null;
  motionLook = 0;
  motionOffset = target;
  room.dataset.mode = mode;
  modeDialog.close();
  $('header-actions').hidden = $('cards').hidden = $('hud').hidden = false;
  $('mode-label').textContent = mode === 'phone' ? 'Phone' : 'PC';
  $('mode-icon').setAttribute('href', mode === 'phone' ? '#i-phone' : '#i-pc');
  $('mode-button').setAttribute('aria-label', 'Change exploration mode, currently ' + (mode === 'phone' ? 'Phone' : 'PC'));
  resizeScene();
  visuals.retryPlayback();

  if (mode === 'phone') {
    setHint('Swipe to look around');
    enableOrientation(attempt);
  } else {
    setHint('Move your mouse, drag, or use the arrow keys');
  }
}

for (const option of modeDialog.querySelectorAll('[data-mode]')) {
  option.addEventListener('click', () => selectMode(option.dataset.mode));
}
modeDialog.addEventListener('cancel', event => { if (!mode) event.preventDefault(); });
$('mode-button').addEventListener('click', () => {
  $('close-mode').hidden = false;
  for (const option of modeDialog.querySelectorAll('[data-mode]')) {
    option.setAttribute('aria-pressed', String(option.dataset.mode === mode));
  }
  modeDialog.showModal();
});
$('close-mode').addEventListener('click', () => modeDialog.close());

// Playback is independent of navigation. Mode changes never touch the audio graph.
function paintTransport() {
  const label = audioWanted ? 'Pause' : 'Play';
  $('play').setAttribute('aria-label', label);
  $('play').title = label;
  $('play-icon').setAttribute('href', audioWanted ? '#i-pause' : '#i-play');
  room.toggleAttribute('data-playing', audioWanted && audio.started && audio.context?.state === 'running');
}

function loadTrack(track) {
  const channel = audio.channels[track.index];
  if (channel.buffer || channel.voice) return Promise.resolve(true);
  if (track.download) return track.download.promise;

  const controller = new AbortController();
  const download = { controller };
  track.download = download;
  download.promise = fetch(track.file, { signal: controller.signal })
    .then(response => {
      if (!response.ok) throw new Error('Audio download failed.');
      return response.arrayBuffer();
    })
    .then(bytes => controller.signal.aborted ? null : audio.decode(bytes))
    .then(buffer => {
      if (!buffer || controller.signal.aborted) return false;
      audio.setBuffer(track.index, buffer);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      if (track.download === download) track.download = null;
    });
  return download.promise;
}

async function prepareFocusedAudio() {
  const request = ++focusRequest;
  const selected = focused;
  const neighbours = tracks.slice(Math.max(0, selected.index - 1), selected.index + 2);
  setRoomStatus('');

  // Keep the selected track and its neighbours ready without decoding the full playlist.
  for (const track of tracks) {
    if (neighbours.includes(track)) continue;
    track.download?.controller.abort();
    track.download = null;
    audio.setBuffer(track.index, null);
  }

  const loaded = await loadTrack(selected);
  if (request !== focusRequest || !audioWanted) return;
  if (!loaded) {
    if (!audio.started) {
      audioWanted = false;
      audio.pause()?.catch(() => {});
    }
    setRoomStatus('Could not load “' + selected.title + '”.');
    paintTransport();
    return;
  }

  audio.start();
  paintTransport();
  for (const track of neighbours) {
    if (track !== selected) loadTrack(track);
  }
}

$('play').addEventListener('click', async () => {
  const request = ++transportRequest;
  audioWanted = !audioWanted;
  setRoomStatus('');
  paintTransport();

  if (!audioWanted) {
    ++focusRequest;
    await audio.pause()?.catch(() => {});
    return;
  }

  visuals.retryPlayback();
  try {
    const resumed = audio.resume();
    audio.context.onstatechange = () => {
      if (audioWanted && audio.context.state === 'interrupted') {
        audioWanted = false;
        ++transportRequest;
        ++focusRequest;
      }
      paintTransport();
    };
    await resumed;
    if (request === transportRequest) prepareFocusedAudio();
  } catch {
    if (request !== transportRequest) return;
    audioWanted = false;
    setRoomStatus('Could not start audio. Tap Play to try again.');
    paintTransport();
  }
});

function applyVolume() {
  const volume = Number($('volume').value);
  audio.setMaster(volume / 100, muted);
  $('volume').style.setProperty('--volume-level', volume + '%');
  $('mute').setAttribute('aria-pressed', String(muted));
  $('mute').title = muted ? 'Unmute' : 'Mute';
  $('mute-icon').setAttribute('href', muted || volume === 0 ? '#i-mute' : '#i-volume');
}
$('mute').addEventListener('click', () => {
  muted = !muted;
  applyVolume();
});
$('volume').addEventListener('input', applyVolume);

function setRoomStatus(message) {
  const status = $('room-status');
  status.textContent = message;
  status.hidden = !message;
}

class RoomVisuals {
  constructor() {
    this.layers = new Map();
    this.wanted = new Map();
    this.lastVisible = null;
    this.baseTheme = { surface: '#20150f', accent: '#f2af76', ...config.theme };
    this.previousLook = null;
  }

  setLook(position) {
    const reduced = reduceMotion.matches;
    if (this.previousLook === position && this.reduced === reduced) return;
    this.previousLook = position;
    this.reduced = reduced;

    const last = tracks.length - 1;
    const next = tracks.findIndex(track => track.position > position);
    const left = tracks[next === -1 ? last : Math.max(0, next - 1)];
    const right = tracks[next === -1 ? last : next];
    const distance = right.position - left.position;
    const fraction = distance > 0 ? clamp((position - left.position) / distance, 0, 1) : 0;
    const mix = reduced ? Number(fraction > 0.5) : fraction ** 2 * (3 - 2 * fraction);

    for (const key of ['surface', 'accent']) {
      const from = left.theme?.[key] ?? this.baseTheme[key];
      const to = right.theme?.[key] ?? this.baseTheme[key];
      document.documentElement.style.setProperty('--' + key,
        from === to ? from : `color-mix(in srgb, ${from} ${(100 * (1 - mix)).toFixed(2)}%, ${to})`);
    }

    if (reduced) {
      this.wanted = new Map();
      this.lastVisible = null;
    } else {
      const leftVideo = left.backgroundVideo || config.backgroundVideo || '';
      const rightVideo = right.backgroundVideo || config.backgroundVideo || '';
      this.wanted = leftVideo === rightVideo
        ? new Map([[leftVideo, 1]])
        : new Map([[leftVideo, 1 - mix], [rightVideo, mix]]);
      for (const source of this.wanted.keys()) {
        if (source && !this.layers.has(source)) this.loadVideo(source);
      }
    }
    this.paintVideos();
  }

  loadVideo(source) {
    const video = document.createElement('video');
    const layer = { video, ready: false, failed: false };
    this.layers.set(source, layer);
    video.className = 'room-video';
    video.loop = video.muted = video.defaultMuted = video.playsInline = true;
    video.setAttribute('aria-hidden', 'true');
    video.addEventListener('playing', () => {
      layer.ready = true;
      video.dataset.playing = '';
      this.paintVideos();
    });
    video.addEventListener('error', () => {
      layer.failed = true;
      layer.ready = false;
      delete video.dataset.playing;
      this.paintVideos();
    });
    backdrop.append(video);
    video.src = source;
    video.play().catch(() => {});
  }

  paintVideos() {
    const ready = [];
    let total = 0;
    for (const [source, weight] of this.wanted) {
      if (!weight) continue;
      const layer = this.layers.get(source);
      if (!source || layer.failed) {
        total += weight; // The photo is the bottom layer.
      } else if (layer.ready) {
        ready.push({ source, weight });
        total += weight;
      }
    }

    // Hold the last frame if all requested videos are still loading.
    if (!total && this.wanted.size && this.lastVisible) {
      const previous = this.layers.get(this.lastVisible);
      if (previous?.ready) {
        ready.push({ source: this.lastVisible, weight: 1 });
        total = 1;
      }
    }
    const visible = new Map();
    for (let index = ready.length - 1; index >= 0; index--) {
      const { source, weight } = ready[index];
      // Source-over composition gives each video its requested share of the image.
      visible.set(source, { opacity: Math.min(1, weight / total), order: index + 1 });
      total -= weight;
    }
    this.lastVisible = ready.reduce((best, entry) => !best || entry.weight > best.weight ? entry : best, null)?.source ?? null;

    for (const [source, layer] of this.layers) {
      const appearance = visible.get(source);
      if (!this.wanted.has(source) && !appearance) {
        this.layers.delete(source);
        layer.video.pause();
        layer.video.removeAttribute('src');
        layer.video.load();
        layer.video.remove();
      } else {
        layer.video.style.opacity = appearance?.opacity ?? 0;
        layer.video.style.zIndex = appearance?.order ?? 0;
      }
    }
  }

  retryPlayback() {
    for (const { video, failed } of this.layers.values()) {
      if (video.paused && !failed) video.play().catch(() => {});
    }
  }
}

roomImage.src = config.background;
const visuals = new RoomVisuals();
reduceMotion.addEventListener('change', renderLook);
resizeScene();
applyVolume();
$('mode-heading').tabIndex = -1;
modeDialog.showModal();
$('mode-heading').focus({ preventScroll: true });
