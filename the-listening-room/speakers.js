import * as THREE from './vendor/three/three.module.min.js';

// Draw both floating traces from the same audio samples. The edges fade into air.
function createWave(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: false,
  });
  const waves = new THREE.Group();
  scene.add(waves);
  for (const side of [-1, 1]) {
    const wave = new THREE.Sprite(material);
    wave.scale.set(1.96, 1.02, 1);
    wave.position.set(side * 4.94, 3.08, -2.24);
    wave.layers.set(1);
    waves.add(wave);
  }
  waves.visible = false;

  const colors = ctx.createLinearGradient(0, 0, canvas.width, 0);
  // Shared stops give each color its own band without extra hues in between.
  colors.addColorStop(0, '#ff282800');
  colors.addColorStop(.10, '#ff2828');
  colors.addColorStop(.25, '#ff2828');
  colors.addColorStop(.25, '#b54aff');
  colors.addColorStop(.50, '#b54aff');
  colors.addColorStop(.50, '#26ff54');
  colors.addColorStop(.75, '#26ff54');
  colors.addColorStop(.75, '#327aff');
  colors.addColorStop(.90, '#327aff');
  colors.addColorStop(1, '#327aff00');
  ctx.lineCap = ctx.lineJoin = 'round';
  const points = new Float32Array(65);
  let previousTrace;

  function draw(samples, strength, smooth) {
    // Start near a rising zero crossing to keep the bass contour steady.
    let start = 1;
    while (start < 512 && !(samples[start - 1] <= 0 && samples[start] > 0)) start++;
    for (let i = 0; i < points.length; i++) {
      let sum = 0;
      for (let j = 0; j < 15; j++) sum += samples[start + i * 15 + j];
      const taper = Math.sin(Math.PI * i / (points.length - 1));
      const target = Math.tanh(sum * .39) * taper * (62 + 12 * strength);
      points[i] += (target - points[i]) * smooth;
    }

    waves.visible = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = colors;
    ctx.globalAlpha = .45;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 80);
    ctx.lineTo(320, 80);
    ctx.stroke();

    const trace = new Path2D();
    trace.moveTo(0, 80);
    for (let i = 1; i < points.length; i++) {
      trace.quadraticCurveTo(i * 5 - 5, 80 + points[i - 1],
        i * 5 - 2.5, 80 + (points[i - 1] + points[i]) / 2);
    }
    trace.lineTo(320, 80);
    if (previousTrace) {
      ctx.globalAlpha = .26;
      ctx.lineWidth = 3;
      ctx.stroke(previousTrace);
    }
    previousTrace = trace;
    ctx.save();
    ctx.filter = 'blur(6px)';
    ctx.globalAlpha = .75;
    ctx.lineWidth = 12;
    ctx.stroke(trace);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.lineWidth = 5;
    ctx.stroke(trace);
    ctx.restore();
    texture.needsUpdate = true;
  }

  return {
    draw,
    setLights(lit) {
      // Leave room for the expanded video when the house lights are off.
      for (const sprite of waves.children) sprite.scale.x = lit ? 1.96 : 1.55;
    },
    hide() {
      waves.visible = false;
      previousTrace = null;
      points.fill(0);
    },
  };
}

export function createSpeakerEffects(scene) {
  const wave = createWave(scene);
  const samples = new Float32Array(2048);
  const spectrum = new Float32Array(samples.length / 2);
  const drivers = [];
  const pulse = new THREE.MeshBasicMaterial({
    color: '#dc92ff', transparent: true, opacity: 0, depthWrite: false,
  });
  const cone = new THREE.MeshStandardMaterial({ color: '#494540', roughness: .65, side: THREE.DoubleSide });
  const rubber = new THREE.MeshStandardMaterial({ color: '#19171b', roughness: .55 });
  const surround = new THREE.MeshStandardMaterial({ color: '#322838', emissive: '#c064ff', emissiveIntensity: 0 });
  let bass = 0;
  let average = 0;

  function addDriver(unit, y, radius) {
    const driver = new THREE.Group();
    driver.position.set(0, y, .425);
    driver.scale.setScalar(radius);
    unit.add(driver);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(.78, .055, 10, 40), surround);
    rim.position.z = .13;
    const diaphragm = new THREE.Mesh(new THREE.CylinderGeometry(.76, .31, 1, 40, 1, true), cone);
    diaphragm.rotation.x = Math.PI / 2;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.33, 24, 12), rubber);
    dome.scale.z = .46;
    const ripple = new THREE.Mesh(new THREE.RingGeometry(.95, 1, 48), pulse);
    ripple.position.z = .29;
    driver.add(rim, diaphragm, dome, ripple);
    driver.traverse(object => object.layers.set(1));
    const parts = { diaphragm, dome, ripple, travel: radius < .2 ? .045 : .18 };
    drivers.push(parts);
    moveDriver(parts, 0);
  }

  function moveDriver({ diaphragm, dome, ripple, travel }, level) {
    // The outer suspension stays fixed as the cone and dust cap move forward.
    const depth = .22 - travel * level;
    diaphragm.scale.y = depth;
    diaphragm.position.z = .24 - depth / 2;
    dome.position.z = .24 - depth;
    ripple.scale.setScalar(.94 + level * .36);
  }

  function update(analyser, dt, reducedMotion) {
    analyser.getFloatTimeDomainData(samples);
    analyser.getFloatFrequencyData(spectrum);
    // Combine power from 35–165 Hz, adapting to quieter tracks and sustained bass.
    const binHz = analyser.context.sampleRate / analyser.fftSize;
    let power = 0;
    for (let i = Math.ceil(35 / binHz); i <= 165 / binHz; i++) {
      power += 10 ** (spectrum[i] / 10);
    }
    const energy = Math.sqrt(power);
    average += (energy - average) * (1 - Math.exp(-dt / .48));
    const hit = THREE.MathUtils.clamp((energy - average * .6) / (.045 + average), 0, 1);
    bass += (hit - bass) * (1 - Math.exp(-dt / (hit > bass ? .018 : .115)));
    const level = reducedMotion ? 0 : bass;
    surround.emissiveIntensity = .06 + level * 1.2;
    pulse.opacity = level * .7;
    for (const driver of drivers) moveDriver(driver, level);
    wave.draw(samples, level, 1 - Math.exp(-dt / (reducedMotion ? .25 : .035)));
  }

  function reset() {
    wave.hide();
    average = bass = surround.emissiveIntensity = pulse.opacity = 0;
    for (const driver of drivers) moveDriver(driver, 0);
  }

  return { addDriver, update, reset, setLights: wave.setLights };
}
