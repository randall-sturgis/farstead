import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, lerp, ramp } from '../core/math.js';
import { createNoise2D, fbm, ridged } from '../core/noise.js';

// The land: how high it is, how dangerous it is, and where the river runs.
// Everything else in the game asks these functions rather than reading the mesh.

const W = CONFIG.world;
const heightNoise = createNoise2D(CONFIG.seed);
const dangerNoise = createNoise2D(CONFIG.seed + 7);
const colourNoise = createNoise2D(CONFIG.seed + 13);

export const WATER_LEVEL = -0.6;
const RIVER_HALF_WIDTH = 5;

/** The river runs roughly north–south, east of town. This is its x position at a given z. */
export function riverX(z) {
  return 105 + 30 * Math.sin(z / 70) + 12 * Math.sin(z / 23 + 1.3);
}

/** How far a point is from the river's centre line (close enough to true distance for our purposes). */
export function riverDistance(x, z) {
  return Math.abs(x - riverX(z));
}

/** True where the ground lies under the river's surface. */
export const isWater = (x, z) => riverDistance(x, z) < 17 && heightAt(x, z) < WATER_LEVEL;

/**
 * The danger gradient, 0 (town) → 1 (deep wilderness). This is the land's own danger;
 * night adds to it separately (see `threatAt` in main.js).
 */
export function dangerAt(x, z) {
  const d = Math.hypot(x, z);
  const base = ramp(W.dangerStart, W.dangerFull, d);
  const patchy = fbm(dangerNoise, x / 140, z / 140, 2) * 0.18 * ramp(40, 120, d);
  const farBank = W.riverDangerBump * ramp(0, 30, x - riverX(z));
  return clamp(base + patchy + farBank);
}

export const ZONES = [
  { upTo: 0.3, name: 'Meadow' },
  { upTo: 0.65, name: 'Woods' },
  { upTo: 2, name: 'Deepwood' },
];
export const zoneName = (danger) => ZONES.find((zone) => danger < zone.upTo).name;

export function heightAt(x, z) {
  const d = Math.hypot(x, z);
  const danger = dangerAt(x, z);
  const awayFromTown = ramp(W.townRadius + 5, W.townRadius + 70, d);
  const rolling = fbm(heightNoise, x / 90, z / 90, 4) * (1.5 + 9 * danger);
  const crags = ridged(heightNoise, x / 60 + 40, z / 60, 3) * 7 * ramp(0.6, 1, danger);
  const land = 2 + (rolling + crags) * awayFromTown;
  // The river bed is cut into whatever land it crosses.
  return lerp(-1.5, land, ramp(RIVER_HALF_WIDTH - 1, 17, riverDistance(x, z)));
}

const meadow = new THREE.Color('#7fae52');
const woods = new THREE.Color('#4f7f3c');
const deep = new THREE.Color('#2f4a35');
const town = new THREE.Color('#a89a6a');
const bank = new THREE.Color('#9a8f6b');

function groundColour(x, z, out) {
  const danger = dangerAt(x, z);
  if (danger < 0.45) out.lerpColors(meadow, woods, danger / 0.45);
  else out.lerpColors(woods, deep, clamp((danger - 0.45) / 0.45));
  out.lerp(town, 1 - ramp(W.townRadius - 8, W.townRadius + 4, Math.hypot(x, z)));
  out.lerp(bank, 1 - ramp(RIVER_HALF_WIDTH, RIVER_HALF_WIDTH + 5, riverDistance(x, z)));
  out.multiplyScalar(1 + colourNoise(x / 9, z / 9) * 0.06);
  return out;
}

export function buildTerrain() {
  const group = new THREE.Group();
  const size = W.radius * 2 + 160;
  const segments = 220;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colours = new Float32Array(position.count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, heightAt(x, z));
    groundColour(x, z, colour);
    colours.set([colour.r, colour.g, colour.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  group.add(ground);

  // The river: a ribbon of water following the centre line.
  const steps = 160;
  const ribbon = [];
  const index = [];
  for (let i = 0; i <= steps; i++) {
    const z = -size / 2 + (size * i) / steps;
    const x = riverX(z);
    ribbon.push(x - 13, WATER_LEVEL, z, x + 13, WATER_LEVEL, z);
    if (i < steps) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const waterGeometry = new THREE.BufferGeometry();
  waterGeometry.setAttribute('position', new THREE.Float32BufferAttribute(ribbon, 3));
  waterGeometry.setIndex(index);
  waterGeometry.computeVertexNormals();
  const water = new THREE.Mesh(
    waterGeometry,
    new THREE.MeshLambertMaterial({ color: '#4d8fb0', transparent: true, opacity: 0.82 }),
  );
  group.add(water);
  return group;
}

/**
 * Where a ray from the camera meets the ground. Marches along the ray and refines,
 * which is far cheaper than testing every triangle of the terrain.
 */
export function groundHit(origin, direction, maxDistance = 400) {
  let previous = 0;
  for (let t = 1; t < maxDistance; t += 1.5) {
    const x = origin.x + direction.x * t;
    const y = origin.y + direction.y * t;
    const z = origin.z + direction.z * t;
    if (y <= Math.max(heightAt(x, z), WATER_LEVEL)) {
      let low = previous;
      let high = t;
      for (let i = 0; i < 8; i++) {
        const mid = (low + high) / 2;
        const mx = origin.x + direction.x * mid;
        const mz = origin.z + direction.z * mid;
        if (origin.y + direction.y * mid <= Math.max(heightAt(mx, mz), WATER_LEVEL)) high = mid;
        else low = mid;
      }
      return new THREE.Vector3(origin.x + direction.x * high, 0, origin.z + direction.z * high);
    }
    previous = t;
  }
  return null;
}
