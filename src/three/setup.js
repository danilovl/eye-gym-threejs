import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const BG = '#0e1013';
/** Background colour in output sRGB space. */
export const BG_SRGB = new THREE.Vector3(14 / 255, 16 / 255, 19 / 255);

export function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.95;
  return r;
}

/** Environment for reflections: wet sheen on the cornea, sclera and skin. */
export function addEnvironment(renderer, scene, intensity = 0.55) {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = intensity;
  pm.dispose();
}

export function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff1e6, 0x2a1d1a, 0.4));
  const key = new THREE.DirectionalLight(0xfff0e0, 1.6); key.position.set(-4, 6, 10); scene.add(key);
  const fill = new THREE.DirectionalLight(0xbcd4ff, 0.55); fill.position.set(7, 0, 6); scene.add(fill);
  const rim = new THREE.DirectionalLight(0x9fc3ff, 0.8); rim.position.set(-6, 3, -7); scene.add(rim);
}

/** Watches the canvas size and calls cb(w, h). */
export function observeSize(canvas, renderer, cb) {
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cb(w, h);
  };
  new ResizeObserver(fit).observe(canvas);
  fit();
}
