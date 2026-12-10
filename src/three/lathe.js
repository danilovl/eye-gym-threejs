import * as THREE from 'three';

const TAU = Math.PI * 2;
let nn = new Float32Array(256);   // profile normals scratch

/**
 * Sets mesh's geometry to the lathe of pts (Vector2: x = radius, y = axial) with seg segments around.
 * The first call (or a change in point count / segments) builds a THREE.LatheGeometry; later calls only refill
 * its positions and normals in place — same vertex layout and normal rule as LatheGeometry — so animating a
 * shape allocates nothing and re-uploads two buffers instead of creating new ones.
 */
export function lathe(mesh, pts, seg = 128) {
  const g = mesh.geometry, n = pts.length;
  if (g.userData.n !== n || g.userData.seg !== seg) {
    g.dispose();
    mesh.geometry = new THREE.LatheGeometry(pts, seg);
    Object.assign(mesh.geometry.userData, { n, seg });
    for (const a of ['position', 'normal']) mesh.geometry.attributes[a].setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;   // the shape changes all the time; no bounding sphere to keep up to date
    return;
  }
  fillLathe(g, pts, seg);
}

/** Refills positions and normals of a LatheGeometry built from the same number of points and segments. */
export function fillLathe(g, pts, seg) {
  const n = pts.length;
  if (nn.length < n * 2) nn = new Float32Array(n * 2 + 64);
  // profile normals: (dy, −dx) of each segment, averaged with the previous one at the inner points;
  // the last point repeats the last segment's (LatheGeometry leaves that one unnormalised — shaders normalise)
  let px = 0, py = 0;
  for (let j = 0; j < n; j++) {
    if (j === n - 1) { nn[j * 2] = px; nn[j * 2 + 1] = py; break; }
    const cx = pts[j + 1].y - pts[j].y, cy = -(pts[j + 1].x - pts[j].x);
    let ax = cx, ay = cy;
    if (j) { ax += px; ay += py; }
    const l = Math.hypot(ax, ay) || 1;
    nn[j * 2] = ax / l; nn[j * 2 + 1] = ay / l;
    px = cx; py = cy;
  }
  const P = g.attributes.position.array, N = g.attributes.normal.array;
  for (let i = 0, k = 0; i <= seg; i++) {
    const phi = i / seg * TAU, s = Math.sin(phi), c = Math.cos(phi);
    for (let j = 0; j < n; j++, k += 3) {
      const r = pts[j].x;
      P[k] = r * s; P[k + 1] = pts[j].y; P[k + 2] = r * c;
      N[k] = nn[j * 2] * s; N[k + 1] = nn[j * 2 + 1]; N[k + 2] = nn[j * 2] * c;
    }
  }
  g.attributes.position.needsUpdate = true;
  g.attributes.normal.needsUpdate = true;
}
