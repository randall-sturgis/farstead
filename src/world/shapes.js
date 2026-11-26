import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Helpers for building low-poly models out of coloured primitives.
// Every model in the game is a handful of these merged into one mesh.

const scratchColor = new THREE.Color();
const scratchMatrix = new THREE.Matrix4();
const scratchQuaternion = new THREE.Quaternion();

/**
 * One coloured primitive, moved into place.
 * `at` = [x, y, z] position, `turn` = [x, y, z] rotation in radians, `size` = scale (number or [x, y, z]).
 */
export function part(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 } = {}) {
  const shaped = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const scale = Array.isArray(size) ? size : [size, size, size];
  scratchQuaternion.setFromEuler(new THREE.Euler(turn[0], turn[1], turn[2]));
  scratchMatrix.compose(new THREE.Vector3(...at), scratchQuaternion, new THREE.Vector3(...scale));
  shaped.applyMatrix4(scratchMatrix);

  scratchColor.set(color);
  const count = shaped.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = scratchColor.r;
    colors[i * 3 + 1] = scratchColor.g;
    colors[i * 3 + 2] = scratchColor.b;
  }
  shaped.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  shaped.deleteAttribute('uv');
  return shaped;
}

export function merge(parts) {
  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

/** The shared look of everything solid: flat-shaded, coloured per vertex. */
export function flatMaterial(options = {}) {
  return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...options });
}

/**
 * A flat material whose mesh can be shrunk toward a point on its own vertical axis.
 * Used to drop leaves from trees and to press grass down under snow.
 * Set `material.userData.shrink.value` between 0 (gone) and 1 (full size).
 */
export function shrinkableMaterial(pivotHeight, options = {}) {
  const material = flatMaterial(options);
  material.userData.shrink = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uShrink = material.userData.shrink;
    shader.uniforms.uPivotHeight = { value: pivotHeight };
    shader.vertexShader =
      'uniform float uShrink;\nuniform float uPivotHeight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 shrinkPivot = vec3(0.0, uPivotHeight, 0.0);
        transformed = shrinkPivot + (transformed - shrinkPivot) * uShrink;`,
      );
  };
  return material;
}

// Common primitives, created once and reused.
export const SHAPE = {
  box: new THREE.BoxGeometry(1, 1, 1),
  blob: new THREE.IcosahedronGeometry(1, 0),
  roundBlob: new THREE.IcosahedronGeometry(1, 1),
  cone: (sides = 6) => new THREE.ConeGeometry(1, 1, sides),
  post: (sides = 6, topRadius = 1) => new THREE.CylinderGeometry(topRadius, 1, 1, sides),
};
