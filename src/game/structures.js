import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { heightAt, isWater } from '../world/terrain.js';
import { fireModel, campModel } from '../world/models.js';

// What the player places in the world, and the question at the heart of the game: "is this spot safe?"
// A lit campfire is a small, temporary safe place. A palisade camp is a permanent one.

const B = CONFIG.build;
const W = CONFIG.world;

export const radiusOf = (structure) => (structure.type === 'camp' ? B.campRadius : B.fireRadius);
export const isLit = (structure) => structure.type === 'camp' || structure.fuel > 0;

/** A circle drawn on the ground, following the terrain. Shows the edge of a safe place. */
function groundRing(radius, colour) {
  const points = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const ring = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.7 }),
  );
  ring.userData.radius = radius;
  return ring;
}

/** Re-seat a ring's points on the terrain around (x, z). */
function drapeRing(ring, x, z) {
  const position = ring.geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, heightAt(x + position.getX(i), z + position.getZ(i)) + 0.25);
  }
  position.needsUpdate = true;
  ring.position.set(x, 0, z);
}

export function createStructures(scene, state) {
  const views = new Map(); // structure id → { group, flame, light, ring }

  const addView = (structure) => {
    const group = new THREE.Group();
    const y = heightAt(structure.x, structure.z);
    group.position.set(structure.x, y, structure.z);
    const fire = fireModel();
    group.add(fire);
    if (structure.type === 'camp') group.add(campModel(B.campRadius - 1));
    const light = new THREE.PointLight('#ffb060', 0, 45, 1.6);
    light.position.y = 2;
    group.add(light);
    scene.add(group);
    const ring = groundRing(radiusOf(structure), '#ffd28a');
    drapeRing(ring, structure.x, structure.z);
    scene.add(ring);
    views.set(structure.id, { group, flame: fire.userData.flame, light, ring });
  };

  const removeView = (structure) => {
    const view = views.get(structure.id);
    scene.remove(view.group, view.ring);
    views.delete(structure.id);
  };

  state.structures.forEach(addView);

  // The outline shown while choosing where to put something.
  const ghost = groundRing(B.fireRadius, '#ffffff');
  ghost.visible = false;
  scene.add(ghost);

  return {
    /** Every place that is safe right now, as circles. The town is always first. */
    zones() {
      const zones = [{ kind: 'town', x: 0, z: 0, radius: W.townRadius }];
      for (const structure of state.structures) {
        if (isLit(structure)) zones.push({ kind: structure.type, x: structure.x, z: structure.z, radius: radiusOf(structure), structure });
      }
      return zones;
    },

    /** The safe place containing this point, if any. */
    safeZoneAt(x, z) {
      return this.zones().find((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius) || null;
    },

    /** Can a campfire go here? Returns a reason when it cannot. */
    canPlace(x, z, from) {
      if (Math.hypot(x - from.x, z - from.z) > B.reach) return 'Too far away';
      if (Math.hypot(x, z) < W.townRadius + 6) return 'Too close to town';
      if (isWater(x, z)) return 'Not in the river';
      if (Math.abs(heightAt(x + 2, z) - heightAt(x - 2, z)) + Math.abs(heightAt(x, z + 2) - heightAt(x, z - 2)) > 3) return 'Too steep';
      if (state.structures.some((s) => Math.hypot(x - s.x, z - s.z) < 6)) return 'Too close to another fire';
      return null;
    },

    placeFire(x, z) {
      const structure = { id: state.nextId++, type: 'fire', x, z, fuel: B.fireCost.wood * B.secondsPerWood };
      state.structures.push(structure);
      addView(structure);
      return structure;
    },

    /** Turn a campfire into a permanent camp. */
    raiseCamp(structure) {
      removeView(structure);
      structure.type = 'camp';
      structure.fuel = 0;
      state.stashes[structure.id] = {};
      addView(structure);
    },

    addWood(structure) {
      structure.fuel = Math.min(structure.fuel + B.secondsPerWood, B.fireMaxWood * B.secondsPerWood);
    },

    showGhost(x, z, ok) {
      ghost.visible = true;
      ghost.material.color.set(ok ? '#ffe9a8' : '#ff5a4a');
      drapeRing(ghost, x, z);
    },
    hideGhost() {
      ghost.visible = false;
    },

    update(dt, clock) {
      for (const structure of state.structures) {
        if (structure.type === 'fire' && structure.fuel > 0) structure.fuel = Math.max(0, structure.fuel - dt);
        const view = views.get(structure.id);
        const lit = isLit(structure);
        const dying = structure.type === 'fire' && structure.fuel < 30;
        view.flame.visible = lit;
        view.flame.scale.setScalar((dying ? 0.55 : 1) * (0.9 + Math.sin(clock * 11 + structure.id) * 0.1));
        view.light.intensity = lit ? (dying ? 12 : 30) + Math.sin(clock * 13 + structure.id) * 3 : 0;
        view.ring.visible = lit;
        view.ring.material.opacity = dying ? 0.3 + Math.abs(Math.sin(clock * 4)) * 0.4 : 0.7;
      }
    },
  };
}
