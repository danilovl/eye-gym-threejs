import * as THREE from 'three';

const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);

/** A set of thin curved hair ribbons (lashes, brows), tapering to the tip. */
export class Strands {
  constructor(count, segments, material) {
    this.n = count; this.k = segments;
    const verts = count * segments * 2;
    this.pos = new Float32Array(verts * 3);
    this.col = new Float32Array(verts * 3);
    const idx = [];
    for (let s = 0; s < count; s++) for (let j = 0; j < segments - 1; j++) {
      const a = (s * segments + j) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }

  /** Hair i: root, direction, curl (added towards the tip), length, root width, shade. */
  set(i, root, dir, curl, len, width, shade) {
    const k = this.k, P = this.pos, C = this.col;
    for (let j = 0; j < k; j++) {
      const f = j / (k - 1);
      _p.copy(root).addScaledVector(dir, len * f).addScaledVector(curl, len * f * f);
      _t.copy(dir).addScaledVector(curl, 2 * f);
      _s.crossVectors(_t, Z);
      if (_s.lengthSq() < 1e-6) _s.copy(X);
      _s.normalize().multiplyScalar(width * (1 - 0.85 * f));
      const v = (i * k + j) * 6;
      P[v] = _p.x - _s.x; P[v + 1] = _p.y - _s.y; P[v + 2] = _p.z - _s.z;
      P[v + 3] = _p.x + _s.x; P[v + 4] = _p.y + _s.y; P[v + 5] = _p.z + _s.z;
      const c = shade * (1 + 0.35 * f);
      C[v] = C[v + 3] = c; C[v + 1] = C[v + 4] = c * 0.72; C[v + 2] = C[v + 5] = c * 0.6;
    }
  }

  commit() {
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}
