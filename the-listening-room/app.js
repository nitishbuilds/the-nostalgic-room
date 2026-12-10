'use strict';

const $ = id => document.getElementById(id);
const config = window.ROOM_CONFIG;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const room = $('room');
const stage = $('stage');
const lightSwitch = $('room-lights');
const modeDialog = $('mode-dialog');
const trackList = $('tracks');
const tracks = config.tracks.map((track, index) => ({
  ...track,
  index,
  position: clamp(track.position, -1, 1),
}));
const audio = new RoomAudio(tracks.map(track => track.position));
const screenVideo = new RoomScreen(room, config, reduceMotion);
const home = nearestTrack(0).position;

let mode = 'pc';
let scene = null;
let look = home;
let target = home;
let frame = 0;
let previousFrameTime = 0;
let focused = null;
let drag = null;
let motionAttempt = 0;
let motionTimer = 0;
let motionCentre = null;
let lastMotion = null;
let motionOffset = 0;
let motionLook = 0;
let audioWanted = false;
let lightsOff = false;
let transportRequest = 0;
let focusRequest = 0;
let muted = false;

for (const track of tracks) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button track-button';
  button.setAttribute('aria-label', track.title);
  const details = document.createElement('span');
  details.className = 'track-details';
  const title = document.createElement('strong');
  title.textContent = track.title;
  const artist = document.createElement('span');
  artist.className = 'track-artist';
  artist.textContent = track.artist ?? '';
  details.append(title, artist);
  button.append(details);
  if (track.backgroundVideo) {
    const badge = document.createElement('span');
    badge.className = 'track-video';
    badge.title = 'Has its own video loop';
    badge.setAttribute('aria-hidden', 'true');
    badge.innerHTML = '<svg class="icon"><use href="#i-film"/></svg>';
    button.append(badge);
  }
  button.addEventListener('click', () => lookFromControl(track.position));
  track.button = button;
  trackList.append(button);
}

function nearestTrack(position) {
  return tracks.reduce((best, track) =>
    Math.abs(track.position - position) < Math.abs(best.position - position) ? track : best
  );
}

function renderLook() {
  if (!lightsOff) scene?.setLook(look);
  audio.setLook(look);
  paintThemeAndVideo();

  const nearest = nearestTrack(look);
  if (focused === nearest) return;
  focused = nearest;
  for (const track of tracks) track.button.setAttribute('aria-pressed', String(track === nearest));
  $('previous').disabled = nearest.index === 0;
  $('next').disabled = nearest.index === tracks.length - 1;
  $('now-title').textContent = nearest.title;
  $('now-artist').textContent = nearest.artist ?? '';

  if (!frame && target === look) keepTrackVisible(nearest.button);
  if (audioWanted) prepareFocusedAudio();
}

function keepTrackVisible(button) {
  const listBounds = trackList.getBoundingClientRect();
  const bounds = button.getBoundingClientRect();
  if (bounds.top < listBounds.top) trackList.scrollTop += bounds.top - listBounds.top - 3;
  else if (bounds.bottom > listBounds.bottom) trackList.scrollTop += bounds.bottom - listBounds.bottom + 3;
}

function paintThemeAndVideo() {
  const next = tracks.findIndex(track => track.position > look);
  const left = tracks[next < 0 ? tracks.length - 1 : Math.max(0, next - 1)];
  const right = tracks[next < 0 ? tracks.length - 1 : next];
  const fraction = right === left ? 0 : clamp((look - left.position) / (right.position - left.position), 0, 1);
  const mix = reduceMotion.matches ? Number(fraction > 0.5) : fraction ** 2 * (3 - 2 * fraction);
  const accent = config.theme?.accent ?? '#d3c2a2';
  const from = left.theme?.accent ?? accent;
  const to = right.theme?.accent ?? accent;
  document.documentElement.style.setProperty('--accent',
    from === to ? from : 'color-mix(in srgb, ' + from + ' ' + ((1 - mix) * 100).toFixed(2) + '%, ' + to + ')');
  screenVideo.setFocus(left, right, mix);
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
  else keepTrackVisible(focused.button);
}

function lookFromControl(position) {
  motionOffset = position - motionLook;
  setTarget(position);
}

function finishDrag(event) {
  if (drag?.id !== event.pointerId) return;
  drag = null;
  delete room.dataset.dragging;
}

window.addEventListener('pointerup', finishDrag);
window.addEventListener('pointercancel', finishDrag);
stage.addEventListener('lostpointercapture', event => {
  if (event.target === stage) finishDrag(event);
});

stage.addEventListener('pointerdown', event => {
  if (lightsOff || !event.isPrimary || event.button !== 0 || event.target.closest('button, label')) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: target, moved: false };
});

stage.addEventListener('pointermove', event => {
  if (lightsOff || !event.isPrimary || event.target.closest('button, label')) return;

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
    const offset = (event.clientX - bounds.left) / bounds.width;
    setTarget((offset - 0.5) * 2.2);
  }
});

function stepTrack(direction) {
  const index = clamp(nearestTrack(target).index + direction, 0, tracks.length - 1);
  lookFromControl(tracks[index].position);
}
$('previous').addEventListener('click', () => stepTrack(-1));
$('next').addEventListener('click', () => stepTrack(1));
window.addEventListener('keydown', event => {
  if (modeDialog.open || (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  stepTrack(event.key === 'ArrowRight' ? 1 : -1);
});

$('recenter').addEventListener('click', () => {
  motionCentre = lastMotion;
  motionOffset = home;
  motionLook = 0;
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
  if (lightsOff || mode !== 'phone' || modeDialog.open) return;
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
  motionCentre = lastMotion = null;
  motionLook = 0;
  motionOffset = target;
  room.dataset.mode = mode;
  modeDialog.close();
  $('mode-label').textContent = mode === 'phone' ? 'Phone' : 'PC';
  $('mode-icon').setAttribute('href', mode === 'phone' ? '#i-phone' : '#i-pc');
  $('mode-button').setAttribute('aria-label', 'Change exploration mode, currently ' + (mode === 'phone' ? 'Phone' : 'PC'));
  renderLook();
  screenVideo.syncPlayback();

  if (mode === 'phone') {
    setHint('Swipe to look around');
    enableOrientation(attempt);
  } else {
    setHint(window.matchMedia('(pointer: coarse)').matches
      ? 'Swipe or choose a track to look around'
      : 'Move your mouse, drag, or use the arrow keys');
  }
}

for (const option of modeDialog.querySelectorAll('[data-mode]')) {
  option.addEventListener('click', () => selectMode(option.dataset.mode));
}
$('mode-button').addEventListener('click', () => {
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

$('play').addEventListener('click', () => setAudioWanted(!audioWanted));

async function setAudioWanted(wanted) {
  if (wanted === audioWanted) return;
  const request = ++transportRequest;
  audioWanted = wanted;
  setRoomStatus('');
  paintTransport();

  if (!audioWanted) {
    ++focusRequest;
    await audio.pause()?.catch(() => {});
    return;
  }

  screenVideo.syncPlayback();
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
}

lightSwitch.addEventListener('click', () => {
  lightsOff = !lightsOff;
  room.toggleAttribute('data-lights-off', lightsOff);
  lightSwitch.setAttribute('aria-checked', String(!lightsOff));
  lightSwitch.title = lightsOff ? 'Turn room lights on' : 'Turn room lights off';
  $('recenter').disabled = lightsOff;
  scene?.setLights(!lightsOff);

  if (lightsOff) {
    target = look;
    cancelAnimationFrame(frame);
    frame = 0;
    if (drag) finishDrag({ pointerId: drag.id });
    screenVideo.startPlayback();
  } else {
    // In phone mode, the next sensor reading re-establishes the current direction.
    motionCentre = null;
    scene?.setLook(look);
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

reduceMotion.addEventListener('change', renderLook);
selectMode('pc');
applyVolume();

import('./room-scene.js?v=20261210-theater')
  .then(({ createRoomScene }) => {
    scene = createRoomScene(stage, $('room-canvas'), $('room-screen'));
    scene.setLook(look);
    scene.setLights(!lightsOff);
  })
  .catch(() => { /* Keep the native video and player usable without WebGL. */ });
