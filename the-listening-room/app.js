'use strict';

const $ = id => document.getElementById(id);
const config = window.ROOM_CONFIG;
const room = $('room');
const stage = $('stage');
const lightSwitch = $('room-lights');
const trackList = $('tracks');
const tracks = config.tracks;
const audio = $('playlist-audio');
const screenVideo = new RoomScreen(room, config, mediaChanged);
const home = tracks.reduce((best, track) =>
  Math.abs(track.position) < Math.abs(best.position) ? track : best
);

let scene = null;
let audioContext;
let analyser = null;
let focused = null;
let lightsOff = false;
let wantsPlayback = false;
let playingPair = false;
let playRequest = 0;

// Create one tap for the existing audio element, even across track changes.
async function enableSpeakerAudio() {
  if (!window.AudioContext) return;
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state !== 'running') await audioContext.resume();
    if (analyser || audioContext.state !== 'running') return;
    const tap = audioContext.createAnalyser();
    tap.fftSize = 2048;
    tap.smoothingTimeConstant = .24;
    const source = audioContext.createMediaElementSource(audio);
    source.connect(audioContext.destination);
    source.connect(tap);
    analyser = tap;
    syncRoomEffects();
  } catch {
    // Native playback remains available when Web Audio is unavailable.
  }
}

function syncRoomEffects() {
  const playing = room.hasAttribute('data-playing');
  const audible = playing && !audio.muted && audio.volume > 0;
  scene?.setPlayback(playing, audible ? analyser : null, focused.title);
}

audio.addEventListener('volumechange', syncRoomEffects);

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
  button.addEventListener('click', () => playTrack(track));
  track.button = button;
  trackList.append(button);
}

function selectTrack(track) {
  if (focused === track) return;
  wantsPlayback = false;
  pauseMedia();
  focused = track;
  audio.src = track.file;
  setRoomStatus('');
  for (const entry of tracks) entry.button.setAttribute('aria-pressed', String(entry === track));
  const index = tracks.indexOf(track);
  $('previous').disabled = index === 0;
  $('next').disabled = index === tracks.length - 1;
  $('now-title').textContent = track.title;
  $('now-artist').textContent = track.artist ?? '';
  document.documentElement.style.setProperty('--accent', track.theme?.accent ?? config.theme?.accent ?? '#d3c2a2');
  screenVideo.setTrack(track);
  keepTrackVisible(track.button);
  paintTransport();
}

function keepTrackVisible(button) {
  const listBounds = trackList.getBoundingClientRect();
  const bounds = button.getBoundingClientRect();
  if (bounds.top < listBounds.top) trackList.scrollTop += bounds.top - listBounds.top - 3;
  else if (bounds.bottom > listBounds.bottom) trackList.scrollTop += bounds.bottom - listBounds.bottom + 3;
}

function playTrack(track) {
  selectTrack(track);
  startPlayback();
}

function stepTrack(direction) {
  const next = tracks[tracks.indexOf(focused) + direction];
  if (next) playTrack(next);
}

$('previous').addEventListener('click', () => stepTrack(-1));
$('next').addEventListener('click', () => stepTrack(1));

function paintTransport() {
  const label = wantsPlayback ? 'Pause' : 'Play';
  $('play').setAttribute('aria-label', label);
  $('play').title = label;
  $('play-icon').setAttribute('href', wantsPlayback ? '#i-pause' : '#i-play');
  screenVideo.paintTransport(wantsPlayback);
  room.toggleAttribute('data-playing', playingPair && !audio.paused && !screenVideo.video.paused);
  syncRoomEffects();
}

function pauseMedia() {
  ++playRequest;
  playingPair = false;
  audio.pause();
  screenVideo.video?.pause();
}

function mediaReady(media) {
  return media && !media.seeking && media.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
}

function updatePlayback() {
  const video = screenVideo.video;
  if (audio.error || screenVideo.failed) {
    wantsPlayback = false;
    setRoomStatus(audio.error
      ? 'Could not load the audio. Tap Play to retry.'
      : 'Could not load the video. Tap Play to retry.');
  }
  if (!wantsPlayback) {
    pauseMedia();
  } else if (!mediaReady(audio) || !mediaReady(video)) {
    pauseMedia();
    setRoomStatus('Loading audio and video…');
  } else if (!playingPair) {
    const request = ++playRequest;
    playingPair = true;
    setRoomStatus('');
    Promise.all([audio.play(), video.play()]).catch(() => {
      if (request !== playRequest) return;
      wantsPlayback = false;
      pauseMedia();
      paintTransport();
      setRoomStatus('Could not start playback. Tap Play to try again.');
    });
  }
  paintTransport();
}

function mediaChanged(event) {
  // Native media controls can also be used in fullscreen.
  if (event?.type === 'pause' && playingPair && event.target.paused && !audio.ended) {
    wantsPlayback = false;
  } else if (event?.type === 'play' && !event.target.paused && !audio.ended) {
    wantsPlayback = true;
  }
  updatePlayback();
}

function startPlayback() {
  enableSpeakerAudio();
  if (audio.ended) {
    audio.currentTime = 0;
    if (screenVideo.video?.readyState >= HTMLMediaElement.HAVE_METADATA) {
      screenVideo.video.currentTime = 0;
    }
  }
  if (audio.error) audio.load();
  screenVideo.retry();
  wantsPlayback = true;
  updatePlayback();
}

function togglePlayback() {
  if (wantsPlayback) {
    wantsPlayback = false;
    setRoomStatus('');
    updatePlayback();
  } else {
    startPlayback();
  }
}

$('play').addEventListener('click', togglePlayback);
$('film-toggle').addEventListener('click', togglePlayback);
$('film-retry').addEventListener('click', togglePlayback);
for (const event of ['canplay', 'seeked', 'play', 'playing', 'pause', 'waiting', 'error']) {
  audio.addEventListener(event, mediaChanged);
}
audio.addEventListener('ended', () => {
  if (wantsPlayback && focused !== tracks.at(-1)) {
    stepTrack(1);
  } else {
    wantsPlayback = false;
    updatePlayback();
  }
});

lightSwitch.addEventListener('click', () => {
  lightsOff = !lightsOff;
  room.toggleAttribute('data-lights-off', lightsOff);
  lightSwitch.setAttribute('aria-checked', String(!lightsOff));
  lightSwitch.title = lightsOff ? 'Turn room lights on' : 'Turn room lights off';
  scene?.setLights(!lightsOff);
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
  syncRoomEffects();
}
$('mute').addEventListener('click', () => {
  audio.muted = !audio.muted;
  applyVolume();
});
$('volume').addEventListener('input', applyVolume);

function setRoomStatus(message) {
  const status = $('room-status');
  if (status.textContent !== message) status.textContent = message;
  status.hidden = !message;
}

selectTrack(home);
applyVolume();

import('./room-scene.js?v=20261212-track-display')
  .then(({ createRoomScene }) => {
    scene = createRoomScene(stage, $('room-canvas'), $('room-screen'), audio);
    scene.setLights(!lightsOff);
    syncRoomEffects();
  })
  .catch(() => { /* Keep the native video and player usable without WebGL. */ });
