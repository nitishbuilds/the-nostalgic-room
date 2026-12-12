import * as THREE from './vendor/three/three.module.min.js';

// Sample the two channels on a separate branch of the existing speaker tap.
function stereoMeters(tap) {
  const splitter = tap.context.createChannelSplitter(2);
  tap.connect(splitter);
  return [0, 1].map(channel => {
    const meter = tap.context.createAnalyser();
    meter.fftSize = 2048;
    splitter.connect(meter, channel);
    return meter;
  });
}

export function createReceiver(audio) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(7.62, .48),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false })
  );
  panel.layers.set(1);
  panel.visible = false;

  let meters;
  const samples = new Float32Array(2048);
  const levels = [0, 0];

  function level(channel, dt) {
    meters[channel].getFloatTimeDomainData(samples);
    let power = 0;
    for (const sample of samples) power += sample * sample;
    const decibels = 10 * Math.log10(power / samples.length + 1e-9);
    const target = THREE.MathUtils.clamp((decibels + 48) / 45, 0, 1);
    const previous = levels[channel];
    const response = target > previous ? .055 : .22;
    return previous + (target - previous) * (1 - Math.exp(-dt / response));
  }

  function drawMeter(x, value) {
    ctx.save();
    ctx.translate(x, 158);
    const tilt = fraction => (fraction - .5) * 1.72;
    for (let i = 0; i <= 32; i++) {
      ctx.save();
      ctx.rotate(tilt(i / 32));
      ctx.fillStyle = i >= 26 ? '#ff5741' : '#ffc46e';
      ctx.fillRect(i % 4 ? -1.4 : -2, -150, i % 4 ? 2.8 : 4, i % 4 ? 8 : 16);
      ctx.restore();
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#d6974b';
    ctx.beginPath();
    ctx.arc(0, 0, 130, tilt(.02) - Math.PI / 2, tilt(.98) - Math.PI / 2);
    ctx.stroke();
    ctx.rotate(tilt(.06 + .88 * value));
    ctx.shadowColor = '#ff4812';
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#ff733b';
    ctx.fillRect(-3, -150, 6, 100);
    ctx.restore();
  }

  function update(title, playing, tap, dt, reducedMotion) {
    if (!panel.visible) return;
    if (tap && !reducedMotion) meters ??= stereoMeters(tap);
    ctx.fillStyle = '#080604';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 2; i++) {
      levels[i] = tap && !reducedMotion ? level(i, dt) : 0;
      drawMeter(i === 0 ? 150 : 1130, levels[i]);
    }

    const seconds = Math.floor(audio.currentTime);
    const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    ctx.fillStyle = '#ffc36a';
    ctx.shadowColor = '#ec6a17';
    ctx.shadowBlur = 6;
    if (playing) {
      ctx.beginPath();
      ctx.moveTo(313, 14);
      ctx.lineTo(335, 29);
      ctx.lineTo(313, 44);
      ctx.fill();
    } else {
      ctx.fillRect(313, 14, 7, 30);
      ctx.fillRect(326, 14, 7, 30);
    }
    ctx.textAlign = 'left';
    ctx.font = 'bold 43px monospace';
    const label = title.toUpperCase();
    const displayTitle = label.length > 20 ? label.slice(0, 19).trimEnd() + '…' : label;
    ctx.fillText(displayTitle, 362, 44, 455);
    ctx.textAlign = 'right';
    ctx.fillText(time, 968, 44);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#51341b';
    ctx.fillRect(312, 61, 656, 5);
    const progress = audio.duration > 0 ? audio.currentTime / audio.duration : 0;
    ctx.fillStyle = '#ffb754';
    ctx.fillRect(312, 61, 656 * progress, 5);
    ctx.fillRect(309 + 656 * progress, 57, 7, 13);
    texture.needsUpdate = true;
  }

  return { panel, update };
}
