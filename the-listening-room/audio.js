'use strict';

const CROSSFADE_TIME = 0.23;

class RoomAudio {
  constructor(positions) {
    this.channels = positions.map(position => ({ position, buffer: null, voice: null }));
    this.context = null;
    this.started = false;
    this.look = 0;
    this.focused = null;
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
      channel.level.gain.value = 0;
      channel.filter.connect(channel.level);

      if (context.createStereoPanner) {
        channel.panner = context.createStereoPanner();
        channel.level.connect(channel.panner);
        channel.panner.connect(this.master);
      } else {
        channel.level.connect(this.master);
      }
    }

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
    if (channel === this.focused) this.setLook(this.look);
  }

  start() {
    if (this.started) return true;
    if (!this.channels.some(channel => channel.buffer)) return false;

    this.started = true;
    this.setLook(this.look);
    return true;
  }

  startVoice(channel, when) {
    const previous = channel.voice;
    const source = this.context.createBufferSource();
    source.buffer = channel.buffer;
    source.loop = true;
    const fade = this.context.createGain();
    source.connect(fade);
    fade.connect(channel.filter);

    // A custom replacement joins at the current track's loop offset.
    const offset = previous ? (when - previous.startedAt) % channel.buffer.duration : 0;
    fade.gain.setValueAtTime(0, when);
    fade.gain.linearRampToValueAtTime(1, when + 0.075);
    source.start(when, offset);

    if (previous) {
      clearTimeout(previous.stopTimer);
      previous.fade.gain.cancelScheduledValues(when);
      previous.fade.gain.setValueAtTime(previous.fade.gain.value, when);
      previous.fade.gain.linearRampToValueAtTime(0, when + 0.075);
      this.stopVoice(previous, when + 0.08);
    }
    channel.voice = { source, fade, startedAt: when - offset };
  }

  stopVoice(voice, when) {
    voice.source.onended = () => {
      voice.source.disconnect();
      voice.fade.disconnect();
    };
    voice.source.stop(when);
  }

  fadeOut(channel, now) {
    channel.level.gain.setTargetAtTime(0, now, CROSSFADE_TIME);
    const voice = channel.voice;
    if (!voice) return;
    voice.source.playbackRate.setTargetAtTime(0.92, now, CROSSFADE_TIME);

    // Check audio time so pausing the room also pauses the fade.
    const end = now + CROSSFADE_TIME * 6;
    const finish = () => {
      const remaining = end - this.context.currentTime;
      if (remaining > 0) {
        voice.stopTimer = setTimeout(finish, Math.max(100, remaining * 1000));
        return;
      }
      this.stopVoice(voice, this.context.currentTime);
      channel.level.gain.setValueAtTime(0, this.context.currentTime);
      channel.voice = null;
    };
    voice.stopTimer = setTimeout(finish, (end - now) * 1000);
  }

  setLook(look) {
    this.look = look;
    if (!this.started) return;

    const now = this.context.currentTime;
    const nearest = this.channels.reduce((best, channel) =>
      Math.abs(channel.position - look) < Math.abs(best.position - look) ? channel : best
    );
    if (nearest !== this.focused) {
      if (this.focused) this.fadeOut(this.focused, now);
      this.focused = nearest;
      if (nearest.voice) clearTimeout(nearest.voice.stopTimer);
    }
    if (nearest.buffer && nearest.voice?.source.buffer !== nearest.buffer) {
      this.startVoice(nearest, now);
    }

    for (const channel of this.channels) {
      const direction = channel.position - look;
      const distance = Math.abs(direction);
      const closeness = Math.exp(-0.5 * (distance / 0.30) ** 2);
      const cutoff = Math.min(800 * (19 ** closeness), this.context.sampleRate * 0.45);
      const pan = Math.max(-0.86, Math.min(0.86, direction * 0.92));

      channel.filter.frequency.setTargetAtTime(cutoff, now, 0.085);
      channel.panner?.pan.setTargetAtTime(pan, now, 0.085);
      if (channel === nearest) {
        channel.level.gain.setTargetAtTime(0.64 + 0.24 * closeness, now, CROSSFADE_TIME);
        channel.voice?.source.playbackRate.setTargetAtTime(0.96 + 0.04 * closeness, now, CROSSFADE_TIME);
      }
    }
  }

  setMaster(volume, muted) {
    this.volume = volume;
    this.muted = muted;
    if (this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : volume, this.context.currentTime, 0.04);
    }
  }
}
