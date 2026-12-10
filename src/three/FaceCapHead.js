import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp } from '../core/math.js';

const BASE = import.meta.env.BASE_URL;
const V3 = THREE.Vector3;

/**
 * Head model "Face Cap" (Bannaflak, shipped with the three.js examples): a scanned-style head
 * with 52 ARKit blendshapes. The model's own eyeballs are hidden; our EyeRig eyes take their place,
 * and the blendshapes move the lids, brows and cheeks to match the gaze.
 *
 * After loading, the model is scaled so that its eyeball radius is 1 and the midpoint between
 * the eyes is at the origin, matching the units used by EyeRig and the rest of the scene.
 */
export async function loadFaceCapHead(renderer, onProgress) {
  const ktx2 = new KTX2Loader().setTranscoderPath(BASE + 'basis/').detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(BASE + 'models/facecap.glb', e => onProgress?.(e.loaded, e.lengthComputable ? e.total : 0));
  ktx2.dispose();
  return new FaceCapHead(gltf.scene);
}

export class FaceCapHead {
  constructor(model) {
    this.group = new THREE.Group();
    this.group.add(model);
    model.updateMatrixWorld(true);

    // eyeballs of the model: centre and radius in model space
    const eyes = ['eyeRight', 'eyeLeft'].map(n => {
      const node = model.getObjectByName(n);
      const box = new THREE.Box3().setFromObject(node);
      return { node, c: box.getCenter(new V3()), r: box.getSize(new V3()).x / 2 };
    });
    // the character's right eye is on the viewer's left (−X) when the face looks along +Z
    eyes.sort((a, b) => a.c.x - b.c.x);
    const k = 1 / ((eyes[0].r + eyes[1].r) / 2);
    const mid = eyes[0].c.clone().add(eyes[1].c).multiplyScalar(0.5);
    model.scale.multiplyScalar(k);
    model.position.copy(mid).multiplyScalar(-k);
    this.eyeX = (eyes[1].c.x - eyes[0].c.x) / 2 * k;
    this.eyeY = 0;
    // The model's eyeballs become an invisible stencil mask: they mark exactly the pixels
    // seen through the eyelid opening, and our EyeRig eyes are drawn only there.
    const mask = new THREE.MeshBasicMaterial({
      colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1,
      stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp
    });
    for (const e of eyes) e.node.traverse(o => { if (o.isMesh) { o.material = mask; o.renderOrder = 1; } });
    this.eyeMeshes = eyes.map(e => e.node);

    this.mats = []; this.extras = [];
    model.traverse(o => {
      if (!o.isMesh || this.eyeMeshes.some(n => n === o || n.getObjectById(o.id))) return;
      if (o.morphTargetDictionary && o.morphTargetDictionary.eyeBlink_L !== undefined) {
        this.head = o;
        // the model ships with a neutral grey texture: tint it to skin and add a soft sheen
        o.material = new THREE.MeshPhysicalMaterial({
          map: o.material.map, color: new THREE.Color('#f2bda4'), roughness: 0.56,
          sheen: 0.35, sheenColor: new THREE.Color('#ffc2a8'), sheenRoughness: 0.45,
          clearcoat: 0.06, clearcoatRoughness: 0.6, specularIntensity: 0.4, envMapIntensity: 0.7
        });
      }
      else this.extras.push(o);   // teeth and other inner parts, hidden in muscle mode
      this.mats.push(o.material);
    });
    this.dict = this.head.morphTargetDictionary;
    this.inf = this.head.morphTargetInfluences;
    this.skinMat = this.head.material;
    this.#buildGhost();

    model.updateMatrixWorld(true);
    this.box = new THREE.Box3().setFromObject(model);
    this.xray = null;
  }

  #set(name, v) { const i = this.dict[name]; if (i !== undefined) this.inf[i] = clamp(v, 0, 1); }

  /**
   * Muscle-mode look: a depth-only copy of the head hides the inner mouth and back faces,
   * then a "ghost" skin is drawn on top — nearly clear where it faces the camera, denser at the silhouette.
   */
  #buildGhost() {
    const h = this.head;
    this.depthOnly = new THREE.Mesh(h.geometry, new THREE.MeshBasicMaterial({ colorWrite: false }));
    this.depthOnly.morphTargetInfluences = h.morphTargetInfluences;
    this.depthOnly.morphTargetDictionary = h.morphTargetDictionary;
    this.depthOnly.renderOrder = 10;   // after the eyes and muscles, before the ghost skin
    this.depthOnly.visible = false;
    h.add(this.depthOnly);

    this.ghostMat = new THREE.MeshStandardMaterial({
      map: this.skinMat.map, color: new THREE.Color('#f2bda4'), roughness: 0.6,
      transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth
    });
    this.ghostMat.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        gl_FragColor.a = mix(0.62, 0.1, pow(facing, 1.6));`);
    };
  }

  #setXray(on) {
    if (this.xray === on) return;
    this.xray = on;
    this.head.material = on ? this.ghostMat : this.skinMat;
    this.depthOnly.visible = on;
    for (const o of this.extras) o.visible = !on;
  }

  /** o: { eyes: {R: {yaw, pitch}, L: {...}}, closed (0…1), squeeze (0…1), xray } */
  update(o) {
    this.#setXray(!!o.xray);
    const open = 1 - o.closed;
    for (const [side, s, n] of [['R', '_R', 1], ['L', '_L', -1]]) {
      const { yaw, pitch } = o.eyes[side];
      const inward = n * yaw;   // R eye sits at −X, so looking towards +X is inward
      this.#set('eyeLookUp' + s, (pitch / 0.5) * open);
      this.#set('eyeLookDown' + s, (-pitch / 0.5) * open);
      this.#set('eyeLookIn' + s, (inward / 0.7) * 0.7 * open);
      this.#set('eyeLookOut' + s, (-inward / 0.7) * 0.7 * open);
      this.#set('eyeWide' + s, (pitch / 0.6) * 0.35 * open);
      this.#set('eyeBlink' + s, o.closed);
      this.#set('eyeSquint' + s, o.squeeze * 0.9);
      this.#set('browDown' + s, o.squeeze * 0.8);
      this.#set('browOuterUp' + s, (pitch / 0.6) * 0.4 * open);
      this.#set('cheekSquint' + s, o.squeeze * 0.6);
    }
    this.#set('browInnerUp', (pitch => pitch / 0.6 * 0.3)(o.eyes.R.pitch) * open);
    this.#set('noseSneer_L', o.squeeze * 0.4);
    this.#set('noseSneer_R', o.squeeze * 0.4);
  }
}
