/* Viora 3D mascots. The shop, profile, home page and chat marks all use the same toy-like character
   built from the catalog data. Real geometry, real lights and real shadows; no image sprites decide the look.

   Public API (window.VioraMascot3D):
     ready                 true when WebGL works
     createViewer(el, o)   interactive 3D stage for the shop and profile
     portrait(character, wear, o)  cached 3D render as a data URL for cards and small marks
     looks                 the local silhouette/colour direction for each catalog character */
import * as THREE from '../vendor/three.module.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;
const PI = Math.PI;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const color = v => new THREE.Color(typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : '#b9a7ff');

/* The reference direction: chunky collectible mascots, soft matte or glossy toy materials, one clear
   silhouette feature and a simple friendly face. Colours and personalities are per character. */
export const looks = {
  nova: { shape: 'blob', build: 'round', main: '#b9a7ff', light: '#f0eaff', accent: '#7c5cff', eye: '#36247c', cheek: '#ffb9d6', belly: '#ebe5ff', tuft: 'curl', material: 'soft', personality: 'calm', lines: ['Ready when you are.', 'A calm mind makes good ideas.', 'I like this plan.'] },
  pulse: { shape: 'runner', build: 'slim', main: '#3ed8ff', light: '#c9f8ff', accent: '#006dff', eye: '#003a66', screen: '#071a29', material: 'metal', personality: 'hyper', crest: 'bolt', lines: ['Let us go fast!', 'New idea incoming!', 'I ran the numbers. Twice.'] },
  orbit: { shape: 'space', build: 'short', main: '#6d7cff', light: '#e2e5ff', accent: '#30268f', eye: '#171b58', dome: true, orbitRing: true, material: 'soft', personality: 'calm', lines: ['The stars are quiet today.', 'I brought a little space with me.', 'One small step for you.'] },
  bolt: { shape: 'bot', build: 'tiny', main: '#ffd34d', light: '#fff3b8', accent: '#ff8a00', eye: '#423000', screen: '#221805', material: 'metal', personality: 'bouncy', antenna: true, lines: ['Hi hi hi!', 'I have been waiting for you!', 'Battery full of ideas!'] },
  kilo: { shape: 'bot', build: 'tall', main: '#8fb6ff', light: '#e6f0ff', accent: '#2f6bff', eye: '#0b2f74', screen: '#081428', material: 'metal', personality: 'calm', ears: 'disc', lines: ['Everything is in order.', 'Let us make it work.', 'I saved that for you.'] },
  vega: { shape: 'mech', build: 'wide', main: '#ff6a5e', light: '#ffd6d0', accent: '#82152a', eye: '#2b060c', screen: '#220706', material: 'metal', personality: 'cool', horns: true, lines: ['Stand behind me.', 'Heavy on the outside, soft in the middle.', 'Shield is up.'] },
  momo: { shape: 'cat', build: 'tiny', main: '#ffa8cf', light: '#fff0f6', accent: '#ff5f9e', eye: '#64203e', cheek: '#ff7eb6', belly: '#fff0f6', material: 'soft', personality: 'bouncy', ears: 'cat', tail: 'cat', whiskers: true, lines: ['Snack first. Ideas after.', 'I found a sunny spot.', 'Boop!'] },
  bibi: { shape: 'bunny', build: 'slim', main: '#c6b5ff', light: '#f8f2ff', accent: '#8b6bff', eye: '#4b2d8f', cheek: '#ffb9d6', belly: '#f8f2ff', material: 'soft', personality: 'shy', ears: 'bunny', tail: 'puff', lines: ['Do you want to read together?', 'I made tea.', 'That was a lovely story.'] },
  poppy: { shape: 'bear', build: 'wide', main: '#ffb35c', light: '#ffe7c7', accent: '#d96a18', eye: '#5c2c0c', cheek: '#ff9877', belly: '#ffe7c7', material: 'soft', personality: 'bouncy', ears: 'bear', muzzle: true, lines: ['Big hugs!', 'I can carry that.', 'Let us take a little break.'] },
  aria: { shape: 'elf', build: 'slim', main: '#7fe3b8', light: '#e6fff4', accent: '#1f9a70', eye: '#105843', cheek: '#ffb9a6', belly: '#e6fff4', material: 'soft', personality: 'calm', ears: 'elf', tuft: 'leaf', flower: true, lines: ['Listen. The trees have a plan.', 'A little green goes a long way.', 'I remember this path.'] },
  fable: { shape: 'wizard', build: 'tall', main: '#a78bfa', light: '#f0ebff', accent: '#6d28d9', eye: '#3a1c78', cheek: '#ffb9d6', belly: '#f0ebff', material: 'soft', personality: 'shy', tuft: 'star', stars: true, wizardHat: true, lines: ['I wrote a spell about you.', 'Once upon a good idea...', 'The margins are my favourite part.'] },
  drake: { shape: 'dragon', build: 'wide', main: '#7ede9c', light: '#dcffe8', accent: '#187a4d', eye: '#b87600', cheek: '#ffc98a', belly: '#dcffe8', material: 'soft', personality: 'bouncy', horns: true, tail: 'dragon', muzzle: true, spikes: true, ownFins: true, lines: ['I hoard helpful facts.', 'Rawr? That means hello.', 'I found a shiny answer.'] },
  echo: { shape: 'alien', build: 'short', main: '#9ff5df', light: '#e9fff9', accent: '#0d8d84', eye: '#06423d', cheek: '#ffb9d6', belly: '#e9fff9', material: 'soft', personality: 'shy', antenna: true, threeEyes: true, lines: ['I heard that on the moon.', 'You matter. I checked.', 'The quiet parts are important.'] },
  rift: { shape: 'runner', build: 'slim', main: '#ff4d6d', light: '#ffd6de', accent: '#8e0f38', eye: '#3a0013', screen: '#24050b', material: 'soft', personality: 'cool', crest: 'fin', noDiscs: true, lines: ['One minute early. Always.', 'I took the long way through time.', 'Future you says thanks.'] },
  zenith: { shape: 'cosmic', build: 'float', main: '#8b9cff', light: '#e8ebff', accent: '#4f46e5', eye: '#c7d2ff', belly: '#e8ebff', material: 'soft', personality: 'calm', halo: true, stars: true, silk: true, crescent: true, lines: ['I keep the stars in order.', 'Old code, new light.', 'The universe is listening.'] },
  aurora: { shape: 'spirit', build: 'float', main: '#78f0d0', light: '#ddfff8', accent: '#0f9d8a', eye: '#075e55', cheek: '#ffb9d6', belly: '#ddfff8', material: 'soft', personality: 'calm', halo: true, silk: true, ribbons: true, lines: ['I painted the sky for you.', 'A good idea is its own light.', 'Let us glow a little.'] },
  oni: { shape: 'oni', build: 'wide', main: '#ff5a5f', light: '#ffd7d7', accent: '#771021', eye: '#ffd166', cheek: '#ff8b80', belly: '#ffd7d7', material: 'soft', personality: 'cool', horns: true, mane: true, spikes: true, lines: ['A promise is a promise.', 'The mask stays on.', 'I will guard this idea.'] },
  infinity: { shape: 'cosmic', build: 'float', main: '#c084fc', light: '#f5e9ff', accent: '#d946ef', eye: '#f5d0fe', belly: '#f5e9ff', material: 'soft', personality: 'calm', halo: true, stars: true, silk: true, ring: true, lines: ['Everything is connected.', 'I brought a galaxy.', 'There is always more.'] }
};

const MATERIAL_KIND = { soft: { roughness: .38, metalness: 0, clearcoat: .5 }, gloss: { roughness: .2, metalness: .08, clearcoat: .9 }, metal: { roughness: .27, metalness: .58, clearcoat: .32 } };

function lookFor(character) {
  const base = looks[character?.id] || looks.nova;
  return { ...base, main: punch(base.main), accent: punch(base.accent, .1, -.03), id: character?.id || 'nova', name: character?.name || 'Viora' };
}

let ramp = null;
function toonRamp() {
  if (ramp) return ramp;
  ramp = new THREE.DataTexture(new Uint8Array([70, 135, 200, 255]), 4, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x0b0720, side: THREE.BackSide });
const TOON_KEYS = ['emissive', 'emissiveIntensity', 'transparent', 'opacity', 'side'];
function mat(colorValue, kind = 'soft', extra = {}) {
  const base = color(colorValue);
  if (kind === 'soft' || kind === 'metal') {
    const keep = {};
    for (const k of TOON_KEYS) if (k in extra) keep[k] = extra[k];
    return new THREE.MeshToonMaterial({ color: base, gradientMap: toonRamp(), ...keep });
  }
  const p = MATERIAL_KIND[kind] || MATERIAL_KIND.soft;
  return new THREE.MeshPhysicalMaterial({
    color: base, roughness: p.roughness, metalness: p.metalness,
    clearcoat: p.clearcoat, clearcoatRoughness: .22, envMapIntensity: 1.2, ...extra
  });
}
/* punchier, cooler colour: more saturation, slightly deeper */
function punch(hex, ds = .14, dl = -.05) {
  const c = color(hex), hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, clamp(hsl.s + ds, 0, 1), clamp(hsl.l + dl, .12, .9));
  return '#' + c.getHexString();
}
function glowMat(colorValue, extra = {}) {
  return new THREE.MeshBasicMaterial({ color: color(colorValue), toneMapped: false, ...extra });
}
function glassMat(colorValue) {
  return new THREE.MeshPhysicalMaterial({
    color: color(colorValue), roughness: .06, metalness: .05, transparent: true, opacity: .26,
    clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.4, side: THREE.DoubleSide
  });
}
function rbox(w, h, d, radius = .2, segments = 5) {
  return new RoundedBoxGeometry(Math.max(.02, w), Math.max(.02, h), Math.max(.02, d), segments, Math.min(radius, Math.min(w, h, d) * .48));
}
function ball(r, sx = 1, sy = 1, sz = 1, w = 36, h = 26) {
  const g = new THREE.SphereGeometry(r, w, h);
  g.scale(sx, sy, sz);
  return g;
}
function capsule(r, length, cap = 8, radial = 18) { return new THREE.CapsuleGeometry(r, length, cap, radial); }
function cylinder(r1, r2, h, seg = 28) { return new THREE.CylinderGeometry(r1, r2, h, seg); }
function cone(r, h, seg = 28) { return new THREE.ConeGeometry(r, h, seg); }
function torus(r, tube, radial = 12, tubular = 40, arc = TAU) { return new THREE.TorusGeometry(r, tube, radial, tubular, arc); }

function mesh(parent, geo, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  if (opts.sx || opts.sy || opts.sz) m.scale.set(opts.sx || 1, opts.sy || 1, opts.sz || 1);
  m.castShadow = opts.shadow !== false;
  m.receiveShadow = opts.shadow !== false;
  parent.add(m);
  if (material.isMeshToonMaterial && !material.transparent && opts.outline !== false) {
    const line = new THREE.Mesh(geo, outlineMat);
    line.scale.setScalar(1.055);
    line.castShadow = false; line.receiveShadow = false;
    line.userData.outline = true;
    m.add(line);
  }
  return m;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function tube(points, radius, material, parent) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 8, false), material);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

function disposeObject(object) {
  if (!object) return;
  object.traverse?.(node => {
    if (!node.isMesh) return;
    node.geometry?.dispose();
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) {
      if (!material) continue;
      material.map?.dispose();
      material.normalMap?.dispose();
      material.roughnessMap?.dispose();
      material.dispose?.();
    }
  });
}

/* ---------- studio ---------- */
const environments = new WeakMap();
function studio(renderer) {
  if (environments.has(renderer)) return environments.get(renderer);
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#fff9f0');
  sky.addColorStop(.36, '#dcd0ff');
  sky.addColorStop(.72, '#675c99');
  sky.addColorStop(1, '#171224');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 256);
  const spots = [[90, 50, 100, '#fff8ea'], [390, 42, 80, '#d9f7ff'], [250, 130, 60, '#ffc8f4'], [440, 180, 110, '#4b3d75']];
  for (const [x, y, r, fill] of spots) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, fill); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
  environments.set(renderer, environment);
  return environment;
}
function newRenderer(el) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  return renderer;
}
function addLights(scene) {
  const hemi = new THREE.HemisphereLight(0xfff6ff, 0x24193c, 1.05);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0d8, 2.9);
  key.position.set(3.5, 6.2, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -4; key.shadow.camera.right = 4;
  key.shadow.camera.top = 5; key.shadow.camera.bottom = -2;
  key.shadow.camera.near = .5; key.shadow.camera.far = 18;
  key.shadow.bias = -.0025;
  key.shadow.normalBias = .045;
  key.shadow.radius = 5;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x8f7dff, .7);
  fill.position.set(-4, 2.5, 3.5); scene.add(fill);
  const rim = new THREE.DirectionalLight(0x6fe9ff, 2.1);
  rim.position.set(-3, 4, -5); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xff8ad8, 1.5);
  rim2.position.set(3.4, 3, -4.6); scene.add(rim2);
  const low = new THREE.PointLight(0xffa8d8, 1.2, 8);
  low.position.set(1.6, .5, 2.4); scene.add(low);
  return { key, fill, rim, rim2, low };
}
function addFloor(scene) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShadowMaterial({ color: 0x120a26, opacity: .34 }));
  floor.rotation.x = -PI / 2; floor.position.y = .002; floor.receiveShadow = true;
  scene.add(floor);
}

/* ---------- body parts ---------- */
function makeMouth(parent, z, y, material, kind) {
  if (kind === 'o') return mesh(parent, torus(.052, .017, 8, 22), material, 0, y, z, { rx: 0 });
  const g = new THREE.TorusGeometry(.115, .018, 8, 26, PI);
  if (kind === 'frown') return mesh(parent, g, material, 0, y + .055, z);
  return mesh(parent, g, material, 0, y, z, { rz: PI });
}
function makeEye(parent, x, y, z, r, materials, scale = 1) {
  const eye = new THREE.Group();
  eye.position.set(x, y, z);
  parent.add(eye);
  mesh(eye, ball(r, 1, 1.08, .48, 24, 18), materials.white, 0, 0, 0, { shadow: false });
  mesh(eye, ball(r * .66, 1, 1.04, .45, 24, 18), materials.iris, 0, -.004, r * .36, { shadow: false });
  const pupil = mesh(eye, ball(r * .5, 1, 1.04, .45, 22, 16), materials.pupil, 0, -.004, r * .44, { shadow: false });
  mesh(eye, ball(r * .2, 1, 1, .7, 14, 10), materials.shine, -r * .2, r * .02, r * .66, { shadow: false });
  mesh(eye, ball(r * .09, 1, 1, .7, 10, 8), materials.shine, r * .2, -r * .26, r * .64, { shadow: false });
  /* half-lid: the relaxed, confident look */
  const lidGeo = new THREE.SphereGeometry(r * 1.07, 26, 14, 0, TAU, 0, 1.38);
  lidGeo.scale(1, 1.1, .56);
  const lid = new THREE.Group();
  lid.rotation.z = (x < 0 ? -1 : 1) * .2;
  eye.add(lid);
  mesh(lid, lidGeo, materials.main, 0, 0, r * .03, { shadow: false });
  eye.scale.setScalar(scale);
  return { group: eye, pupil };
}
function makeBrow(parent, x, y, z, material, dir = 1) {
  const g = group(parent, x, y, z);
  const m = mesh(g, capsule(.035, .14, 4, 10), material, 0, 0, 0, { rz: PI / 2 });
  g.rotation.z = dir * .08;
  return g;
}
function starShape(points = 5, outer = .2, inner = .09) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -PI / 2 + i * PI / points;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}
function starMesh(parent, size, material, x, y, z) {
  const geo = new THREE.ExtrudeGeometry(starShape(5, size, size * .46), { depth: size * .3, bevelEnabled: true, bevelSize: size * .07, bevelThickness: size * .06, bevelSegments: 3, curveSegments: 3 });
  geo.center();
  return mesh(parent, geo, material, x, y, z, { shadow: false });
}

function buildMask(parent, item, mats, rig) {
  const c = item.art?.color || '#c0c8d8', c2 = item.art?.color2 || '#7d89a3';
  const material = mat(c, 'soft', { roughness: .5 });
  if (item.art?.style === 'oni') {
    const g = group(parent, 0, -.02, rig.front + .02);
    mesh(g, rbox(.92, .5, .12, .15), material, 0, -.06, 0);
    mesh(g, ball(.24, 1, .5, .18), material, -.3, .15, .02);
    mesh(g, ball(.24, 1, .5, .18), material, .3, .15, .02);
    mesh(g, rbox(.2, .07, .02, .04), mats.dark, -.22, .02, .075);
    mesh(g, rbox(.2, .07, .02, .04), mats.dark, .22, .02, .075);
    mesh(g, cone(.05, .18, 12), mats.white, -.18, -.22, .08, { rx: .18 });
    mesh(g, cone(.05, .18, 12), mats.white, .18, -.22, .08, { rx: .18 });
    return g;
  }
  const g = group(parent, 0, -.18, rig.front + .01);
  mesh(g, ball(.5, 1.25, .58, .3), material, 0, -.06, 0);
  mesh(g, rbox(.06, .3, .035, .02), mat(c2, 'soft'), 0, .03, .16);
  mesh(g, rbox(.26, .05, .03, .02), mat(c2, 'soft'), -.28, .12, .14);
  mesh(g, rbox(.26, .05, .03, .02), mat(c2, 'soft'), .28, .12, .14);
  return g;
}

function buildHat(parent, item, rig) {
  const c = item.art?.color || '#6b5bff', c2 = item.art?.color2 || '#c7b3ff';
  const crown = mat(c, 'soft', { roughness: .42 });
  const trim = mat(c2, 'gloss');
  const g = group(parent, 0, rig.top - .035, 0);
  g.scale.setScalar(.86);
  if (item.art?.style === 'crown') {
    mesh(g, cylinder(.44, .48, .18), mat(c, 'metal', { metalness: .55, roughness: .24 }), 0, .04, 0);
    for (let i = 0; i < 5; i++) {
      const a = -PI / 2 + i * (TAU / 5);
      mesh(g, cone(.105, .36, 16), mat(c, 'metal', { metalness: .6, roughness: .2 }), Math.cos(a) * .37, .24, Math.sin(a) * .37, { rz: -Math.cos(a) * .25, rx: Math.sin(a) * .25 });
      mesh(g, ball(.045), trim, Math.cos(a) * .37, .06, Math.sin(a) * .37, { shadow: false });
    }
    mesh(g, ball(.055), trim, 0, .15, .46, { shadow: false });
    return g;
  }
  mesh(g, cylinder(.52, .56, .055, 32), trim, 0, .02, .03, { sx: 1, sz: 1.05 });
  const dome = new THREE.SphereGeometry(.45, 36, 18, 0, TAU, 0, PI / 2);
  mesh(g, dome, crown, 0, .04, 0, { sx: 1.12, sy: .8, sz: 1.06 });
  mesh(g, cylinder(.06, .06, .035, 18), trim, 0, .42, 0);
      starMesh(g, .09, trim, 0, .2, .46);
  return g;
}
function buildGlasses(parent, item, rig) {
  const c = item.art?.color || '#15151f', c2 = item.art?.color2 || '#6ee7ff';
  const frame = mat(c, 'gloss');
  const g = group(parent, 0, rig.eyeY, rig.front + .06);
  if (item.art?.style === 'visor') {
    mesh(g, rbox(.86, .24, .09, .09), frame, 0, .01, 0);
    mesh(g, rbox(.7, .065, .02, .03), glowMat(c2), 0, .01, .065, { shadow: false });
    mesh(g, rbox(.18, .3, .08, .06), frame, -.5, .01, -.04, { rz: -.08 });
    mesh(g, rbox(.18, .3, .08, .06), frame, .5, .01, -.04, { rz: .08 });
    return g;
  }
  for (const side of [-1, 1]) {
    mesh(g, torus(.148, .024, 10, 30), frame, side * .22, 0, 0);
    mesh(g, ball(.118, 1, .86, .16, 22, 16), glassMat(c2), side * .22, 0, -.005, { shadow: false });
    mesh(g, rbox(.13, .028, .03, .012), frame, side * .45, .01, -.09, { rz: side * -.14 });
    mesh(g, rbox(.12, .028, .3, .012), frame, side * .47, .01, -.22, { ry: side * .18 });
  }
  mesh(g, rbox(.13, .026, .028, .012), frame, 0, .02, 0);
  return g;
}
function buildHeadphones(parent, item, rig) {
  const c = item.art?.color || '#b39dff', c2 = item.art?.color2 || '#1b1440';
  const shell = mat(c, 'soft', { roughness: .42 });
  const pad = mat(c2, 'soft', { roughness: .62 });
  const g = group(parent, 0, .05, 0);
  if (item.art?.style === 'buds') {
    for (const side of [-1, 1]) {
      mesh(g, ball(.075), shell, side * rig.side, rig.eyeY - .1, 0);
      mesh(g, capsule(.026, .18, 4, 10), shell, side * rig.side, rig.eyeY - .24, 0, { rz: side * .12 });
      mesh(g, ball(.025), glowMat(c2), side * (rig.side - .04), rig.eyeY - .1, .07, { shadow: false });
    }
    return g;
  }
  mesh(g, torus(.57, .055, 12, 40, PI), shell, 0, .12, 0);
  for (const side of [-1, 1]) {
          mesh(g, cylinder(.19, .2, .24, 28), shell, side * (rig.side + .035), -.02, 0, { rz: PI / 2 });
      mesh(g, cylinder(.14, .14, .025, 24), pad, side * (rig.side + .165), -.02, 0, { rz: PI / 2 });
      mesh(g, torus(.12, .018, 8, 24), glowMat(c2), side * (rig.side + .18), -.02, 0, { ry: PI / 2, shadow: false });
  }
  return g;
}
function buildHair(parent, item, rig) {
  const c = item.art?.color || '#c7b3ff', c2 = item.art?.color2 || '#8b6bff';
  const material = mat(c, 'soft', { roughness: .48 });
  const g = group(parent, 0, rig.top - .03, 0);
  if (item.art?.style === 'flame') {
    for (let i = 0; i < 5; i++) {
      const a = -1.2 + i * .6;
      mesh(g, cone(.12 + (i % 2) * .035, .48 + (i % 3) * .08, 18), i % 2 ? mat(c2, 'soft') : material, Math.sin(a) * .3, .24 + Math.abs(Math.cos(a)) * .1, Math.cos(a) * .22, { rz: Math.sin(a) * -.25 });
    }
  } else if (item.art?.style === 'bob') {
    const half = new THREE.SphereGeometry(.74, 32, 18, 0, TAU, 0, PI / 2.1);
    mesh(g, half, material, 0, .02, -.03, { sx: 1.04, sy: 1.02, sz: 1.02 });
    for (const side of [-1, 1]) mesh(g, ball(.2, .8, 1.45, .7), material, side * .64, -.30, -.02);
    mesh(g, rbox(.58, .1, .2, .05), material, 0, .3, .48, { rz: .05 });
  } else {
    mesh(g, ball(.7, 1.02, .55, 1.02), material, 0, .05, -.03);
    mesh(g, ball(.32, 1.2, .6, .8), material, .3, .3, .28, { rz: -.25 });
  }
  return g;
}
function buildOutfit(parent, item, model) {
  const c = item.art?.color || '#6b5bff', c2 = item.art?.color2 || '#c7b3ff';
  const shell = mat(c, 'soft', { roughness: .45 });
  const trim = mat(c2, 'gloss');
  const g = group(parent, 0, model.torsoY, 0);
  const style = item.art?.style;
  if (style === 'armor') {
      mesh(g, rbox(model.torsoW * .9, model.torsoH * .62, .2, .1), mat(c, 'metal', { roughness: .28, metalness: .5 }), 0, .08, model.torsoD * .48);
    mesh(g, ball(.19, 1.2, 1, .55), mat(c2, 'soft'), 0, .1, model.torsoD * .6);
    for (const side of [-1, 1]) mesh(g, ball(.26, 1.1, .7, .8), mat(c, 'metal', { roughness: .3 }), side * (model.torsoW * .58), .26, 0);
    mesh(g, rbox(model.torsoW * .94, .1, model.torsoD * .9, .04), trim, 0, -.26, 0);
    return g;
  }
  if (style === 'royal') {
    mesh(g, rbox(model.torsoW * 1.03, model.torsoH * .88, model.torsoD * 1.04, .28), shell, 0, 0, 0);
    mesh(g, rbox(.12, model.torsoH * .8, .06, .04), trim, -.28, .02, model.torsoD * .55);
    mesh(g, rbox(.12, model.torsoH * .8, .06, .04), trim, .28, .02, model.torsoD * .55);
    for (const side of [-1, 1]) mesh(g, cylinder(.19, .15, .09, 20), trim, side * model.torsoW * .52, .35, 0);
    mesh(g, rbox(.3, .06, .04, .02), trim, 0, .36, model.torsoD * .55);
    return g;
  }
  mesh(g, rbox(model.torsoW * 1.06, model.torsoH * .86, model.torsoD * 1.1, .26), shell, 0, .02, 0);
  mesh(g, rbox(model.torsoW * .82, model.torsoH * .5, .09, .1), shell, 0, -.02, model.torsoD * .6);
  mesh(g, rbox(.36, .16, .08, .05), shell, 0, -.2, model.torsoD * .67);
  mesh(g, torus(.34, .055, 10, 28, PI), shell, 0, .43, -.06, { rx: .3 });
  for (const side of [-1, 1]) mesh(g, cylinder(.014, .014, .22, 8), trim, side * .08, .26, model.torsoD * .55);
  return g;
}
function buildWings(parent, item, model) {
  const c = item.art?.color || '#a6f0e0', c2 = item.art?.color2 || '#5eead4';
  const cyber = item.art?.style === 'cyber';
  const outer = new THREE.Shape();
  outer.moveTo(0, 0);
  outer.bezierCurveTo(.42, .58, .98, .72, 1.34, .3);
  outer.bezierCurveTo(1.1, .16, 1.0, -.18, .78, -.34);
  outer.bezierCurveTo(.58, -.2, .3, -.2, 0, 0);
  const geo = new THREE.ExtrudeGeometry(outer, { depth: .045, bevelEnabled: true, bevelSize: .018, bevelThickness: .02, bevelSegments: 3, curveSegments: 12 });
  const material = cyber ? mat(c, 'metal', { roughness: .22, metalness: .5, side: THREE.DoubleSide }) : mat(c, 'soft', { roughness: .3, transparent: true, opacity: .88, side: THREE.DoubleSide });
  const wings = [];
  for (const side of [-1, 1]) {
    const g = group(parent, side * .43, 1.28, -.38);
    g.scale.set(side * .9, .9, .9);
    mesh(g, geo, material, .06, 0, 0, { rz: .1 });
    for (let i = 0; i < 3; i++) mesh(g, capsule(.018, .58 - i * .11, 3, 8), mat(c2, 'soft', { transparent: true, opacity: .7 }), .28 + i * .18, .12 - i * .13, .075, { rz: -.75 + i * .13, shadow: false });
    if (cyber) {
      mesh(g, torus(.3, .018, 8, 26, PI), glowMat(c2), .42, .2, .06, { rz: -.8, shadow: false });
      mesh(g, torus(.42, .014, 8, 26, PI), glowMat(c2), .5, .06, .06, { rz: -1.05, shadow: false });
      mesh(g, rbox(.08, .8, .06, .03), mat(c2, 'metal'), .1, .1, .02, { rz: -.35 });
    } else {
      mesh(g, torus(.3, .018, 8, 26, PI), glowMat(c2), .42, .2, .065, { rz: -.8, shadow: false, opacity: .7 });
    }
    wings.push(g);
  }
  return wings;
}
function buildBack(parent, item, model) {
  const c = item.art?.color || '#6b5bff', c2 = item.art?.color2 || '#00e2ff';
  const g = group(parent, 0, model.torsoY + .02, -model.torsoD * .58);
  mesh(g, rbox(.58, .66, .3, .12), mat(c, 'soft'), 0, 0, -.16);
  for (const side of [-1, 1]) {
    mesh(g, capsule(.085, .26, 4, 12), mat(c2, 'metal'), side * .2, .04, -.34, { rz: side * .05 });
    mesh(g, cylinder(.09, .09, .04, 14), glowMat(c2), side * .2, -.16, -.34, { rx: PI / 2, shadow: false });
  }
  mesh(g, rbox(.3, .16, .02, .04), glowMat(c2), 0, .16, -.02, { shadow: false });
  for (const side of [-1, 1]) {
    mesh(g, rbox(.06, .46, .05, .02), mat(c2, 'soft'), side * .27, .06, .24, { rz: side * .04 });
    mesh(g, torus(.045, .012, 6, 14), mat(c2, 'metal'), side * .27, .29, .23, { shadow: false });
  }
  return g;
}
function buildShoes(parent, item, model) {
  const c = item.art?.color || '#ff7a45', c2 = item.art?.color2 || '#ffd166';
  const material = mat(c, 'soft', { roughness: .4 });
  for (const leg of model.legs) {
    mesh(leg.group, rbox(.34, .22, .54, .1), material, 0, -.42, .1);
    mesh(leg.group, rbox(.3, .045, .42, .02), glowMat(c2), 0, -.31, .14, { shadow: false });
  }
}
function buildAura(parent, item, model) {
  const c = item.art?.color || '#8b6bff', c2 = item.art?.color2 || '#c7b3ff';
  const g = group(parent, 0, model.torsoY + .15, 0);
  mesh(g, torus(.74, .012, 8, 48), glowMat(c2, { transparent: true, opacity: .55, blending: THREE.AdditiveBlending }), 0, -.1, 0, { rx: PI / 2, shadow: false });
  mesh(g, torus(.55, .01, 8, 42), glowMat(c2, { transparent: true, opacity: .35, blending: THREE.AdditiveBlending }), 0, .1, 0, { rx: PI / 2.7, shadow: false });
  const light = new THREE.PointLight(c, 1.8, 3.6); light.position.set(0, .2, .6); g.add(light);
  g.userData.aura = true;
  return g;
}
function buildWizardHat(parent, rig, look) {
  const g = group(parent, 0, rig.top - .02, 0);
  const wool = mat(look.hat || '#3b1d6e', 'soft', { roughness: .52 });
  const gold = mat('#ffd166', 'metal', { metalness: .55, roughness: .22 });
  mesh(g, cylinder(.55, .6, .06, 40), wool, 0, .02, 0);
  const lower = mesh(g, cone(.36, .56, 32), wool, -.02, .32, 0, { rz: .06 });
  const upper = mesh(g, cone(.19, .42, 28), wool, -.12, .7, 0, { rz: .3 });
  mesh(g, cylinder(.285, .29, .1, 30), gold, 0, .13, 0);
  starMesh(g, .11, gold, -.12, .92, 0);
  return g;
}
function buildCrescent(parent, look) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, .58, 0, TAU, false);
  const hole = new THREE.Path();
  hole.absarc(.22, 0, .49, 0, TAU, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: .07, bevelEnabled: true, bevelSize: .015, bevelThickness: .012, bevelSegments: 2, curveSegments: 20 });
  geo.center();
  const g = group(parent, -.22, .34, -.52);
  mesh(g, geo, glowMat(look.light, { transparent: true, opacity: .82 }), 0, 0, 0, { shadow: false });
  return g;
}
function buildOrbitRing(parent, model, look) {
  const g = group(parent, 0, model.torsoY + .05, 0);
  const ring = mesh(g, torus(1.02, .022, 10, 56), glowMat(look.accent, { transparent: true, opacity: .7, blending: THREE.AdditiveBlending }), 0, 0, 0, { rx: 1.18, rz: .18, shadow: false });
  const moon = mesh(g, ball(.095), mat(look.light, 'soft'), .92, .1, .26, { shadow: false });
  return { group: g, ring, moon };
}
function buildRibbons(parent, model, look) {
  const rib = mat(look.light, 'soft', { transparent: true, opacity: .72, roughness: .3, side: THREE.DoubleSide });
  const g = group(parent, 0, 0, 0);
  const left = tube([[.35, 1.55, -.05], [.8, 1.2, .2], [1.02, .72, .05], [.82, .3, -.15]], .045, rib, g);
  const right = tube([[-.35, 1.55, -.05], [-.8, 1.28, .12], [-.94, .86, -.1], [-.6, .42, .12]], .032, rib, g);
  return { group: g, left, right };
}
function addWhiskers(parent, mats, faceZ) {
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    mesh(parent, cylinder(.006, .009, .34, 5), mats.dark, side * .36, -.14 + i * .045, faceZ * .99, { rz: PI / 2 + side * .12, ry: side * .2, shadow: false });
  }
}
function addFlower(parent, mats, x, y, z) {
  const g = group(parent, x, y, z);
  for (let i = 0; i < 5; i++) {
    const a = i * (TAU / 5);
    mesh(g, ball(.055, 1, .55, .6), mat('#ffd6e7', 'soft'), Math.cos(a) * .08, Math.sin(a) * .08, 0, { shadow: false });
  }
  mesh(g, ball(.045), mat('#ffd166', 'soft'), 0, 0, .035, { shadow: false });
}
function addDragonFins(parent, mats) {
  for (let i = 0; i < 4; i++) mesh(parent, cone(.11, .32, 12), mats.accent, 0, .52 - i * .18, -.38 - i * .03, { rx: -.45 });
}
function buildEffect(parent, item, model) {
  const c = item.art?.color || '#ffd166', c2 = item.art?.color2 || '#fff2b3';
  const g = group(parent, 0, model.torsoY, 0);
  if (item.art?.style === 'orbit') {
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const ring = mesh(g, torus(.72 + i * .1, .018, 8, 48), glowMat(i === 1 ? c2 : c, { transparent: true, opacity: .72, blending: THREE.AdditiveBlending }), 0, 0, 0, { shadow: false });
      ring.rotation.set(PI / 2.5 + i * .4, i * .7, 0);
      rings.push(ring);
    }
    return { group: g, rings };
  }
  const sparkles = [];
  for (let i = 0; i < 12; i++) {
    const s = starMesh(g, .05, glowMat(i % 3 ? c : c2, { transparent: true, opacity: .9, blending: THREE.AdditiveBlending }), Math.sin(i * 2.1) * .85, Math.cos(i * 1.7) * .75 + .1, Math.sin(i * 1.3) * .55);
    sparkles.push(s);
  }
  return { group: g, sparkles };
}

/* ---------- main model ---------- */
function createModel(character, wear = []) {
  const look = lookFor(character);
  const slots = {};
  for (const item of wear) if (item?.slot) slots[item.slot] = item;
  const root = new THREE.Group();
  const body = group(root);
  const head = new THREE.Group(); root.add(head);
  const isBot = look.shape === 'bot' || look.shape === 'mech' || look.shape === 'runner';
  const isMech = look.shape === 'mech';
  const isFloating = look.shape === 'spirit' || look.shape === 'cosmic';
  const build = look.build || 'round';
  const torsoSX = isMech ? 1 : isBot ? 1 : build === 'wide' ? 1.16 : build === 'slim' ? .88 : build === 'tiny' ? .92 : 1;
  const torsoW = isMech ? 1.36 : isBot ? 1.02 : .98 * torsoSX;
  const torsoH = isMech ? 1.02 : .9;
  const torsoD = isMech ? .92 : .82;
  const torsoY = isFloating ? 1.32 : build === 'tiny' ? .96 : build === 'tall' ? 1.08 : 1.02;
  const headY = isFloating ? 2.02 : build === 'tiny' ? 1.7 : build === 'short' ? 1.78 : build === 'tall' ? 1.94 : 1.84;
  const headR = look.shape === 'alien' ? .78 : isMech ? .58 : isBot ? .68 : .72;
  const legLen = build === 'tiny' ? .2 : build === 'short' ? .24 : build === 'tall' ? .38 : .3;
  const hipY = legLen + .21;
  const materialKind = look.material || 'soft';
  const mats = {
    main: mat(look.main, materialKind),
    light: mat(look.light, 'soft'),
    accent: mat(look.accent, materialKind === 'metal' ? 'metal' : 'soft'),
    dark: mat(look.dark || '#22182f', 'soft', { roughness: .5 }),
    white: mat('#fffefb', 'gloss'),
    pupil: mat(look.eye, 'gloss'),
    iris: mat('#' + color(look.accent).lerp(color(look.eye), .5).getHexString(), 'gloss', { emissive: color(look.accent).lerp(color(look.eye), .5), emissiveIntensity: .12 }),
    shine: mat('#ffffff', 'gloss'),
    blush: new THREE.MeshBasicMaterial({ color: color(look.cheek || '#ffb9d6'), transparent: true, opacity: .42, depthWrite: false })
  };
  const model = {
    root, body, head, look, slots, mats, torsoW, torsoH, torsoD, torsoY, headY, headR,
    arms: [], legs: [], eyes: [], brows: [], mouths: {}, tail: null, ears: [], wings: [], orbit: null, aura: null, effect: null,
    rig: { top: headR * .9, eyeY: headR * .1, front: headR * .94, side: headR * .92 },
    phase: Math.random() * TAU, blink: 0, expression: 'happy', motion: 'idle', motionStart: 0, sad: 0
  };

  /* torso */
  if (isFloating) {
    mesh(body, ball(.66, 1.05, .95, .92), mats.main, 0, torsoY, 0);
    mesh(body, ball(.38, 1.03, .82, .24), mats.light, 0, torsoY - .02, torsoD * .42);
    const wisp = group(body, 0, torsoY - .55, 0);
    for (let i = 0; i < 4; i++) {
      mesh(wisp, cone(.22 - i * .035, .36, 24), i === 3 ? mats.light : mats.main, Math.sin(i * 2.2) * .1, -i * .14, Math.cos(i * 1.4) * .06, { rz: Math.sin(i * 1.3) * .18 });
    }
    model.wisp = wisp;
  } else {
    mesh(body, rbox(torsoW, torsoH, torsoD, isMech ? .3 : .32, 5), mats.main, 0, torsoY, 0);
    mesh(body, ball(.34, 1.02, .9, .24), mats.light, 0, torsoY - .03, torsoD * .44);
    if (isBot) {
      mesh(body, rbox(torsoW * .56, .22, .05, .1), mats.dark, 0, torsoY - .18, torsoD * .5);
      mesh(body, torus(.17, .022, 8, 26), glowMat(look.accent), 0, torsoY + .16, torsoD * .53, { shadow: false });
      mesh(body, rbox(.05, torsoH * .7, .02, .01), mats.dark, -.41, torsoY + .02, torsoD * .51);
      mesh(body, rbox(.05, torsoH * .7, .02, .01), mats.dark, .41, torsoY + .02, torsoD * .51);
    }
    if (isMech) {
      for (const side of [-1, 1]) mesh(body, ball(.3, 1.2, .8, 1), mats.accent, side * (torsoW * .56), torsoY + .32, 0);
      mesh(body, rbox(.38, .12, .08, .04), mats.light, -.38, torsoY + .12, torsoD * .5);
      mesh(body, rbox(.2, .08, .06, .03), mats.light, -.4, torsoY - .02, torsoD * .52);
    }
    if (look.shape === 'dragon' || look.shape === 'oni') {
      for (let i = 0; i < 4; i++) mesh(body, rbox(.32, .045, .08, .02), mats.light, 0, torsoY - .28 + i * .13, torsoD * .55);
    }
  }

  /* legs */
  if (!isFloating) {
    const legOffset = isMech ? .36 : build === 'wide' ? .32 : build === 'slim' ? .25 : .29;
    const legR = isMech ? .21 : build === 'wide' ? .19 : .17;
    for (const side of [-1, 1]) {
      const hip = group(root, side * legOffset, hipY, 0);
      mesh(hip, capsule(legR, isMech ? .36 : legLen, 6, 14), mats.main, 0, -legLen / 2 - .02, 0);
      mesh(hip, rbox(isMech ? .44 : .35, .18, .5, .08), mats.dark, 0, -legLen - .12, .08);
      model.legs.push({ group: hip, side, hipY });
    }
  }

  /* arms */
  for (const side of [-1, 1]) {
    const arm = group(root, side * (torsoW * .48 + .16), torsoY + .34, 0);
    arm.rotation.z = side * .24;
    mesh(arm, capsule(isMech ? .17 : isBot ? .115 : .145, isBot ? .32 : .4, 5, 14), mats.main, 0, -.28, 0);
    const hand = mesh(arm, ball(isMech ? .2 : .16, 1, 1, 1, 22, 16), isBot ? mats.accent : mats.light, 0, -.55, .02);
    if (isBot) mesh(hand, torus(.09, .025, 6, 18), mats.dark, 0, 0, -.08);
    model.arms.push({ group: arm, side });
  }

  /* head */
  head.position.y = headY;
  let faceZ = headR * .94;
  if (isBot) {
    const hw = isMech ? .92 : .98, hh = isMech ? .7 : .82, hd = isMech ? .7 : .76;
    mesh(head, rbox(hw, hh, hd, .3, 5), mats.main, 0, 0, 0);
    const screen = mesh(head, rbox(hw * .76, hh * .52, .07, .12), mat(look.screen || '#0a1422', 'gloss', { roughness: .12, metalness: .2 }), 0, .02, hd * .5);
    model.rig.front = hd * .55;
    model.rig.top = hh * .5;
    model.rig.side = hw * .5;
    model.rig.eyeY = .06;
    faceZ = hd * .56;
    for (const side of [-1, 1]) {
      if (look.noDiscs) continue;
      mesh(head, cylinder(.2, .2, .08, 22), mats.accent, side * hw * .5, -.02, 0, { rz: PI / 2 });
      mesh(head, torus(.14, .02, 8, 22), glowMat(look.eye, { transparent: true, opacity: .8 }), side * (hw * .5 + .045), -.02, 0, { ry: PI / 2, shadow: false });
    }
    if (look.ears === 'disc') {
      for (const side of [-1, 1]) mesh(head, cylinder(.14, .19, .12, 20), mats.light, side * (hw * .52 + .02), .14, -.02, { rz: PI / 2 });
    }
    if (look.antenna) {
      const a = group(head, 0, hh * .5, -.02);
      mesh(a, cylinder(.025, .035, .38, 10), mats.dark, 0, .2, 0);
      mesh(a, ball(.075), glowMat(look.accent), 0, .42, 0, { shadow: false });
      model.antenna = a;
    }
    if (look.crest === 'bolt') {
      const shape = new THREE.Shape();
      shape.moveTo(.02, .46); shape.lineTo(-.18, .12); shape.lineTo(-.03, .1); shape.lineTo(-.16, -.3); shape.lineTo(.2, .08); shape.lineTo(.04, .1); shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: .09, bevelEnabled: true, bevelSize: .018, bevelThickness: .018, bevelSegments: 2, curveSegments: 2 });
      geo.center();
      const crest = group(head, 0, hh * .46, .02);
      mesh(crest, geo, glowMat(look.accent), 0, .17, 0, { rz: -.08, shadow: false });
      model.crest = crest;
    } else if (look.crest === 'fin') {
      for (let i = 0; i < 3; i++) mesh(head, rbox(.1, .4 - i * .08, .2, .03), i === 0 ? mats.accent : mats.main, .2 + i * .12, hh * .4 - i * .02, -.18 - i * .1, { rx: -.55, rz: .28 + i * .12 });
    }
    if (look.horns) {
      for (const side of [-1, 1]) {
        mesh(head, cone(isMech ? .14 : .1, isMech ? .46 : .36, 18), mats.light, side * (isMech ? .4 : .38), hh * .42, -.08, { rz: side * -.45, rx: -.18 });
        if (isMech) mesh(head, cone(.07, .24, 14), mats.accent, side * .43, hh * .42 + .22, -.02, { rz: side * -.65, rx: -.18 });
      }
    }
    /* screen eyes */
    for (const side of [-1, 1]) {
      const eye = group(head, side * hw * .2, .06, faceZ + .045);
      mesh(eye, rbox(.17, .14, .03, .06), glowMat(look.eye, { toneMapped: false }), 0, 0, 0, { shadow: false });
      mesh(eye, rbox(.08, .05, .01, .02), mat('#ffffff', 'gloss'), -.02, .025, .025, { shadow: false });
      model.eyes.push({ group: eye, bot: true });
    }
    model.mouths.smile = mesh(head, rbox(.2, .035, .02, .015), glowMat(look.accent), 0, -.18, faceZ + .045, { shadow: false });
    model.mouths.sad = mesh(head, rbox(.16, .025, .02, .012), glowMat(look.accent), 0, -.2, faceZ + .045, { shadow: false });
    model.mouths.o = mesh(head, torus(.045, .014, 6, 18), glowMat(look.accent), 0, -.2, faceZ + .045, { shadow: false });
    model.browL = makeBrow(head, -.18, .25, faceZ + .02, mats.dark, -1);
    model.browR = makeBrow(head, .18, .25, faceZ + .02, mats.dark, 1);
    model.browL.visible = model.browR.visible = false;
  } else {
    const headMesh = mesh(head, ball(headR, 1.06, .98, .98, 48, 34), mats.main, 0, 0, 0);
    model.headMesh = headMesh;
    faceZ = headR * .94;
    model.rig.front = faceZ;
    model.rig.side = headR * .92;
    model.rig.top = headR * .9;
    /* muzzle / cheeks */
    if (look.muzzle || look.shape === 'bear' || look.shape === 'cat') {
      mesh(head, ball(.34, 1.15, .6, .35), mats.light, 0, -.16, faceZ * .82);
      if (look.shape === 'bear') mesh(head, ball(.1, 1.25, .8, .7), mats.dark, 0, -.07, faceZ * 1.1);
      if (look.shape === 'dragon') mesh(head, ball(.12, 1.3, .8, .8), mats.dark, 0, -.03, faceZ * 1.12);
    }
    if (look.shape === 'dragon') {
      mesh(head, rbox(.62, .28, .35, .12), mats.light, 0, -.17, faceZ * .95);
      mesh(head, ball(.08, 1.2, .8, .8), mats.dark, -.15, -.06, faceZ * 1.27);
      mesh(head, ball(.08, 1.2, .8, .8), mats.dark, .15, -.06, faceZ * 1.27);
    }
    /* eyes */
    const eyeSpacing = look.shape === 'oni' ? .31 : look.threeEyes ? .26 : .25;
    const eyeR = look.shape === 'oni' ? .125 : look.threeEyes ? .16 : .19;
    for (const side of [-1, 1]) {
      const eye = makeEye(head, side * eyeSpacing, look.shape === 'oni' ? .12 : .08, faceZ * .98, eyeR, mats, 1);
      if (look.shape === 'oni') eye.group.rotation.z = side * -.2;
      model.eyes.push(eye);
    }
    if (look.threeEyes) {
      const third = makeEye(head, 0, .38, faceZ * .86, .095, mats, .9);
      model.eyes.push(third);
    }
    if (look.shape !== 'dragon' && look.shape !== 'bear') {
      mesh(head, ball(.045, 1.1, .8, .8, 16, 12), mats.accent, 0, -.03, faceZ * 1.09, { shadow: false });
    }
    /* cheeks */
    for (const side of [-1, 1]) mesh(head, ball(.13, 1, .55, .18), mats.blush, side * (eyeSpacing + .13), -.18, faceZ * .88, { shadow: false });
    /* brows */
    if (look.shape !== 'dragon') {
      model.browL = makeBrow(head, -eyeSpacing, .3 + .0, faceZ * .97, mats.accent, -1);
      model.browR = makeBrow(head, eyeSpacing, .3, faceZ * .97, mats.accent, 1);
    }
    /* mouth */
    const mouthZ = faceZ * (look.shape === 'dragon' ? 1.27 : 1.02);
    model.mouths.smile = makeMouth(head, mouthZ, look.shape === 'dragon' ? -.18 : -.14, mats.dark, 'smile');
    model.mouths.smile.rotation.z = PI + .2; model.mouths.smile.position.x = .035;
    model.mouths.sad = makeMouth(head, mouthZ, look.shape === 'dragon' ? -.13 : -.08, mats.dark, 'frown');
    model.mouths.o = makeMouth(head, mouthZ, look.shape === 'dragon' ? -.19 : -.14, mats.dark, 'o');
    /* animal extras */
    if (look.ears === 'cat') {
      for (const side of [-1, 1]) {
        const e = group(head, side * .44, headR * .72, 0);
        mesh(e, cone(.24, .42, 4), mats.main, 0, 0, 0, { rz: side * -.16, ry: PI / 4 });
        mesh(e, cone(.14, .26, 4), mats.blush, 0, -.02, .1, { rz: side * -.16, ry: PI / 4, shadow: false });
        model.ears.push(e);
      }
    } else if (look.ears === 'bunny') {
      for (const side of [-1, 1]) {
        const e = group(head, side * .28, headR * .78, -.02);
        mesh(e, capsule(.13, .5, 8, 16), mats.main, 0, .2, 0, { rz: side * -.12 });
        mesh(e, capsule(.075, .36, 6, 14), mats.blush, 0, .2, .08, { rz: side * -.12 });
        model.ears.push(e);
      }
    } else if (look.ears === 'bear') {
      for (const side of [-1, 1]) {
        const e = group(head, side * .48, headR * .63, -.02);
        mesh(e, ball(.22, 1, 1, .7), mats.main, 0, 0, 0);
        mesh(e, ball(.13, 1, 1, .45), mats.blush, 0, 0, .09, { shadow: false });
        model.ears.push(e);
      }
    } else if (look.ears === 'elf') {
      for (const side of [-1, 1]) {
        const e = group(head, side * .62, .06, -.02);
        mesh(e, cone(.18, .56, 24), mats.main, 0, 0, 0, { rz: side * -1.18, rx: -.16 });
        mesh(e, cone(.1, .38, 18), mats.blush, 0, 0, .07, { rz: side * -1.18, rx: -.16, shadow: false });
        model.ears.push(e);
      }
    }
    if (look.horns) {
      for (const side of [-1, 1]) {
        const h = group(head, side * .34, headR * .68, -.04);
        const big = look.shape === 'dragon' || look.shape === 'oni';
        mesh(h, cone(big ? .145 : .1, big ? .5 : .36, 18), mats.light, 0, .15, 0, { rz: side * (big ? -.4 : -.3), rx: -.2 });
        if (big) mesh(h, cone(.07, .24, 14), mats.light, side * .09, .34, 0, { rz: side * -.55, rx: -.2 });
        if (look.shape === 'oni') mesh(h, cone(.05, .2, 12), mats.accent, 0, .36, 0, { rz: side * -.3, rx: -.2 });
        model.ears.push(h);
      }
    }
    if (look.shape === 'dragon') {
      addDragonFins(head, mats);
      for (const side of [-1, 1]) mesh(head, cone(.06, .22, 12), mats.light, side * .22, .5, -.18, { rz: side * -.3 });
    }
    if (look.shape === 'oni') {
      for (const side of [-1, 1]) mesh(head, cone(.045, .18, 12), mats.white, side * .19, -.27, faceZ * .98, { rx: .05 });
    }
    if (look.antenna) {
      const a = group(head, 0, headR * .84, -.02);
      mesh(a, cylinder(.022, .028, .34, 10), mats.accent, 0, .16, 0);
      mesh(a, ball(.07), glowMat(look.light), 0, .35, 0, { shadow: false });
      model.antenna = a;
    }
    if (look.halo) {
      const halo = mesh(head, torus(.36, .022, 10, 40), glowMat(look.light, { transparent: true, opacity: .9 }), 0, headR * 1.15, -.02, { rx: PI / 2, shadow: false });
      model.halo = halo;
    }
    if (look.tuft === 'curl') {
      const tuft = group(head, 0, headR * .9, .06);
      mesh(tuft, ball(.15, 1, 1, .8), mats.accent, 0, .02, 0);
      mesh(tuft, ball(.11, 1, 1, .8), mats.light, .12, .13, -.02);
      mesh(tuft, ball(.07), mats.accent, .2, .22, -.04);
    } else if (look.tuft === 'leaf') {
      for (let i = 0; i < 4; i++) mesh(head, cone(.11, .52 - i * .05, 18), i === 1 ? mats.light : mats.accent, (i - 1.5) * .13, headR * .9, 0, { rz: (i - 1.5) * .32, rx: -.2 });
    } else if (look.tuft === 'star') {
      starMesh(head, .16, glowMat(look.accent), 0, headR * 1.12, .02);
    }
    if (look.mane) {
      for (let i = 0; i < 9; i++) {
        const a = -1.5 + i * .38;
        mesh(head, cone(.13, .38, 12), mats.dark, Math.sin(a) * .62, .34 + Math.cos(a) * .12, -.22, { rz: Math.sin(a) * -.55, rx: -.4 });
      }
      mesh(head, cone(.16, .34, 14), mats.dark, 0, headR * 1.02, -.05, { rz: .06 });
    }
    if (look.spikes) {
      for (let i = 0; i < 4; i++) mesh(head, cone(.09, .25, 12), mats.accent, 0, .28 - i * .14, -.5 - i * .04, { rx: -.35 });
    }
    if (look.stars) {
      for (let i = 0; i < 6; i++) {
        const a = i * 2.3;
        mesh(head, ball(.022), glowMat(look.light), Math.cos(a) * .55, .25 + Math.sin(a) * .3, .53 + Math.sin(a * 2) * .1, { shadow: false });
      }
    }
    if (look.shape === 'space') {
      const dome = mesh(head, new THREE.SphereGeometry(headR * 1.06, 40, 28), glassMat(look.light), 0, .02, 0);
      model.dome = dome;
      mesh(head, torus(headR * .95, .055, 10, 40), mats.light, 0, -.33, 0, { rx: PI / 2 });
    }
    if (look.wizardHat) model.wizardHat = buildWizardHat(head, model.rig, look);
    if (look.crescent) model.crescent = buildCrescent(head, look);
    if (look.whiskers) addWhiskers(head, mats, faceZ);
    if (look.flower) addFlower(head, mats, .5, .4, .32);
    if (look.ribbons) model.ribbons = buildRibbons(root, model, look);
  }

  /* tail */
  if (look.tail === 'cat') {
    const tail = group(root, .36, .78, -.4);
    tube([[0, 0, 0], [.25, .16, -.12], [.49, .4, -.1], [.46, .68, .04], [.28, .82, .12]], .075, mats.main, tail);
    mesh(tail, ball(.09), mats.light, .28, .82, .12);
    model.tail = tail;
  } else if (look.tail === 'dragon') {
    const tail = group(root, .28, .54, -.22);
    tube([[0, 0, 0], [.24, .04, -.25], [.5, .18, -.4], [.78, .4, -.32], [.9, .62, -.12]], .13, mats.main, tail);
    for (let i = 0; i < 3; i++) mesh(tail, cone(.09, .24, 12), mats.accent, .27 + i * .2, .08 + i * .18, -.25 - i * .02, { rx: -.4, rz: .25 });
    mesh(tail, cone(.16, .32, 12), mats.accent, .9, .7, -.1, { rz: -.5 });
    model.tail = tail;
  } else if (look.tail === 'puff') {
    mesh(root, ball(.16), mats.light, 0, .72, -.46);
  }
  if (look.orbitRing || look.ring) model.orbit = buildOrbitRing(root, model, look);
  if (look.ring) {
    const auraRing = mesh(root, torus(1.22, .012, 8, 56), glowMat(look.accent, { transparent: true, opacity: .4, blending: THREE.AdditiveBlending }), 0, model.torsoY + .08, 0, { rx: 1.35, rz: -.4, shadow: false });
    model.auraRing = auraRing;
  }
  if (look.stars) {
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4, r = .72 + (i % 3) * .13;
      mesh(root, ball(.025), glowMat(i % 2 ? look.light : look.accent), Math.cos(a) * r, model.torsoY + Math.sin(i * 1.7) * .7, Math.sin(a) * r * .4, { shadow: false });
    }
  }

  /* accessories */
  const headWear = ['hair', 'hat', 'glasses', 'headphones', 'mask'];
  for (const slot of headWear) if (slots[slot]) {
    if (slot === 'hair') buildHair(head, slots.hair, model.rig);
    if (slot === 'hat') buildHat(head, slots.hat, model.rig);
    if (slot === 'glasses') buildGlasses(head, slots.glasses, model.rig);
    if (slot === 'headphones') buildHeadphones(head, slots.headphones, model.rig);
    if (slot === 'mask') buildMask(head, slots.mask, mats, model.rig);
  }
  if (model.dome && headWear.some(s => slots[s] && s !== 'glasses' && s !== 'mask')) model.dome.visible = false;
  if (model.wizardHat && (slots.hat || slots.hair || slots.headphones)) model.wizardHat.visible = false;
  if (slots.outfit) buildOutfit(root, slots.outfit, model);
  if (slots.wings) model.wings = buildWings(root, slots.wings, model);
  if (slots.back) buildBack(root, slots.back, model);
  if (slots.shoes && model.legs.length) buildShoes(root, slots.shoes, model);
  if (slots.aura) model.aura = buildAura(root, slots.aura, model);
  if (slots.effect) model.effect = buildEffect(root, slots.effect, model);

  /* expressions */
  model.setExpression = expression => {
    model.expression = expression;
    const happy = expression === 'happy' || expression === 'idle';
    const sad = expression === 'sad';
    const surprised = expression === 'surprised';
    model.mouths.smile.visible = happy;
    model.mouths.sad.visible = sad;
    model.mouths.o.visible = surprised;
    for (const eye of model.eyes) eye.group.scale.setScalar(surprised ? (eye.bot ? 1.18 : 1.16) : sad ? .94 : 1);
    if (model.browL && model.browR) {
      model.browL.visible = model.browR.visible = true;
      model.browL.rotation.z = sad ? .3 : happy ? -.2 : 0;
      model.browR.rotation.z = sad ? -.3 : happy ? .2 : 0;
      model.browL.position.y = surprised ? .38 : .325;
      model.browR.position.y = surprised ? .38 : .325;
    }
    model.sad = sad ? 1 : 0;
  };
  model.setBlink = v => {
    model.blink = clamp(v, 0, 1);
    const open = 1 - model.blink * .9;
    for (const eye of model.eyes) eye.group.scale.y = open;
  };
  model.setExpression('happy');
  model.root.userData.model = model;
  return model;
}

/* ---------- animation ---------- */
function animateModel(model, t, motion) {
  const look = model.look;
  const idleSpeed = look.personality === 'hyper' ? 2.5 : look.personality === 'bouncy' ? 2.1 : 1.55;
  const idleAmp = look.personality === 'hyper' ? .05 : look.personality === 'bouncy' ? .04 : look.personality === 'shy' ? .018 : .026;
  const bob = Math.sin(t * idleSpeed + model.phase) * idleAmp;
  const breathe = Math.sin(t * idleSpeed * .72 + model.phase) * .012;
  let jump = 0, spin = 0, crouch = 0;
  const phase = Math.max(0, t - model.motionStart);
  if (motion === 'walk') {
    const w = Math.sin(t * 7.2);
    jump = Math.abs(Math.sin(t * 7.2)) * .035;
    for (const leg of model.legs) leg.group.rotation.x = w * .58 * -leg.side;
    for (const arm of model.arms) arm.group.rotation.x = w * .5 * arm.side;
    model.body.rotation.z = Math.sin(t * 3.6) * .035;
    model.head.rotation.z = -Math.sin(t * 3.6) * .03;
  } else if (motion === 'dance') {
    const d = Math.sin(t * 4.2);
    jump = Math.abs(Math.sin(t * 4.2)) * .06;
    spin = Math.sin(t * 2.1) * .28;
    model.body.rotation.z = d * .12;
    model.head.rotation.z = -d * .1;
    for (const arm of model.arms) { arm.group.rotation.x = -1.5 + d * arm.side; arm.group.rotation.z = arm.side * .85; }
    for (const leg of model.legs) leg.group.rotation.x = d * .32 * leg.side;
  } else if (motion === 'jump' || motion === 'celebrate') {
    const p = clamp(phase / (motion === 'celebrate' ? 1.15 : .95), 0, 1);
    crouch = p < .18 ? Math.sin((p / .18) * PI) * .16 : 0;
    jump = Math.sin(p * PI) * (motion === 'celebrate' ? .72 : .6);
    spin = motion === 'celebrate' ? p * TAU : 0;
    for (const arm of model.arms) { arm.group.rotation.z = arm.side * (1.55 + Math.sin(p * PI) * .25); arm.group.rotation.x = -.5; }
    for (const leg of model.legs) leg.group.rotation.x = -Math.sin(p * PI) * .5;
    model.head.rotation.x = -Math.sin(p * PI) * .12;
  } else if (motion === 'wave') {
    const p = clamp(phase / 1.3, 0, 1);
    const arm = model.arms[1];
    arm.group.rotation.z = 1.7;
    arm.group.rotation.x = Math.sin(phase * 12) * .3;
    model.head.rotation.z = Math.sin(phase * 5) * .04;
    if (p > .8) arm.group.rotation.z = 1.7 * (1 - (p - .8) / .2);
  } else {
    for (const arm of model.arms) { arm.group.rotation.x = Math.sin(t * idleSpeed * .8 + arm.side) * .055; arm.group.rotation.z = arm.side * (.24 + Math.sin(t * idleSpeed * .55) * .02); }
    for (const leg of model.legs) leg.group.rotation.x = 0;
    model.body.rotation.z = Math.sin(t * idleSpeed * .55) * .008;
    model.head.rotation.z = Math.sin(t * idleSpeed * .62 + .5) * .025;
  }
  if (motion !== 'walk' && motion !== 'dance') { model.body.rotation.z = 0; model.head.rotation.z = 0; }
  if (model.sad) {
    model.head.rotation.x = .16; jump = Math.min(jump, 0); crouch += .04;
    model.body.rotation.z = 0;
  } else {
    model.head.rotation.x = 0;
  }
  model.root.position.y = jump - crouch + (model.look.shape === 'spirit' || model.look.shape === 'cosmic' ? Math.sin(t * 1.2 + model.phase) * .06 : 0);
  model.root.rotation.y = spin;
  model.body.scale.set(1 + breathe, 1 + breathe * .8, 1 + breathe);
  model.body.position.y = bob * .4;
  model.head.position.y = model.headY + bob * .8;
  model.head.rotation.y = Math.sin(t * .55 + model.phase) * .035;
  for (const ear of model.ears) ear.rotation.z = Math.sin(t * idleSpeed + ear.position.x) * .045;
  if (model.wisp) model.wisp.rotation.z = Math.sin(t * 1.4) * .08;
  if (model.antenna) model.antenna.rotation.z = Math.sin(t * 2.1 + 1) * .1;
  if (model.tail) model.tail.rotation.y = Math.sin(t * 1.7 + .5) * .28;
  if (model.wings.length) for (const wing of model.wings) wing.rotation.y = Math.sin(t * 2.2) * .12;
  if (model.halo) model.halo.rotation.z = t * .35;
  if (model.crescent) { model.crescent.rotation.z = Math.sin(t * .7) * .12; model.crescent.position.y = .34 + Math.sin(t * 1.1) * .025; }
  if (model.orbit) { model.orbit.group.rotation.y = t * .32; model.orbit.group.rotation.z = Math.sin(t * .6) * .06; model.orbit.moon.position.y = .1 + Math.sin(t * 1.5) * .04; }
  if (model.auraRing) { model.auraRing.rotation.z = t * .14; model.auraRing.rotation.x = 1.35 + Math.sin(t * .7) * .08; }
  if (model.ribbons) { model.ribbons.group.rotation.z = Math.sin(t * 1.05) * .035; model.ribbons.left.rotation.y = Math.sin(t * 1.3) * .06; }
  if (model.wizardHat) model.wizardHat.rotation.z = .015 + Math.sin(t * .8) * .012;
  if (model.effect?.rings) model.effect.rings.forEach((ring, i) => { ring.rotation.z = t * (.3 + i * .16); ring.rotation.x += .0015; });
  if (model.effect?.sparkles) model.effect.sparkles.forEach((s, i) => { s.position.y += Math.sin(t * 2 + i) * .0008; s.rotation.y = t * .6; });
  if (model.aura) model.aura.scale.setScalar(1 + Math.sin(t * 1.5) * .03);
  if (motion === 'jump' && phase > .95) model.motion = 'idle';
  if (motion === 'celebrate' && phase > 1.15) model.motion = 'idle';
  if (motion === 'wave' && phase > 1.3) model.motion = 'idle';
}

/* ---------- viewers ---------- */
const viewers = new Set();
let sharedObserver = null;
function ensureObserver() {
  if (sharedObserver) return sharedObserver;
  sharedObserver = new IntersectionObserver(entries => {
    for (const e of entries) { if (e.target.__vcharViewer) e.target.__vcharViewer.visible = e.isIntersecting; }
  }, { rootMargin: '120px' });
  return sharedObserver;
}

export function createViewer(el, { character, wear = [], interactive = true, autoRotate = true, controls = true } = {}) {
  if (!el) return null;
  const holder = document.createElement('div');
  holder.className = 'vchar3d';
  const renderer = newRenderer(el);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  holder.append(renderer.domElement);
  if (interactive) {
    const hint = document.createElement('span');
    hint.className = 'vchar3d-hint';
    hint.textContent = autoRotate ? 'Drag to turn' : '';
    holder.append(hint);
  }
  el.innerHTML = '';
  el.append(holder);
  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  addLights(scene);
  addFloor(scene);
  const camera = new THREE.PerspectiveCamera(27, 1, .1, 50);
  const target = new THREE.Vector3(0, 1.30, 0);
  let yaw = .12, pitch = .06, distance = 6.65;
  let model = createModel(character, wear);
  scene.add(model.root);
  setFrameFor(model);
  let frame = 0, last = performance.now(), disposed = false;
  let dragging = false, lastX = 0, lastY = 0, userTurned = false;
  const clock = { start: performance.now() };
  const confetti = [];
  const api = {
    el, holder, renderer, scene, camera, model,
    visible: true,
    setLook(nextCharacter, nextWear = []) {
      if (model) { scene.remove(model.root); disposeObject(model.root); }
      model = createModel(nextCharacter, nextWear);
      api.model = model;
      scene.add(model.root);
      setFrameFor(api.model);
      applyBackground(nextWear);
    },
    play(name) {
      if (!model) return;
      model.motion = name;
      model.motionStart = (performance.now() - clock.start) / 1000;
      if (name === 'celebrate') burst();
    },
    mood(expression) { model?.setExpression(expression); },
    react() {
      const lines = model?.look.lines || ['Hello!'];
      const line = lines[Math.floor(Math.random() * lines.length)];
      const actions = model?.look.personality === 'hyper' ? ['jump', 'dance'] : model?.look.personality === 'shy' ? ['wave'] : ['wave', 'jump'];
      api.play(actions[Math.floor(Math.random() * actions.length)]);
      return line;
    },
    setInteractive(on) { api.interactive = on; },
    dispose() { disposed = true; cancelAnimationFrame(frame); resizeObserver.disconnect(); sharedObserver?.unobserve(holder); el.__vcharViewer = null; viewers.delete(api); scene.remove(model.root); disposeObject(model.root); renderer.dispose(); renderer.domElement.remove(); scene.clear(); },
  };
  function setFrameFor(m) {
    const box = new THREE.Box3().setFromObject(m.root);
    const height = Math.max(2.15, box.max.y - Math.min(0, box.min.y));
    const width = Math.max(2, box.max.x - box.min.x);
    target.set(0, height * .52, 0);
    distance = Math.max(6.35, height * 2.55, width * 2.15);
  }
  function applyBackground(wear) {
    const bg = (wear || []).find(i => i?.slot === 'background');
    if (bg) {
      el.style.setProperty('--mascot-a', bg.art?.color || '#7c5cff');
      el.style.setProperty('--mascot-b', bg.art?.color2 || '#00c2ff');
      el.dataset.mascotBg = bg.art?.style || 'sunset';
    } else {
      el.style.removeProperty('--mascot-a'); el.style.removeProperty('--mascot-b'); delete el.dataset.mascotBg;
    }
  }
  function burst() {
    if (reduced()) return;
    const colors = [model.look.accent, model.look.light, '#ffd166', '#5eead4', '#ff7eb6'];
    for (let i = 0; i < 26; i++) {
      const s = .045 + Math.random() * .05;
      const m = new THREE.Mesh(rbox(s, s * .55, s * .22, s * .2, 2), new THREE.MeshBasicMaterial({ color: colors[i % colors.length], toneMapped: false }));
      m.position.set((Math.random() - .5) * 1.1, 1.8 + Math.random() * .6, .2 + Math.random() * .5);
      m.rotation.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU);
      m.userData = { vy: .6 + Math.random() * .9, vx: (Math.random() - .5) * 1.1, life: 0, spin: (Math.random() - .5) * 9 };
      scene.add(m); confetti.push(m);
    }
  }
  function tickConfetti(dt) {
    for (let i = confetti.length - 1; i >= 0; i--) {
      const m = confetti[i], d = m.userData;
      d.life += dt; m.position.x += d.vx * dt; m.position.y += d.vy * dt; d.vy -= 2.8 * dt; m.rotation.z += d.spin * dt; m.rotation.x += d.spin * .6 * dt;
      if (d.life > 1.8 || m.position.y < .02) { scene.remove(m); disposeObject(m); confetti.splice(i, 1); }
    }
  }
  function resize() {
    const r = holder.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const w = Math.round(r.width), h = Math.round(r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(holder);
  resize(); ensureObserver().observe(holder); holder.__vcharViewer = api;
  if (interactive) {
    holder.tabIndex = 0;
    holder.setAttribute('role', 'img');
    holder.setAttribute('aria-label', (character?.name || 'Viora mascot') + '. Drag or use arrow keys to turn.');
    holder.style.touchAction = 'none';
    const down = e => { dragging = true; userTurned = true; lastX = e.clientX; lastY = e.clientY; holder.setPointerCapture?.(e.pointerId); holder.classList.add('is-dragging'); };
    const move = e => { if (!dragging) return; yaw -= (e.clientX - lastX) * .009; pitch = clamp(pitch + (e.clientY - lastY) * .005, -.15, .5); lastX = e.clientX; lastY = e.clientY; };
    const up = e => { dragging = false; holder.releasePointerCapture?.(e.pointerId); holder.classList.remove('is-dragging'); };
    holder.addEventListener('pointerdown', down);
    holder.addEventListener('pointermove', move);
    holder.addEventListener('pointerup', up);
    holder.addEventListener('pointercancel', up);
    holder.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault(); userTurned = true;
      if (e.key === 'ArrowLeft') yaw += .16; if (e.key === 'ArrowRight') yaw -= .16;
      if (e.key === 'ArrowUp') pitch = clamp(pitch + .08, -.15, .5); if (e.key === 'ArrowDown') pitch = clamp(pitch - .08, -.15, .5);
    });
  }
  let blinkAt = (performance.now() - clock.start) / 1000 + 2.2, blinking = 0;
  function loop(now) {
    if (disposed) return;
    const t = (now - clock.start) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now;
    if (api.visible) {
      if (!dragging && autoRotate && !userTurned && !reduced()) yaw += dt * .12;
      camera.position.set(Math.sin(yaw) * distance * Math.cos(pitch), target.y + Math.sin(pitch) * distance, Math.cos(yaw) * distance * Math.cos(pitch));
      camera.lookAt(target);
      animateModel(model, t, model.motion || 'idle');
      if (t > blinkAt) { blinking = 1; blinkAt = t + 2.6 + Math.random() * 3.8; }
      if (blinking > 0) { blinking = Math.max(0, blinking - dt * 5.2); model.setBlink(blinking > .45 ? 1 : blinking > .12 ? .5 : 0); }
      else model.setBlink(0);
      tickConfetti(dt);
      renderer.render(scene, camera);
    }
    frame = requestAnimationFrame(loop);
  }
  frame = requestAnimationFrame(loop);
  el.__vcharViewer = api;
  viewers.add(api);
  applyBackground(wear);
  return api;
}

/* ---------- portraits ---------- */
let portraitRenderer = null, portraitScene = null, portraitCamera = null;
const portraitCache = new Map();
function ensurePortrait() {
  if (portraitRenderer) return true;
  try {
    portraitRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    portraitRenderer.setPixelRatio(1);
    portraitRenderer.setClearColor(0x000000, 0);
    portraitRenderer.outputColorSpace = THREE.SRGBColorSpace;
    portraitRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    portraitRenderer.toneMappingExposure = 1.14;
    portraitRenderer.shadowMap.enabled = true;
    portraitRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    portraitScene = new THREE.Scene();
    portraitScene.environment = studio(portraitRenderer);
    addLights(portraitScene);
    addFloor(portraitScene);
    portraitCamera = new THREE.PerspectiveCamera(27, 1, .1, 50);
    return true;
  } catch { return false; }
}
export function portrait(character, wear = [], { size = 360, view = 'full' } = {}) {
  if (!ensurePortrait()) return null;
  const key = [character?.id || 'nova', ...(wear || []).map(i => i?.id).filter(Boolean).sort(), view, size].join('|');
  if (portraitCache.has(key)) return portraitCache.get(key);
  const model = createModel(character, wear);
  portraitScene.add(model.root);
  portraitRenderer.setSize(size, size, false);
  portraitCamera.aspect = 1;
  if (view === 'bust') {
    const y = model.headY + model.headR * .08;
    portraitCamera.position.set(.1, y + .3, 4.05);
    portraitCamera.lookAt(0, y - .04, 0);
  } else {
    const box = new THREE.Box3().setFromObject(model.root);
    const height = Math.max(2.15, box.max.y);
    const width = Math.max(2, box.max.x - box.min.x);
    const z = Math.max(6.1, height * 2.5, width * 2.15);
    portraitCamera.position.set(.1, height * .52, z);
    portraitCamera.lookAt(0, height * .5, 0);
  }
  portraitCamera.updateProjectionMatrix();
  portraitRenderer.render(portraitScene, portraitCamera);
  let url = portraitRenderer.domElement.toDataURL('image/webp', .86);
  if (!url.startsWith('data:image/webp')) url = portraitRenderer.domElement.toDataURL('image/png');
  portraitScene.remove(model.root);
  disposeObject(model.root);
  if (portraitCache.size > 90) { const first = portraitCache.keys().next().value; portraitCache.delete(first); }
  portraitCache.set(key, url);
  return url;
}

/* ---------- public ---------- */
let ready = false, reason = '';
try {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  ready = !!gl;
  if (!ready) reason = 'WebGL is not available in this browser.';
} catch (error) { ready = false; reason = error?.message || 'WebGL is not available.'; }

const api = { ready, reason, createViewer, portrait, looks, THREE };
window.VioraMascot3D = api;
addEventListener('pagehide', () => { for (const v of [...viewers]) v.dispose(); }, { once: true });
dispatchEvent(new CustomEvent('viora:mascot-ready', { detail: { ready, reason } }));
