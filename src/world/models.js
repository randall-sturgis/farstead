import * as THREE from 'three';
import { part, merge, flatMaterial, SHAPE } from './shapes.js';

// Low-poly models, each a handful of coloured boxes and cones merged into one mesh.
// Nothing here is meant to be looked at closely; the camera sits well back.

const material = flatMaterial();
const mesh = (parts) => new THREE.Mesh(merge(parts), material);
const cone6 = SHAPE.cone(6);
const cone4 = SHAPE.cone(4);
const post = SHAPE.post(6, 1);

// --- Geometry for things drawn many times (see flora.js) ---

export const treeGeometry = () =>
  merge([
    part(post, '#6b4a2f', { at: [0, 1.2, 0], size: [0.28, 2.4, 0.28] }),
    part(cone6, '#ffffff', { at: [0, 3.4, 0], size: [1.7, 3.2, 1.7] }),
    part(cone6, '#ffffff', { at: [0, 5.2, 0], size: [1.2, 2.6, 1.2] }),
  ]);

export const bushGeometry = () =>
  merge([
    part(SHAPE.blob, '#4f8a3a', { at: [0, 0.5, 0], size: [0.9, 0.6, 0.9] }),
    part(SHAPE.blob, '#b8324a', { at: [0.45, 0.75, 0.2], size: 0.16 }),
    part(SHAPE.blob, '#b8324a', { at: [-0.3, 0.85, -0.3], size: 0.16 }),
    part(SHAPE.blob, '#b8324a', { at: [-0.1, 0.7, 0.55], size: 0.16 }),
  ]);

export const bareBushGeometry = () =>
  merge([part(SHAPE.blob, '#4f8a3a', { at: [0, 0.5, 0], size: [0.9, 0.6, 0.9] })]);

export const branchGeometry = () =>
  merge([
    part(SHAPE.box, '#7a5a3a', { at: [0, 0.1, 0], turn: [0, 0.4, 0], size: [1.3, 0.14, 0.14] }),
    part(SHAPE.box, '#7a5a3a', { at: [0.2, 0.12, 0.2], turn: [0, -0.7, 0], size: [0.8, 0.12, 0.12] }),
  ]);

export const herbGeometry = () =>
  merge([
    part(cone4, '#6fa58c', { at: [0, 0.3, 0], size: [0.25, 0.6, 0.25] }),
    part(SHAPE.blob, '#d9e6ff', { at: [0, 0.7, 0], size: 0.22 }),
    part(SHAPE.blob, '#d9e6ff', { at: [0.2, 0.5, 0.1], size: 0.14 }),
  ]);

// --- One-off models ---

export function personModel(tunic = '#3d6f9e') {
  return mesh([
    part(SHAPE.box, '#4a3b2c', { at: [-0.18, 0.4, 0], size: [0.22, 0.8, 0.26] }),
    part(SHAPE.box, '#4a3b2c', { at: [0.18, 0.4, 0], size: [0.22, 0.8, 0.26] }),
    part(SHAPE.box, tunic, { at: [0, 1.2, 0], size: [0.7, 0.85, 0.4] }),
    part(SHAPE.box, tunic, { at: [-0.45, 1.2, 0], size: [0.18, 0.7, 0.22] }),
    part(SHAPE.box, tunic, { at: [0.45, 1.2, 0], size: [0.18, 0.7, 0.22] }),
    part(SHAPE.box, '#e0b48c', { at: [0, 1.88, 0], size: [0.42, 0.42, 0.42] }),
    part(SHAPE.box, '#5a3d24', { at: [0, 2.12, -0.03], size: [0.46, 0.12, 0.46] }),
  ]);
}

/** A four-legged animal facing +z. */
function quadruped({ body, belly, length, height, girth, head, ears, tail }) {
  const leg = height * 0.55;
  const parts = [
    part(SHAPE.box, body, { at: [0, leg + girth / 2, 0], size: [girth, girth, length] }),
    part(SHAPE.box, belly, { at: [0, leg + girth * 0.9, length / 2 + head / 3], size: [head * 0.8, head * 0.8, head] }),
    part(SHAPE.box, body, { at: [0, leg + girth * 0.8, length / 2 + head * 0.95], size: [head * 0.45, head * 0.4, head * 0.6] }),
    part(SHAPE.box, body, { at: [0, leg + girth * 0.7, -length / 2 - tail / 2], turn: [-0.5, 0, 0], size: [0.12, 0.12, tail] }),
  ];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(part(SHAPE.box, belly, { at: [sx * girth * 0.32, leg / 2, sz * length * 0.38], size: [0.14, leg, 0.14] }));
  }
  for (const sx of [-1, 1]) {
    parts.push(part(cone4, body, { at: [sx * head * 0.28, leg + girth * 0.9 + head * 0.55, length / 2 + head / 4], size: [0.1, ears, 0.1] }));
  }
  return mesh(parts);
}

export const wolfModel = (dark) =>
  quadruped({
    body: dark ? '#3a3a40' : '#77787c', belly: dark ? '#2a2a2e' : '#5c5d61',
    length: 1.5, height: 1.0, girth: 0.55, head: 0.5, ears: 0.25, tail: 0.7,
  });

export const deerModel = () =>
  quadruped({
    body: '#a8743f', belly: '#8c5f33',
    length: 1.6, height: 1.7, girth: 0.6, head: 0.45, ears: 0.5, tail: 0.25,
  });

export const carcassModel = (colour) =>
  mesh([part(SHAPE.box, colour, { at: [0, 0.25, 0], turn: [0, 0, 0.2], size: [0.6, 0.45, 1.5] })]);

export function fireModel() {
  const stones = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    stones.push(part(SHAPE.blob, '#8a8a86', { at: [Math.cos(a) * 0.8, 0.12, Math.sin(a) * 0.8], size: 0.26 }));
  }
  stones.push(part(SHAPE.box, '#5b4027', { at: [0, 0.18, 0], turn: [0, 0.6, 0], size: [1.1, 0.16, 0.16] }));
  stones.push(part(SHAPE.box, '#5b4027', { at: [0, 0.18, 0], turn: [0, -0.6, 0], size: [1.1, 0.16, 0.16] }));
  const group = new THREE.Group();
  group.add(mesh(stones));
  const flame = new THREE.Mesh(
    merge([
      part(cone6, '#ff9a2e', { at: [0, 0.7, 0], size: [0.42, 1.1, 0.42] }),
      part(cone6, '#ffd75e', { at: [0, 0.55, 0], size: [0.24, 0.7, 0.24] }),
    ]),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  group.add(flame);
  group.userData.flame = flame;
  return group;
}

/** A ring of sharpened stakes with a gap for a gate, a lean-to and a chest. */
export function campModel(radius) {
  const parts = [];
  const count = Math.round(radius * 2.2);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    if (Math.abs(a - Math.PI / 2) < 0.22) continue; // the gate
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    parts.push(part(post, '#6e4f33', { at: [x, 1.1, z], size: [0.3, 2.2, 0.3] }));
    parts.push(part(cone6, '#806040', { at: [x, 2.45, z], size: [0.3, 0.5, 0.3] }));
  }
  parts.push(part(SHAPE.box, '#8a6b45', { at: [-3, 1.1, -2.5], turn: [0.5, 0.5, 0], size: [3.2, 0.12, 2.6] }));
  parts.push(part(SHAPE.box, '#c9b98f', { at: [-3, 0.15, -2.2], turn: [0, 0.5, 0], size: [2.2, 0.2, 1.1] }));
  parts.push(part(SHAPE.box, '#6a4a2a', { at: [3, 0.4, -2.5], turn: [0, -0.4, 0], size: [1.3, 0.8, 0.8] }));
  return mesh(parts);
}

function house(parts, x, z, w, d, h, wall, roof, turn = 0) {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  parts.push(part(SHAPE.box, wall, { at: [x, h / 2, z], turn: [0, turn, 0], size: [w, h, d] }));
  parts.push(part(cone4, roof, { at: [x, h + h * 0.35, z], turn: [0, turn + Math.PI / 4, 0], size: [Math.max(w, d) * 0.82, h * 0.7, Math.max(w, d) * 0.82] }));
  parts.push(part(SHAPE.box, '#4a3320', { at: [x + sin * (d / 2), 0.8, z + cos * (d / 2)], turn: [0, turn, 0], size: [0.9, 1.6, 0.1] }));
}

/** The settlement. `spots` says where each clickable place stands. */
export function townModel(radius, spots) {
  const parts = [];
  house(parts, spots.inn.x, spots.inn.z, 8, 6, 4, '#b89a6d', '#8a3f2f', 0.2);
  house(parts, -15, 9, 5, 5, 3, '#a89272', '#6d5a3a', 1.1);
  house(parts, 14, 10, 5, 4.5, 3, '#b0a080', '#6d5a3a', -0.8);
  house(parts, -3, -19, 5.5, 5, 3, '#a89272', '#73452f', 0);
  // The trader's stall: four posts and an awning.
  const t = spots.trader;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(part(post, '#6e4f33', { at: [t.x + sx * 1.6, 1.2, t.z + sz * 1.1], size: [0.12, 2.4, 0.12] }));
  }
  parts.push(part(SHAPE.box, '#c2573a', { at: [t.x, 2.5, t.z], turn: [0.12, 0, 0], size: [3.8, 0.12, 2.8] }));
  parts.push(part(SHAPE.box, '#8a6b45', { at: [t.x, 0.5, t.z + 0.9], size: [3.2, 1, 0.7] }));
  // The well.
  const w = spots.well;
  parts.push(part(post, '#8f8f8a', { at: [w.x, 0.45, w.z], size: [1.1, 0.9, 1.1] }));
  parts.push(part(post, '#3b6f8f', { at: [w.x, 0.8, w.z], size: [0.85, 0.3, 0.85] }));
  parts.push(part(post, '#6e4f33', { at: [w.x - 1, 1.3, w.z], size: [0.1, 2.6, 0.1] }));
  parts.push(part(post, '#6e4f33', { at: [w.x + 1, 1.3, w.z], size: [0.1, 2.6, 0.1] }));
  parts.push(part(cone4, '#73452f', { at: [w.x, 2.9, w.z], turn: [0, Math.PI / 4, 0], size: [1.7, 0.8, 1.7] }));
  // A low fence marks the edge of safety, with gaps at the four roads.
  const count = 72;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    if (Math.abs(Math.sin(a * 2)) < 0.12) continue;
    parts.push(part(post, '#7a5a3a', { at: [Math.cos(a) * radius, 0.6, Math.sin(a) * radius], size: [0.16, 1.2, 0.16] }));
    const mid = a + Math.PI / count;
    parts.push(part(SHAPE.box, '#7a5a3a', { at: [Math.cos(mid) * radius, 0.8, Math.sin(mid) * radius], turn: [0, -mid, 0], size: [0.08, 0.1, (Math.PI * 2 * radius) / count] }));
  }
  const group = new THREE.Group();
  group.add(mesh(parts));
  const keeper = personModel('#9e5a3d');
  keeper.position.set(t.x, 0, t.z - 0.2);
  group.add(keeper);
  return group;
}
