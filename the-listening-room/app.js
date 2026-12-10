'use strict';

const $ = id => document.getElementById(id);
const config = window.ROOM_CONFIG;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const room = $('room');
const stage = $('stage');
const scene = $('scene');
const roomImage = $('room-image');
const modeDialog = $('mode-dialog');
const customizeDialog = $('customize-dialog');
const tracks = config.tracks.map((defaults, index) => ({
  defaults,
  position: clamp(defaults.position, -1, 1),
  label: ['Left', 'Centre', 'Right'][index],
  title: defaults.title,
  fileRequest: 0,
  customAudio: false,
}));
const audio = new RoomAudio(tracks.map(track => track.position));

let mode = null;
let look = 0;
let target = 0;
let travel = 0;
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
let muted = false;
let cancelBackgroundLoad = null;
let backgroundObjectUrl = null;
let backgroundVideo = null;
let backgroundError = '';
let transportError = '';

// Song cards and their matching controls share the same configuration.
for (const [index, track] of tracks.entries()) {
  const card = $('card-template').content.firstElementChild.cloneNode(true);
  card.querySelector('img').src = track.defaults.cover;
  card.querySelector('.card-position').textContent = track.label;
  track.cardTitle = card.querySelector('.card-title');
  track.card = card;
  card.addEventListener('click', event => {
    if (event.detail && performance.now() - lastDragEnd < 270) return;
    lookFromControl(track.position);
  });
  $('cards').append(card);

  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'button compass-button';
  marker.style.setProperty('--mark', mark(track.position));
  marker.addEventListener('click', () => lookFromControl(track.position));
  track.marker = marker;
  $('compass-buttons').append(marker);

  const setting = $('track-setting-template').content.firstElementChild.cloneNode(true);
  setting.querySelector('h3').textContent = track.label;
  track.titleInput = setting.querySelector('input[type=text]');
  track.titleInput.value = track.title;
  track.titleInput.setAttribute('aria-label', track.label + ' song title');
  track.titleInput.addEventListener('input', () => {
    track.title = track.titleInput.value.trim() || track.defaults.title;
    updateTitle(track);
  });
  track.fileInput = setting.querySelector('input[type=file]');
  track.fileInput.setAttribute('aria-label', 'Replace ' + track.label.toLowerCase() + ' audio');
  track.fileInput.addEventListener('change', () => {
    const file = track.fileInput.files[0];
    if (file) replaceTrack(track, index, file);
    track.fileInput.value = '';
  });
  track.filename = setting.querySelector('.filename');
  track.filename.textContent = basename(track.defaults.file);
  track.error = setting.querySelector('.file-error');
  $('track-settings').append(setting);
  updateTitle(track);

  // Start fetching now. Decode after a user interaction opens the audio context.
  track.download = fetch(track.defaults.file)
    .then(response => {
      if (!response.ok) throw new Error('Audio download failed.');
      return response.arrayBuffer();
    })
    .catch(() => null);
}

function basename(path) {
  return path.split('/').at(-1);
}

function updateTitle(track) {
  track.cardTitle.textContent = track.title;
  const label = 'Look toward ' + track.title + ' (' + track.label.toLowerCase() + ')';
  track.card.setAttribute('aria-label', label);
  track.card.title = track.title;
  track.marker.setAttribute('aria-label', label);
  track.marker.title = track.title;
  if (track === focused) $('now-title').textContent = track.title;
}

// Camera: the image and cards are children of the same moving element.
function resizeScene() {
  const { width, height } = stage.getBoundingClientRect();
  travel = Math.max(width * 0.34, height * 0.44);
  if (mode) {
    // Overscan on both sides by at least the maximum camera travel.
    scene.style.setProperty('--room-overscan', Math.ceil(2 * travel + 4) + 'px');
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
  $('compass-needle').style.setProperty('--look', mark(look));
  // Map the cursor into the moving scene so the nearest visible card wins.
  const soundLook = pointerOffset === null ? look : clamp(look + pointerOffset / travel, -1, 1);
  audio.setLook(soundLook);

  const nearest = tracks.reduce((best, track) =>
    Math.abs(track.position - soundLook) < Math.abs(best.position - soundLook) ? track : best
  );
  if (focused !== nearest) {
    focused = nearest;
    for (const track of tracks) {
      track.card.setAttribute('aria-pressed', String(track === nearest));
      track.marker.setAttribute('aria-pressed', String(track === nearest));
    }
    $('player-cover').src = nearest.defaults.cover;
    $('now-title').textContent = nearest.title;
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
  if (!mode || modeDialog.open || customizeDialog.open || event.target instanceof HTMLInputElement) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();

  const nearestTarget = pointerOffset !== null ? tracks.indexOf(focused) : tracks.reduce((best, track, index) =>
    Math.abs(track.position - target) < Math.abs(tracks[best].position - target) ? index : best, 0
  );
  const next = clamp(nearestTarget + (event.key === 'ArrowRight' ? 1 : -1), 0, tracks.length - 1);
  lookFromControl(tracks[next].position);
});

window.addEventListener('resize', resizeScene);
$('recenter').addEventListener('click', () => {
  motionCentre = lastMotion;
  motionOffset = 0;
  motionLook = 0;
  pointerOffset = null;
  setTarget(0);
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
  if (mode !== 'phone' || modeDialog.open || customizeDialog.open) return;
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
  syncBackgroundMotion();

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
$('customize-button').addEventListener('click', () => customizeDialog.showModal());
$('close-customize').addEventListener('click', () => customizeDialog.close());

// Playback is independent of navigation. Mode changes never touch the audio graph.
function paintTransport() {
  const label = audioWanted ? 'Pause' : 'Play';
  $('play').setAttribute('aria-label', label);
  $('play').title = label;
  $('play-icon').setAttribute('href', audioWanted ? '#i-pause' : '#i-play');
  room.toggleAttribute('data-playing', audioWanted && audio.started && audio.context?.state === 'running');
}

function prepareDefaultAudio() {
  return Promise.all(tracks.map(async (track, index) => {
    if (!track.demoBuffer) {
      track.demoBuffer = track.download.then(bytes => bytes && audio.decode(bytes)).catch(() => null);
    }
    const buffer = await track.demoBuffer;
    track.defaultError = buffer ? '' : 'Could not load ' + basename(track.defaults.file) + ' (' + track.label + ').';
    if (buffer && !track.customAudio) audio.setBuffer(index, buffer);
    updateRoomStatus();
  }));
}

$('play').addEventListener('click', async () => {
  const request = ++transportRequest;
  audioWanted = !audioWanted;
  transportError = '';
  updateRoomStatus();
  paintTransport();

  if (!audioWanted) {
    await audio.pause()?.catch(() => {});
    return;
  }

  try {
    const resumed = audio.resume();
    audio.context.onstatechange = () => {
      if (audio.started && audioWanted && audio.context.state === 'interrupted') {
        audioWanted = false;
        ++transportRequest;
      }
      paintTransport();
    };
    await Promise.all([resumed, prepareDefaultAudio()]);
    if (request !== transportRequest) return;
    if (!audio.start()) throw new Error('No tracks could be played.');
  } catch {
    if (request !== transportRequest) return;
    audioWanted = false;
    transportError = 'Could not start audio. Tap Play to try again.';
    updateRoomStatus();
  }
  paintTransport();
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

// Local files stay in memory. Apply a replacement only after the browser opens it.
function showMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function updateRoomStatus() {
  const trackErrors = tracks.filter(track => !track.customAudio).map(track => track.defaultError);
  showMessage($('room-status'), [backgroundError, ...trackErrors, transportError].filter(Boolean).join(' '));
}

async function replaceTrack(track, index, file) {
  const request = ++track.fileRequest;
  const previousName = track.filename.textContent;
  showMessage(track.error, '');
  $('customize-status').textContent = '';

  try {
    const buffer = await audio.decode(await file.arrayBuffer());
    if (request !== track.fileRequest) return;
    track.customAudio = true;
    track.filename.textContent = file.name;
    audio.setBuffer(index, buffer);
    updateRoomStatus();
  } catch {
    if (request !== track.fileRequest) return;
    showMessage(track.error, 'Could not play “' + file.name + '”. ' + previousName + ' is still selected.');
  }
}

function syncBackgroundMotion() {
  if (!backgroundVideo) return;
  if (reduceMotion.matches) {
    backgroundVideo.pause();
    delete backgroundVideo.dataset.playing;
  } else {
    backgroundVideo.play().catch(() => {
      // The room photo stays visible if the browser blocks autoplay.
    });
  }
}

function unloadBackgroundVideo(video) {
  video.pause();
  video.removeAttribute('src');
  video.load();
  video.remove();
}

function setBackground(url, { file, video = false } = {}) {
  cancelBackgroundLoad?.();
  showMessage($('background-error'), '');

  const media = video ? document.createElement('video') : new Image();
  const readyEvent = video ? 'loadedmetadata' : 'load';
  if (video) {
    media.className = 'room-video';
    media.preload = 'metadata';
    media.loop = media.muted = media.defaultMuted = media.playsInline = true;
    media.setAttribute('aria-hidden', 'true');
  }

  function clearListeners() {
    media.removeEventListener(readyEvent, apply);
    media.removeEventListener('error', fail);
    cancelBackgroundLoad = null;
  }

  function cancel() {
    clearListeners();
    if (video) unloadBackgroundVideo(media);
    if (file) URL.revokeObjectURL(url);
  }

  function fail() {
    cancel();
    if (file) {
      showMessage($('background-error'), 'Could not open “' + file.name + '”. The current background is still in use.');
    } else {
      backgroundError = 'Could not load the default background, ' + basename(url) + '.';
      updateRoomStatus();
    }
  }

  function apply() {
    if (video && !media.videoWidth) {
      fail();
      return;
    }
    clearListeners();
    if (backgroundVideo) unloadBackgroundVideo(backgroundVideo);
    roomImage.src = video ? config.background : url;
    backgroundVideo = video ? media : null;
    if (video) {
      media.addEventListener('playing', () => { media.dataset.playing = ''; });
      media.addEventListener('error', () => { delete media.dataset.playing; });
      roomImage.after(media);
      syncBackgroundMotion();
    }
    if (backgroundObjectUrl) URL.revokeObjectURL(backgroundObjectUrl);
    backgroundObjectUrl = file ? url : null;
    $('background-file').textContent = file?.name ?? basename(url);
    backgroundError = '';
    updateRoomStatus();
  }

  cancelBackgroundLoad = cancel;
  media.addEventListener(readyEvent, apply);
  media.addEventListener('error', fail);
  media.src = url;
}

function setDefaultBackground() {
  if (config.backgroundVideo) {
    if (!roomImage.hasAttribute('src')) roomImage.src = config.background;
    setBackground(config.backgroundVideo, { video: true });
  } else {
    setBackground(config.background);
  }
}

reduceMotion.addEventListener('change', syncBackgroundMotion);
$('background-input').addEventListener('change', event => {
  const file = event.target.files[0];
  if (file) {
    $('customize-status').textContent = '';
    const video = file.type.startsWith('video/') || /\.(mp4|webm)$/i.test(file.name);
    setBackground(URL.createObjectURL(file), { file, video });
  }
  event.target.value = '';
});

$('restore').addEventListener('click', () => {
  setDefaultBackground();
  for (const track of tracks) {
    ++track.fileRequest;
    track.customAudio = false;
    track.title = track.defaults.title;
    track.titleInput.value = track.title;
    track.filename.textContent = basename(track.defaults.file);
    showMessage(track.error, '');
    updateTitle(track);
  }
  if (audio.context) prepareDefaultAudio();
  $('customize-status').textContent = 'Room defaults restored.';
  updateRoomStatus();
});

setDefaultBackground();
resizeScene();
applyVolume();
$('mode-heading').tabIndex = -1;
modeDialog.showModal();
$('mode-heading').focus({ preventScroll: true });
