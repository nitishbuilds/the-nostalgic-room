import * as THREE from './vendor/three/three.module.min.js';
import { createReceiver } from './receiver.js?v=20261212-receiver';
import { createSpeakerEffects } from './speakers.js?v=20261212-edge-glow';
import { RoundedBoxGeometry } from './vendor/three/RoundedBoxGeometry.js';

const SCREEN = { x: 0, y: 3.21, z: -3.47, width: 7.8, height: 4.3875 };
const DISTANCE = 14.8;

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function finishTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const grain = context.createImageData(canvas.width, canvas.height);
  const random = randomSequence(3981);
  for (let x = 0; x < canvas.width; x++) {
    const streak = random() * 16;
    for (let y = 0; y < canvas.height; y++) {
      const index = (y * canvas.width + x) * 4;
      const figure = kind === 'wood' ? streak + Math.sin(x * .48 + Math.sin(y * .019 + x * .027) * 2.7) * 13 : 0;
      const value = 223 + figure + random() * 15;
      grain.data[index] = grain.data[index + 1] = grain.data[index + 2] = value;
      grain.data[index + 3] = 255;
    }
  }
  context.putImageData(grain, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function gradientTexture(stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 96, 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Place the light in the same perspective plane as the frame it follows.
function borderGlow(width, height, thickness) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      halfSize: { value: new THREE.Vector2(width / 2, height / 2) },
      thickness: { value: thickness },
      phase: { value: 0 },
    },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 point;
      uniform vec2 halfSize;
      uniform float thickness;
      uniform float phase;

      void main() {
        vec2 edge = abs(point) - halfSize;
        float radius = thickness * 1.7;
        vec2 corner = edge + radius;
        float distanceToEdge = abs(length(max(corner, 0.0)) +
          min(max(corner.x, corner.y), 0.0) - radius);
        float pixelWidth = fwidth(distanceToEdge);
        if (distanceToEdge > thickness * 8.0) discard;

        // Clockwise distance from the top left, including both short sides.
        vec2 size = 2.0 * halfSize;
        vec2 local = clamp(point + halfSize, vec2(0.0), size);
        float along;
        if (edge.y >= edge.x) {
          along = point.y > 0.0 ? local.x : 2.0 * size.x + size.y - local.x;
        } else {
          along = point.x > 0.0 ? size.x + size.y - local.y : 2.0 * size.x + size.y + local.y;
        }
        float trail = fract(phase - along / (2.0 * (size.x + size.y)));
        float head = min(trail, 1.0 - trail);
        float shine = exp(-head * head * 850.0);
        vec3 rose = vec3(1.0, .22, .49);
        vec3 tint = mix(rose, vec3(.98, .55, .92), smoothstep(.01, .15, trail));
        tint = mix(tint, vec3(.58, .32, 1.0), smoothstep(.15, .35, trail));
        tint = mix(tint, vec3(.18, .53, 1.0), smoothstep(.35, .54, trail));
        tint = mix(tint, vec3(.26, .91, 1.0), smoothstep(.54, .71, trail));
        tint = mix(tint, vec3(1.0, .65, .43), smoothstep(.71, .89, trail));
        tint = mix(tint, rose, smoothstep(.89, 1.0, trail));

        float d = distanceToEdge / max(thickness, pixelWidth * .8);
        float core = exp(-d * d * 2.4);
        float halo = exp(-d * .56);
        float tail = (1.0 - smoothstep(.0, .52, trail)) * smoothstep(.0, .04, trail);
        float intensity = .42 + .52 * tail + .85 * shine;
        vec3 color = mix(tint, vec3(1.0), core * (.23 + .74 * shine));
        gl_FragColor = vec4(color, min(1.0, intensity * (core + .74 * halo)));
      }
    `,
  });
  const padding = thickness * 16;
  const border = new THREE.Mesh(new THREE.PlaneGeometry(width + padding, height + padding), material);
  border.layers.set(1);
  border.visible = false;
  return border;
}

function buildRoom(scene) {
  const woodGrain = finishTexture('wood');
  const plasterGrain = finishTexture('plaster');
  const matte = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .88, ...options });
  const plaster = matte('#6d6356', { map: plasterGrain });
  const graphite = matte('#363632', { map: plasterGrain });
  const oak = matte('#775136', { map: woodGrain });
  const oakLight = matte('#986b47', { map: woodGrain });
  const oakDark = matte('#4b372a', { map: woodGrain });
  const edge = matte('#756250', { metalness: .22, roughness: .54 });
  const metal = matte('#36322b', { metalness: .45, roughness: .44 });
  const black = matte('#151514');
  const fabric = matte('#897d68', { map: plasterGrain, bumpMap: plasterGrain, bumpScale: .008 });
  const chrome = matte('#9f8967', { metalness: .65, roughness: .33 });
  const paper = matte('#aaa193');
  const lampShade = matte('#cabba1', { side: THREE.DoubleSide, emissive: '#97866a', emissiveIntensity: .34 });
  const glow = new THREE.MeshBasicMaterial({ color: '#e3c498' });

  function mesh(parent, geometry, material, x, y, z) {
    const model = new THREE.Mesh(geometry, material);
    model.position.set(x, y, z);
    model.castShadow = model.receiveShadow = true;
    parent.add(model);
    return model;
  }

  function box(parent, material, x, y, z, width, height, depth, radius = 0) {
    const geometry = radius
      ? new RoundedBoxGeometry(width, height, depth, 2, radius)
      : new THREE.BoxGeometry(width, height, depth);
    return mesh(parent, geometry, material, x, y, z);
  }

  function cylinder(parent, material, x, y, z, top, base, depth, segments = 32) {
    return mesh(parent, new THREE.CylinderGeometry(top, base, depth, segments), material, x, y, z);
  }

  function group(x, y, z, turn = 0) {
    const node = new THREE.Group();
    node.position.set(x, y, z);
    node.rotation.y = turn;
    scene.add(node);
    return node;
  }

  box(scene, oakDark, 0, -.11, 2, 24, .21, 16);
  const plankMaterials = ['#604e41', '#584638', '#6a5544', '#5e4e42', '#6d5947'].map(color => matte(color, { map: woodGrain }));
  const random = randomSequence(8647);
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 4; col++) {
      box(scene, plankMaterials[Math.floor(random() * plankMaterials.length)], -9 + col * 5.9 + (row % 2) * 1.3, -.035, -3.8 + row * .81, 5.875, .08, .795);
    }
  }
  box(scene, plaster, 0, 3.8, -4.04, 24, 7.65, .3);
  box(scene, graphite, 0, 7.17, 1, 23, .24, 11).castShadow = false;
  box(scene, graphite, -10.1, 3.6, 1, .24, 7.2, 10).castShadow = false;
  box(scene, graphite, 10.1, 3.6, 1, .24, 7.2, 10).castShadow = false;

  // Recessed wall panels, shadow gaps, and repeating acoustic slats.
  for (const side of [-1, 1]) {
    box(scene, black, side * 7.14, 3.56, -3.85, 5.59, 7.06, .1);
    for (let i = 0; i < 23; i++) {
      const x = side * (4.45 + i * .235);
      box(scene, i % 5 === 0 ? oakLight : oakDark, x, 3.57, -3.74, .13, 6.99, .16);
    }
    box(scene, oak, side * 4.25, 3.57, -3.705, .075, 6.99, .12);
  }
  box(scene, graphite, 0, 3.55, -3.82, 8.51, 7.06, .17);
  for (const height of [.18, 6.82]) {
    box(scene, oakDark, 0, height, -3.63, 20, .16, .41);
  }
  box(scene, glow, 0, 6.71, -3.468, 18.9, .026, .045);
  const overhead = new THREE.PointLight('#f3cd9c', 42, 22, 2);
  overhead.position.set(0, 5.77, -1.1);
  scene.add(overhead);

  const { x, y, z, width, height } = SCREEN;
  box(scene, black, x, y, z - .085, width + .245, height + .245, .21, .062);
  box(scene, metal, x, y, z - .048, width + .12, height + .12, .11, .035);
  box(scene, black, x, y, z - .01, width, height, .014);
  box(scene, edge, 0, .88, -3.508, .41, .014, .05);
  box(scene, glow, 3.84, .94, -3.466, .025, .013, .022);

  // The media cabinet and its turntable.
  box(scene, black, 0, .13, -3.04, 6.9, .25, .85, .025);
  box(scene, oakDark, 0, .44, -2.98, 7.83, .57, 1.18, .045);
  box(scene, oakLight, 0, .749, -2.98, 7.92, .065, 1.23, .02);
  for (let i = -2; i <= 2; i++) {
    box(scene, oak, i * 1.55, .445, -2.377, 1.5, .48, .046, .015);
    box(scene, edge, i * 1.55, .563, -2.343, .15, .022, .035);
  }
  box(scene, metal, 2.47, .824, -2.78, 1.17, .12, .71, .033);
  cylinder(scene, black, 2.35, .897, -2.8, .275, .275, .034);
  cylinder(scene, paper, 2.35, .922, -2.8, .061, .061, .01);
  cylinder(scene, chrome, 2.88, .927, -3.001, .04, .055, .054);
  const tonearm = box(scene, chrome, 2.82, .96, -2.848, .022, .025, .31, .008);
  tonearm.rotation.y = -.36;

  const effects = createSpeakerEffects();
  function speaker(x, z, angle) {
    const unit = group(x, 0, z, angle);
    box(unit, black, 0, .062, 0, .95, .12, .79, .035);
    box(unit, oakDark, 0, 1.27, 0, .86, 2.34, .68, .065);
    box(unit, metal, 0, 1.28, .347, .772, 2.23, .035, .035);
    for (const [y, radius] of [[.72, .287], [1.39, .287], [1.97, .145]]) {
      cylinder(unit, edge, 0, y, .385, radius, radius, .025).rotation.x = Math.PI / 2;
      cylinder(unit, black, 0, y, .411, radius * .9, radius * .9, .025).rotation.x = Math.PI / 2;
      effects.addDriver(unit, y, radius);
    }
  }
  speaker(-4.71, -2.38, .15);
  speaker(4.71, -2.38, -.15);

  // Lounge chair, woven rug, and a low round side table in the foreground.
  const rug = matte('#766d5d', { map: plasterGrain, bumpMap: plasterGrain, bumpScale: .015 });
  box(scene, rug, -.75, .018, 2, 12.9, .035, 6.5, .06);
  for (const side of [-1, 1]) {
    box(scene, black, -.75 + side * 6.3, .04, 2, .023, .007, 6.21);
    box(scene, black, -.75, .04, 2 + side * 3.14, 12.60, .007, .024);
  }

  const shadow = new THREE.MeshBasicMaterial({
    map: gradientTexture([[0, 'rgba(0,0,0,.63)'], [.5, 'rgba(0,0,0,.34)'], [1, 'rgba(0,0,0,0)']]),
    transparent: true,
    depthWrite: false,
  });
  function contact(x, z, width, depth) {
    const plane = mesh(scene, new THREE.PlaneGeometry(width, depth), shadow, x, .05, z);
    plane.rotation.x = -Math.PI / 2;
    plane.castShadow = false;
  }

  const chair = group(-6.37, 0, .23, -.32);
  contact(-6.37, .23, 3.7, 3.5);
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const leg = cylinder(chair, oakDark, side * 1.02, .27, front * .89, .072, .052, .52, 10);
      leg.rotation.z = side * -.13;
    }
    box(chair, oakDark, side * 1.03, .61, 0, .13, .23, 2.02, .045);
  }
  box(chair, oak, 0, .55, -.01, 2.24, .17, 1.96, .072);
  box(chair, fabric, 0, .77, .04, 1.94, .39, 1.82, .17);
  const backrest = box(chair, fabric, 0, 1.42, -.81, 2, 1.28, .47, .18);
  backrest.rotation.x = -.15;
  for (const side of [-1, 1]) {
    box(chair, fabric, side * 1.03, 1.02, -.02, .31, .49, 1.95, .14);
  }
  const cushion = box(chair, matte('#51493d', { map: plasterGrain }), -.51, 1.29, -.47, .68, .64, .28, .14);
  cushion.rotation.set(-.23, .06, -.22);

  const table = group(-3.67, 0, 1.95);
  contact(-3.67, 1.95, 2.3, 2.3);
  cylinder(table, metal, 0, .074, 0, .42, .57, .135);
  cylinder(table, metal, 0, .395, 0, .08, .22, .68);
  cylinder(table, oakLight, 0, .757, 0, .73, .73, .1);
  const sleeve = box(table, graphite, -.08, .824, .06, .52, .029, .51, .006);
  sleeve.rotation.y = -.23;
  cylinder(table, black, -.02, .845, .061, .219, .219, .014);
  cylinder(table, paper, -.02, .855, .061, .049, .049, .007);

  // Stacked sleeves and a floor lamp flank the right speaker.
  const shelves = group(6.91, 0, -2.23, -.19);
  contact(6.91, -2.23, 3.5, 2.5);
  box(shelves, black, 0, .20, 0, 2.25, .36, .77, .025);
  for (const y of [.43, 1.25, 2.07]) box(shelves, oakLight, 0, y, 0, 2.32, .09, .85, .026);
  for (const x of [-1.1, 0, 1.1]) box(shelves, oakDark, x, 1.26, 0, .075, 1.64, .84, .018);
  box(shelves, black, 0, 1.25, -.38, 2.23, 1.66, .06);
  const sleeveColors = ['#a19476', '#ab927d', '#54554c', '#888274', '#6b5346', '#242521', '#b5a895', '#726452'].map(color => matte(color));
  for (let shelf = 0; shelf < 2; shelf++) {
    for (let i = 0; i < 38; i++) {
      if (i > 22 && i < 27) continue;
      const record = box(shelves, sleeveColors[Math.floor(random() * sleeveColors.length)], -1.04 + i * .055, .81 + shelf * .82, -.03, .034, .64 + random() * .058, .65);
      if (i > 33) record.rotation.z = .035 * (i - 33);
    }
  }
  box(shelves, graphite, -.56, 2.24, .062, .53, .24, .44, .04);
  const receiver = box(shelves, metal, .44, 2.18, -.006, .77, .12, .53, .018);
  receiver.rotation.y = -.09;
  box(shelves, glow, .34, 2.186, .265, .10, .012, .012);

  const lamp = group(6.2, 0, -.2);
  contact(6.2, -.2, 2.4, 2.4);
  cylinder(lamp, metal, 0, .069, 0, .39, .45, .123);
  cylinder(lamp, chrome, 0, 1.47, 0, .033, .04, 2.88);
  const shade = mesh(lamp, new THREE.CylinderGeometry(.37, .61, .57, 40, 1, true), lampShade, 0, 2.94, 0);
  shade.castShadow = false;
  cylinder(lamp, glow, 0, 2.67, 0, .54, .54, .021);
  const warmLight = new THREE.PointLight('#ffe0ac', 37, 11, 2);
  warmLight.position.set(0, 2.55, 0);
  lamp.add(warmLight);

  const leftLight = new THREE.PointLight('#ffd8a3', 54, 14, 2);
  leftLight.position.set(-6.7, 5.84, -1.8);
  scene.add(leftLight);
  const rightLight = new THREE.PointLight('#e7d3b4', 43, 14, 2);
  rightLight.position.set(6.74, 5.96, -1.4);
  scene.add(rightLight);

  const ambient = new THREE.HemisphereLight('#dcd7cc', '#6b5241', 1.25);
  scene.add(ambient);
  const fill = new THREE.DirectionalLight('#eadac6', 1.85);
  fill.position.set(-5, 8, 8);
  fill.castShadow = true;
  fill.shadow.mapSize.set(1024, 1024);
  Object.assign(fill.shadow.camera, { left: -11, right: 11, bottom: -7, top: 8, near: 1, far: 27 });
  fill.shadow.bias = -.0005;
  fill.shadow.normalBias = .035;
  scene.add(fill);

  // Leave only a little screen spill on the cabinet and front of the room.
  const screenSpill = new THREE.PointLight('#bbc9e9', 0, 6, 2);
  screenSpill.position.set(SCREEN.x, SCREEN.y - .7, SCREEN.z + .95);
  scene.add(screenSpill);
  const houseLights = [overhead, warmLight, leftLight, rightLight, fill];
  const ambientLevel = ambient.intensity;
  const intensities = houseLights.map(light => light.intensity);
  const glowColor = glow.color.clone();

  function setLighting(lit) {
    houseLights.forEach((light, index) => { light.intensity = lit ? intensities[index] : 0; });
    ambient.intensity = lit ? ambientLevel : .018;
    screenSpill.intensity = lit ? 0 : .77;
    lampShade.emissiveIntensity = lit ? .34 : 0;
    glow.color.copy(glowColor).multiplyScalar(lit ? 1 : 0);
  }
  return { setLighting, effects };
}

// Map the four screen corners to the native video element's CSS plane.
function projectScreen(camera, element, width, height, scale) {
  const points = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => {
    const point = new THREE.Vector3(SCREEN.x + x * SCREEN.width / 2, SCREEN.y + y * SCREEN.height / 2, SCREEN.z).project(camera);
    return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2 };
  });
  const center = points.reduce((sum, point) => ({
    x: sum.x + point.x / 4, y: sum.y + point.y / 4,
  }), { x: 0, y: 0 });
  const [a, b, c, d] = points.map(point => ({
    x: center.x + (point.x - center.x) * scale,
    y: center.y + (point.y - center.y) * scale,
  }));
  const dx1 = b.x - d.x;
  const dx2 = c.x - d.x;
  const dy1 = b.y - d.y;
  const dy2 = c.y - d.y;
  const sx = a.x - b.x - c.x + d.x;
  const sy = a.y - b.y - c.y + d.y;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / determinant;
  const h = (dx1 * sy - sx * dy1) / determinant;
  const w = Math.hypot(b.x - a.x, b.y - a.y);
  const l = w * SCREEN.height / SCREEN.width;

  element.style.width = w + 'px';
  element.style.height = l + 'px';
  element.style.transform = 'matrix3d(' + [
    (b.x - a.x + g * b.x) / w, (b.y - a.y + g * b.y) / w, 0, g / w,
    (c.x - a.x + h * c.x) / l, (c.y - a.y + h * c.y) / l, 0, h / l,
    0, 0, 1, 0,
    a.x, a.y, 0, 1,
  ].join(',') + ')';
  element.dataset.projected = '';
}

export function createRoomScene(stage, canvas, screen, audio) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene();
  const background = new THREE.Color('#292620');
  scene.fog = new THREE.Fog('#292620', 22, 43);
  const { setLighting, effects } = buildRoom(scene);
  const tvGlow = borderGlow(SCREEN.width + .12, SCREEN.height + .12, .045);
  tvGlow.position.set(SCREEN.x, SCREEN.y, SCREEN.z);
  const drawerGlow = borderGlow(7.79, .56, .029);
  drawerGlow.position.set(0, .44, -2.35);
  const receiver = createReceiver(audio);
  receiver.panel.position.copy(drawerGlow.position);
  scene.add(tvGlow, drawerGlow, receiver.panel);

  // Keep the static room in a separate bitmap. Only redraw the moving parts
  // during playback, sharing the same camera, lights and shadow map.
  const backdrop = document.createElement('canvas');
  backdrop.className = 'room-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  const context = backdrop.getContext('2d');
  canvas.before(backdrop);
  scene.traverse(object => {
    if (object.isLight) object.layers.enable(1);
  });

  const camera = new THREE.PerspectiveCamera(34, 1, .08, 59);
  let lightsOn = true;
  let width = 0;
  let height = 0;

  camera.position.set(-1.16, 2.88, SCREEN.z + DISTANCE);
  camera.lookAt(0, 2.62, SCREEN.z);

  function draw() {
    if (!width || !height) return;
    camera.layers.set(0);
    scene.background = background;
    renderer.render(scene, camera);
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    context.drawImage(canvas, 0, 0);
    camera.layers.set(1);
    scene.background = null;
    renderer.render(scene, camera);
    projectScreen(camera, screen, width, height, lightsOn ? 1 : 1.13);
  }

  let title = '';
  let playing = false;
  let analyser = null;
  let frame = 0;
  let lastDraw = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function animate(time) {
    frame = requestAnimationFrame(animate);
    const elapsed = time - lastDraw;
    if (canvas.hidden || elapsed < 1000 / 40) return;
    lastDraw = time;
    const dt = Math.min(elapsed / 1000, .1);
    if (analyser) effects.update(analyser, dt, reducedMotion.matches);
    receiver.update(title, playing, analyser, dt, reducedMotion.matches);
    const lap = reducedMotion.matches ? .32 : time / 7200;
    tvGlow.material.uniforms.phase.value = lap % 1;
    drawerGlow.material.uniforms.phase.value = (lap + .36) % 1;
    renderer.render(scene, camera);
  }

  const resize = new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    if (!width || !height) return;
    camera.aspect = width / height;
    const frameHeight = Math.max(7.0, 12.45 / camera.aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(frameHeight / (2 * DISTANCE)));
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  });
  resize.observe(stage);

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    canvas.hidden = backdrop.hidden = true;
    delete screen.dataset.projected;
    screen.removeAttribute('style');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    canvas.hidden = backdrop.hidden = false;
    renderer.shadowMap.needsUpdate = true;
    draw();
  });

  return {
    setPlayback(active, tap, trackTitle) {
      const changed = title !== trackTitle;
      title = trackTitle;
      if (analyser && !tap) effects.reset();
      analyser = tap;
      if (playing === active && (playing || !changed || lightsOn)) return;
      playing = active;
      tvGlow.visible = drawerGlow.visible = playing;
      if (playing) {
        frame = requestAnimationFrame(animate);
      } else {
        cancelAnimationFrame(frame);
        receiver.update(title, playing, analyser, 0, reducedMotion.matches);
        if (!canvas.hidden && width && height) renderer.render(scene, camera);
      }
    },
    setLights(lit) {
      if (lightsOn === lit) return;
      lightsOn = lit;
      setLighting(lit);
      receiver.panel.visible = !lit;
      receiver.update(title, playing, analyser, 0, reducedMotion.matches);
      tvGlow.scale.setScalar(lit ? 1 : 1.13);
      if (!canvas.hidden) draw();
    },
  };
}
