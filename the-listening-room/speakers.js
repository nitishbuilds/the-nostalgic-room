import * as THREE from './vendor/three/three.module.min.js';

export function createSpeakerEffects() {
  const spectrum = new Float32Array(1024);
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
  }

  function reset() {
    average = bass = surround.emissiveIntensity = pulse.opacity = 0;
    for (const driver of drivers) moveDriver(driver, 0);
  }

  return { addDriver, update, reset };
}
