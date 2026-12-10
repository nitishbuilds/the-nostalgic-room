'use strict';

class RoomAudio {
  constructor(positions) {
    this.channels = positions.map(position => ({ position, buffer: null, voice: null }));
    this.context = null;
    this.started = false;
    this.look = 0;
    this.volume = 0.7;
    this.muted = false;
  }

  open() {
    if (this.context) return this.context;

    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) throw new Error('Web Audio is unavailable.');
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(context.destination);

    for (const channel of this.channels) {
      channel.filter = context.createBiquadFilter();
      channel.filter.type = 'lowpass';
      channel.filter.Q.value = 0.25;
      channel.level = context.createGain();
      channel.filter.connect(channel.level);

      if (context.createStereoPanner) {
        channel.panner = context.createStereoPanner();
        channel.level.connect(channel.panner);
        channel.panner.connect(this.master);
      } else {
        channel.level.connect(this.master);
      }
    }

    this.setLook(this.look, true);
    return context;
  }

  resume() {
    return this.open().resume();
  }

  pause() {
    return this.context?.suspend();
  }

  decode(bytes) {
    return this.open().decodeAudioData(bytes);
  }

  setBuffer(index, buffer) {
    const channel = this.channels[index];
    if (channel.buffer === buffer) return;
    channel.buffer = buffer;
    if (this.started) this.startVoice(channel, this.context.currentTime + 0.025);
  }

  start() {
    if (this.started) return true;
    if (!this.channels.some(channel => channel.buffer)) return false;

    this.origin = this.context.currentTime + 0.035;
    for (const channel of this.channels) {
      if (channel.buffer) this.startVoice(channel, this.origin);
    }
    this.started = true;
    return true;
  }

  startVoice(channel, when) {
    const source = this.context.createBufferSource();
    source.buffer = channel.buffer;
    source.loop = true;
    const fade = this.context.createGain();
    source.connect(fade);
    fade.connect(channel.filter);

    // Use the room's running clock so a replacement joins at the matching loop offset.
    const offset = Math.max(0, when - this.origin) % channel.buffer.duration;
    fade.gain.setValueAtTime(0, when);
    fade.gain.linearRampToValueAtTime(1, when + 0.075);
    source.start(when, offset);

    if (channel.voice) {
      const previous = channel.voice;
      previous.fade.gain.cancelScheduledValues(when);
      previous.fade.gain.setValueAtTime(previous.fade.gain.value, when);
      previous.fade.gain.linearRampToValueAtTime(0, when + 0.075);
      previous.source.onended = () => {
        previous.source.disconnect();
        previous.fade.disconnect();
      };
      previous.source.stop(when + 0.08);
    }
    channel.voice = { source, fade };
  }

  setLook(look, immediate = false) {
    this.look = look;
    if (!this.context) return;
    const now = this.context.currentTime;

    for (const channel of this.channels) {
      const direction = channel.position - look;
      const distance = Math.abs(direction);
      // A soft curve leaves some room sound audible between and beyond the songs.
      const closeness = Math.exp(-0.5 * (distance / 0.30) ** 2);
      const gain = 0.022 + 0.86 * closeness;
      const cutoff = Math.min(800 * (19 ** closeness), this.context.sampleRate * 0.45);
      const pan = Math.max(-0.86, Math.min(0.86, direction * 0.92));

      this.moveParam(channel.level.gain, gain, now, immediate);
      this.moveParam(channel.filter.frequency, cutoff, now, immediate);
      if (channel.panner) this.moveParam(channel.panner.pan, pan, now, immediate);
    }
  }

  moveParam(parameter, value, now, immediate) {
    if (immediate) parameter.setValueAtTime(value, now);
    else parameter.setTargetAtTime(value, now, 0.085);
  }

  setMaster(volume, muted) {
    this.volume = volume;
    this.muted = muted;
    if (this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : volume, this.context.currentTime, 0.04);
    }
  }
}
