'use strict';

const $ = id => document.getElementById(id);
const config = window.ROOM_CONFIG;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const room = $('room');
const stage = $('stage');
const lightSwitch = $('room-lights');
const trackList = $('tracks');
const tracks = config.tracks;
const audio = $('playlist-audio');
const screenVideo = new RoomScreen(room, config, reduceMotion);
const home = tracks.reduce((best, track) =>
  Math.abs(track.position) < Math.abs(best.position) ? track : best
);

let scene = null;
let focused = null;
let lightsOff = false;
let playRequest = 0;

$('about-open').addEventListener('click', () => $('about-room').showModal());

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
  button.addEventListener('click', () => {
    selectTrack(track);
    playAudio();
    screenVideo.startPlayback();
  });
  track.button = button;
  trackList.append(button);
}

function selectTrack(track) {
  if (focused === track) return;
  focused = track;
  ++playRequest;
  audio.src = track.file;
  setRoomStatus('');
  for (const entry of tracks) entry.button.setAttribute('aria-pressed', String(entry === track));
  const index = tracks.indexOf(track);
  $('previous').disabled = index === 0;
  $('next').disabled = index === tracks.length - 1;
  $('now-title').textContent = track.title;
  $('now-artist').textContent = track.artist ?? '';
  document.documentElement.style.setProperty('--accent', track.theme?.accent ?? config.theme?.accent ?? '#d3c2a2');
  screenVideo.setFocus(track, track, 0);
  keepTrackVisible(track.button);
  paintTransport();
}

function keepTrackVisible(button) {
  const listBounds = trackList.getBoundingClientRect();
  const bounds = button.getBoundingClientRect();
  if (bounds.top < listBounds.top) trackList.scrollTop += bounds.top - listBounds.top - 3;
  else if (bounds.bottom > listBounds.bottom) trackList.scrollTop += bounds.bottom - listBounds.bottom + 3;
}

function stepTrack(direction, shouldPlay = !audio.paused) {
  const next = tracks[tracks.indexOf(focused) + direction];
  if (!next) return;
  selectTrack(next);
  if (shouldPlay) playAudio();
  screenVideo.startPlayback();
}

$('previous').addEventListener('click', () => stepTrack(-1));
$('next').addEventListener('click', () => stepTrack(1));

function paintTransport() {
  const playing = !audio.paused && !audio.ended;
  const label = playing ? 'Pause' : 'Play';
  $('play').setAttribute('aria-label', label);
  $('play').title = label;
  $('play-icon').setAttribute('href', playing ? '#i-pause' : '#i-play');
  room.toggleAttribute('data-playing', playing && audio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
}

function playAudio() {
  const request = ++playRequest;
  setRoomStatus('');
  audio.play().catch(error => {
    if (request !== playRequest || error.name === 'AbortError') return;
    setRoomStatus('Could not play “' + focused.title + '”. Tap Play to try again.');
    paintTransport();
  });
  paintTransport();
}

$('play').addEventListener('click', () => {
  if (audio.paused || audio.ended) {
    if (audio.error) audio.load();
    screenVideo.syncPlayback();
    playAudio();
  } else {
    ++playRequest;
    audio.pause();
    paintTransport();
  }
});
for (const event of ['play', 'playing', 'pause', 'waiting', 'emptied']) {
  audio.addEventListener(event, paintTransport);
}
audio.addEventListener('ended', () => {
  paintTransport();
  stepTrack(1, true);
});
audio.addEventListener('error', () => {
  if (audio.error) setRoomStatus('Could not load “' + focused.title + '”. Tap Play to try again.');
  paintTransport();
});

lightSwitch.addEventListener('click', () => {
  lightsOff = !lightsOff;
  room.toggleAttribute('data-lights-off', lightsOff);
  lightSwitch.setAttribute('aria-checked', String(!lightsOff));
  lightSwitch.title = lightsOff ? 'Turn room lights on' : 'Turn room lights off';
  scene?.setLights(!lightsOff);
  if (lightsOff) screenVideo.startPlayback();
});

function applyVolume() {
  const slider = $('volume');
  const level = Number(slider.value) / 100;
  try {
    audio.volume = level;
    if (Math.abs(audio.volume - level) > .01) slider.hidden = true;
  } catch {
    slider.hidden = true;
  }
  slider.style.setProperty('--volume-level', slider.value + '%');
  $('mute').setAttribute('aria-pressed', String(audio.muted));
  $('mute').title = audio.muted ? 'Unmute' : 'Mute';
  $('mute-icon').setAttribute('href', audio.muted || audio.volume === 0 ? '#i-mute' : '#i-volume');
  $('mute').setAttribute('aria-label', audio.muted ? 'Unmute' : 'Mute');
}
$('mute').addEventListener('click', () => {
  audio.muted = !audio.muted;
  applyVolume();
});
$('volume').addEventListener('input', applyVolume);

function setRoomStatus(message) {
  const status = $('room-status');
  status.textContent = message;
  status.hidden = !message;
}

selectTrack(home);
applyVolume();

import('./room-scene.js?v=20261211-video')
  .then(({ createRoomScene }) => {
    scene = createRoomScene(stage, $('room-canvas'), $('room-screen'));
    scene.setLights(!lightsOff);
  })
  .catch(() => { /* Keep the native video and player usable without WebGL. */ });
