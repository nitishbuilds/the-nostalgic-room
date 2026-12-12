import * as THREE from './vendor/three/three.module.min.js';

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

  function update(title, playing) {
    if (!panel.visible) return;
    ctx.fillStyle = '#080604';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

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
