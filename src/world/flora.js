import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { seededRandom, clamp } from '../core/math.js';
import { createNoise2D } from '../core/noise.js';
import { dangerAt, heightAt, riverDistance } from './terrain.js';
import { flatMaterial } from './shapes.js';
import { treeGeometry, bushGeometry, bareBushGeometry, branchGeometry, herbGeometry } from './models.js';

// Everything that grows and can be gathered: trees, fallen branches, berry bushes, moonwort.
// Each is a "node" with a position; each kind is drawn as one instanced mesh for speed.
// What grows where follows the danger gradient: the good stuff is further out.

const G = CONFIG.gather;

export const NODE_KINDS = {
  tree: { name: 'Tree', pickHeight: 3, regrow: G.treeRegrow },
  branch: { name: 'Fallen branch', pickHeight: 0.2, regrow: G.branchRegrow },
  bush: { name: 'Berry bush', pickHeight: 0.6, regrow: G.bushRegrow },
  herb: { name: 'Moonwort', pickHeight: 0.5, regrow: G.herbRegrow },
};

const CELL = 16;
const cellKey = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

export function createFlora(scene) {
  const random = seededRandom(CONFIG.seed + 99);
  const clumps = createNoise2D(CONFIG.seed + 21);
  const nodes = [];
  const grid = new Map();
  const R = CONFIG.world.radius + 60;

  const tryAdd = (kind, chance) => {
    const x = (random() * 2 - 1) * R;
    const z = (random() * 2 - 1) * R;
    const d = Math.hypot(x, z);
    if (d < CONFIG.world.townRadius + 5 || riverDistance(x, z) < 7) return;
    const danger = dangerAt(x, z);
    if (random() > chance(danger, clumps(x / 55, z / 55), d)) return;
    const node = { kind, x, z, y: heightAt(x, z), danger, gone: false, backAt: 0, turn: random() * 6.28, size: 0.8 + random() * 0.5 };
    nodes.push(node);
    const key = cellKey(x, z);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(node);
  };

  for (let i = 0; i < 16000; i++) tryAdd('tree', (danger, clump) => clamp(0.04 + danger * 0.9 + clump * 0.25));
  for (let i = 0; i < 4500; i++) tryAdd('branch', (danger, clump) => clamp(0.25 + danger * 0.5 + clump * 0.2));
  for (let i = 0; i < 2600; i++) tryAdd('bush', (danger, clump) => clamp(0.9 - Math.abs(danger - 0.3) * 2.2 + clump * 0.3));
  for (let i = 0; i < 2600; i++) tryAdd('herb', (danger) => clamp((danger - 0.6) * 1.6));

  // One instanced mesh per kind (bushes have a second, berry-less look for when they are picked).
  const geometries = { tree: treeGeometry(), branch: branchGeometry(), bush: bushGeometry(), herb: herbGeometry() };
  const meshes = {};
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const colour = new THREE.Color();
  const lightLeaf = new THREE.Color('#5f9a44');
  const darkLeaf = new THREE.Color('#24443a');

  const writeMatrix = (node, scale) => {
    quaternion.setFromAxisAngle(up, node.turn);
    matrix.compose(new THREE.Vector3(node.x, node.y - 0.05, node.z), quaternion, new THREE.Vector3(scale, scale, scale));
    return matrix;
  };

  for (const kind of Object.keys(geometries)) {
    const ofKind = nodes.filter((node) => node.kind === kind);
    const instanced = new THREE.InstancedMesh(geometries[kind], flatMaterial(), ofKind.length);
    ofKind.forEach((node, i) => {
      node.index = i;
      instanced.setMatrixAt(i, writeMatrix(node, node.size));
      // Trees darken toward the deepwood. Trunks are tinted too, which is fine at this distance.
      if (kind === 'tree') instanced.setColorAt(i, colour.lerpColors(lightLeaf, darkLeaf, node.danger));
    });
    instanced.frustumCulled = false;
    scene.add(instanced);
    meshes[kind] = instanced;
  }
  const bushCount = meshes.bush.count;
  const bareBushes = new THREE.InstancedMesh(bareBushGeometry(), flatMaterial(), bushCount);
  bareBushes.frustumCulled = false;
  matrix.makeScale(0, 0, 0);
  for (let i = 0; i < bushCount; i++) bareBushes.setMatrixAt(i, matrix);
  scene.add(bareBushes);

  const show = (node, visible) => {
    const instanced = meshes[node.kind];
    instanced.setMatrixAt(node.index, writeMatrix(node, visible ? node.size : 0));
    instanced.instanceMatrix.needsUpdate = true;
    if (node.kind === 'bush') {
      bareBushes.setMatrixAt(node.index, writeMatrix(node, visible ? 0 : node.size));
      bareBushes.instanceMatrix.needsUpdate = true;
    }
  };

  const regrowing = [];

  return {
    nodes,
    /** All nodes still standing within `radius` of a point. */
    near(x, z, radius) {
      const found = [];
      const reach = Math.ceil(radius / CELL);
      const cx = Math.floor(x / CELL);
      const cz = Math.floor(z / CELL);
      for (let i = cx - reach; i <= cx + reach; i++) {
        for (let j = cz - reach; j <= cz + reach; j++) {
          const cell = grid.get(`${i},${j}`);
          if (!cell) continue;
          for (const node of cell) {
            if (!node.gone && Math.hypot(node.x - x, node.z - z) <= radius) found.push(node);
          }
        }
      }
      return found;
    },
    /** Take a node out of the world until it regrows. `now` is game time in seconds. */
    harvest(node, now) {
      node.gone = true;
      node.backAt = now + NODE_KINDS[node.kind].regrow;
      regrowing.push(node);
      show(node, false);
    },
    update(now) {
      for (let i = regrowing.length - 1; i >= 0; i--) {
        if (now >= regrowing[i].backAt) {
          regrowing[i].gone = false;
          show(regrowing[i], true);
          regrowing.splice(i, 1);
        }
      }
    },
  };
}

