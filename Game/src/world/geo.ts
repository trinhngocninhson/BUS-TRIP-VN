import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Collects coloured primitives and merges them into one vertex-coloured mesh (one draw call). */
export class Builder {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4): this {
    let x = g.index ? g.toNonIndexed() : g.clone();
    if (m) x.applyMatrix4(m);
    for (const n of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(n)) x.deleteAttribute(n);
    if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position!.count * 2), 2));
    const c = new THREE.Color(color), n = x.attributes.position!.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    x.setAttribute('color', new THREE.BufferAttribute(a, 3)); x.morphAttributes = {}; x.clearGroups();
    this.parts.push(x); g.dispose();
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, rx = 0, ry = 0, rz = 0): this { return this.add(new THREE.BoxGeometry(w, h, d), c, at(x, y, z, rx, ry, rz)); }
  cyl(r0: number, r1: number, h: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, seg = 12, rx = 0, ry = 0, rz = 0): this { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), c, at(x, y, z, rx, ry, rz)); }
  sph(r: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, sx = 1, sy = 1, sz = 1, seg = 14): this { return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), c, at(x, y, z).scale(new THREE.Vector3(sx, sy, sz))); }
  get empty(): boolean { return this.parts.length === 0; }
  geometry(): THREE.BufferGeometry { const g = mergeGeometries(this.parts, false)!; this.parts.forEach((p) => p.dispose()); this.parts = []; g.computeBoundingSphere(); return g; }
}
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
export function mesh(g: THREE.BufferGeometry, m: THREE.Material, cast = true, receive = true): THREE.Mesh { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = receive; return x; }
export function instanced(g: THREE.BufferGeometry, m: THREE.Material, ms: THREE.Matrix4[], cast = true, colors?: THREE.Color[]): THREE.InstancedMesh {
  const x = new THREE.InstancedMesh(g, m, ms.length); ms.forEach((a, i) => x.setMatrixAt(i, a)); colors?.forEach((c, i) => x.setColorAt(i, c));
  x.castShadow = cast; x.receiveShadow = true; x.computeBoundingSphere(); return x;
}
export function gridGeometry(nu: number, nv: number, f: (i: number, j: number) => { p: [number, number, number]; uv?: [number, number]; n?: [number, number, number]; k?: number }, keep?: (i: number, j: number) => boolean): THREE.BufferGeometry {
  const W = nu + 1, P = new Float32Array(W * (nv + 1) * 3), U = new Float32Array(W * (nv + 1) * 2), N = new Float32Array(P.length), K = new Float32Array(W * (nv + 1)), I: number[] = [];
  let hasN = false;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const o = j * W + i, r = f(i, j); P.set(r.p, o * 3); if (r.uv) U.set(r.uv, o * 2); if (r.n) { N.set(r.n, o * 3); hasN = true; } K[o] = r.k ?? 0; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (keep && !keep(i, j)) continue; const a = j * W + i, b = a + 1, c = a + W, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('aKind', new THREE.BufferAttribute(K, 1)); g.setIndex(I);
  if (hasN) g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); else g.computeVertexNormals();
  return g;
}
