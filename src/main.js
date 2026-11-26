import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, lerp } from './core/math.js';
import { buildTerrain, dangerAt, heightAt, groundHit, isWater } from './world/terrain.js';
import { createFlora, NODE_KINDS } from './world/flora.js';
import { townModel } from './world/models.js';
import { newState, loadState, saveState, clearSave, nightOf } from './game/state.js';
import { createStructures, isLit } from './game/structures.js';
import { createMobs } from './game/mobs.js';
import { createPlayer } from './game/player.js';
import { createActions } from './game/actions.js';
import { createUI } from './ui/hud.js';
import { createAudio } from './audio.js';

// Builds the world, owns the frame loop, the camera, and the mouse.
// The game rules are in game/actions.js; the numbers are in config.js.

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#b8d4e0', 60, 300);
const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 700);

const hemisphere = new THREE.HemisphereLight('#ffffff', '#6a7a55', 1.1);
const sun = new THREE.DirectionalLight('#fff2d6', 1.6);
sun.position.set(0.5, 1, 0.3);
scene.add(hemisphere, sun);

// --- The shared game object: every system gets what it needs from here ---

const state = loadState() || newState();
const g = {
  state,
  run: { sleeping: false, placing: false, dead: null }, // not saved
  /** Danger of the land plus the dark. Safe places are handled separately. */
  threatAt: (x, z) => clamp(dangerAt(x, z) + nightOf(state.time) * CONFIG.day.nightThreat),
  restart() {
    g.run.noSave = true;
    clearSave();
    location.reload();
  },
};

// Places in town you can click on.
const spots = {
  inn: { kind: 'inn', name: 'Inn', x: -11, z: -8, reach: 5.5, pickHeight: 2.5, pickRadius: 4 },
  trader: { kind: 'trader', name: 'Trader', x: 10, z: -8, reach: 3.4, pickHeight: 1.5, pickRadius: 2.4 },
  well: { kind: 'well', name: 'Well', x: 1, z: -3, reach: 2.6, pickHeight: 1, pickRadius: 1.5 },
};

scene.add(buildTerrain());
const town = townModel(CONFIG.world.townRadius, spots);
town.position.y = heightAt(0, 0);
scene.add(town);

g.flora = createFlora(scene);
g.structures = createStructures(scene, state);
g.mobs = createMobs(scene, g);
g.player = createPlayer(scene, state);
g.audio = createAudio();
g.ui = createUI(g);

// --- Small visual effects ---

const effects = [];
g.fx = {
  arrow(from, mob) {
    const a = new THREE.Vector3(from.x, heightAt(from.x, from.z) + 1.4, from.z);
    const b = new THREE.Vector3(mob.x, heightAt(mob.x, mob.z) + 0.8, mob.z);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([a, b]),
      new THREE.LineBasicMaterial({ color: '#fff3c4', transparent: true }),
    );
    scene.add(line);
    effects.push({ object: line, life: 0.25, total: 0.25 });
  },
  marker(x, z) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.5, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true }),
    );
    ring.position.set(x, Math.max(heightAt(x, z), -0.6) + 0.15, z);
    scene.add(ring);
    effects.push({ object: ring, life: 0.5, total: 0.5 });
  },
};

g.actions = createActions(g);

// --- Camera: orbits the player ---

const view = { yaw: 0.6, pitch: 0.85, distance: 46, focus: new THREE.Vector3(state.pos.x, 0, state.pos.z) };
function updateCamera(dt) {
  const target = new THREE.Vector3(state.pos.x, heightAt(state.pos.x, state.pos.z) + 1.5, state.pos.z);
  view.focus.lerp(target, Math.min(1, dt * 8));
  const flat = Math.cos(view.pitch) * view.distance;
  camera.position.set(
    view.focus.x + Math.sin(view.yaw) * flat,
    view.focus.y + Math.sin(view.pitch) * view.distance,
    view.focus.z + Math.cos(view.yaw) * flat,
  );
  camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 2);
  camera.lookAt(view.focus);
}

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// --- Picking: what is under the mouse? ---

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const projected = new THREE.Vector3();

function groundUnder(clientX, clientY) {
  pointer.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  return groundHit(raycaster.ray.origin, raycaster.ray.direction);
}

/**
 * Finds the thing nearest the cursor on screen (so tall things like trees can be clicked anywhere on them),
 * falling back to the river or bare ground.
 */
function pick(clientX, clientY) {
  const hit = groundUnder(clientX, clientY);
  const candidates = [];
  for (const mob of g.mobs.mobs) candidates.push({ type: 'mob', ref: mob, x: mob.x, z: mob.z, height: mob.pickHeight, radius: 1.3, name: mob.name });
  for (const carcass of g.mobs.carcasses) candidates.push({ type: 'carcass', ref: carcass, x: carcass.x, z: carcass.z, height: 0.3, radius: 1.1, name: carcass.name });
  for (const s of state.structures) candidates.push({ type: 'structure', ref: s, x: s.x, z: s.z, height: 0.6, radius: 1.4, name: s.type === 'camp' ? 'Your camp' : 'Campfire' });
  for (const spot of Object.values(spots)) candidates.push({ type: 'spot', ref: spot, x: spot.x, z: spot.z, height: spot.pickHeight, radius: spot.pickRadius, name: spot.name });
  if (hit) {
    for (const node of g.flora.near(hit.x, hit.z, 9)) {
      const kind = NODE_KINDS[node.kind];
      candidates.push({ type: 'node', ref: node, x: node.x, z: node.z, height: kind.pickHeight * node.size, radius: node.kind === 'tree' ? 1.5 : 0.9, name: kind.name });
    }
  }
  const pixelsPerUnitAtOne = window.innerHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
  let best = null;
  let bestScore = 1;
  for (const candidate of candidates) {
    projected.set(candidate.x, heightAt(candidate.x, candidate.z) + candidate.height, candidate.z);
    const depth = projected.distanceTo(camera.position);
    projected.project(camera);
    if (projected.z > 1) continue;
    const sx = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    const allowed = Math.max(12, (candidate.radius * pixelsPerUnitAtOne) / depth);
    const score = (Math.hypot(sx - clientX, sy - clientY) / allowed) * (candidate.type === 'mob' ? 0.7 : 1);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  if (best) return best;
  if (!hit) return null;
  if (isWater(hit.x, hit.z)) return { type: 'water', x: hit.x, z: hit.z, name: 'River' };
  return { type: 'ground', x: hit.x, z: hit.z };
}

function hintFor(picked) {
  if (picked.type === 'ground') return '';
  if (picked.type === 'water') return 'River · drink';
  if (picked.type === 'mob') return `${picked.name} · attack`;
  if (picked.type === 'carcass') return `${picked.name} · butcher`;
  if (picked.type === 'structure') return picked.ref.type === 'fire' && !isLit(picked.ref) ? 'Cold campfire' : picked.name;
  if (picked.type === 'node' && picked.ref.kind === 'tree') return state.tools.hatchet ? 'Tree · chop' : 'Tree · needs a hatchet';
  if (picked.type === 'node') return `${picked.name} · gather`;
  return picked.name;
}

// --- Mouse and keys ---

const mouse = { x: 0, y: 0, over: false, leftDown: false, leftHeldFor: 0, downX: 0, downY: 0, orbiting: false, dragged: false };

function clickWorld(x, y) {
  g.audio.start();
  if (g.run.dead) return;
  if (g.run.sleeping) return g.actions.wake('You get up.');
  if (g.run.placing) {
    const hit = groundUnder(x, y);
    if (hit) g.actions.place(hit.x, hit.z);
    return;
  }
  g.ui.closePanel();
  const picked = pick(x, y);
  if (!picked) return;
  if (picked.type === 'ground') {
    g.player.walkTo(picked.x, picked.z);
    g.fx.marker(picked.x, picked.z);
  } else g.player.approach(g.actions.targetFor(picked));
}

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  if (event.button === 0) {
    mouse.leftDown = true;
    mouse.leftHeldFor = 0;
    mouse.downX = event.clientX;
    mouse.downY = event.clientY;
  } else {
    mouse.orbiting = true;
    mouse.dragged = false;
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (mouse.orbiting) {
    view.yaw -= event.movementX * 0.006;
    view.pitch = clamp(view.pitch + event.movementY * 0.005, 0.3, 1.45);
    if (Math.abs(event.movementX) + Math.abs(event.movementY) > 2) mouse.dragged = true;
  }
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  mouse.over = true;
});
canvas.addEventListener('pointerup', (event) => {
  if (event.button === 0) {
    if (mouse.leftDown && Math.hypot(event.clientX - mouse.downX, event.clientY - mouse.downY) < 6 && mouse.leftHeldFor < 0.3) {
      clickWorld(event.clientX, event.clientY);
    }
    mouse.leftDown = false;
  } else {
    if (!mouse.dragged && g.run.placing) g.actions.cancelPlacing();
    mouse.orbiting = false;
  }
});
canvas.addEventListener('pointerleave', () => {
  mouse.over = false;
  g.ui.setTooltip('');
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('wheel', (event) => {
  view.distance = clamp(view.distance * (event.deltaY > 0 ? 1.1 : 0.9), 12, 110);
  event.preventDefault();
}, { passive: false });

window.addEventListener('keydown', (event) => {
  g.audio.start();
  const key = event.key.toLowerCase();
  if (key === 'escape') {
    if (g.run.placing) g.actions.cancelPlacing();
    else g.ui.closePanel();
  } else if (key === 'b' && !g.run.dead && !g.run.sleeping) g.actions.beginPlacing();
  else if (key === 'h') g.ui.panelOpen ? g.ui.closePanel() : g.ui.openPanel('intro');
  else if (key === 'm') g.ui.log(g.audio.toggleMute() ? 'Sound off.' : 'Sound on.');
});

/** Things that follow the mouse every frame: hold-to-walk, the tooltip, the campfire outline. */
function updateMouse(dt) {
  if (mouse.leftDown) mouse.leftHeldFor += dt;
  const idle = !g.run.dead && !g.run.sleeping;
  if (g.run.placing) {
    const hit = groundUnder(mouse.x, mouse.y);
    if (hit) g.structures.showGhost(hit.x, hit.z, !g.structures.canPlace(hit.x, hit.z, state.pos));
    g.ui.setTooltip('');
    return;
  }
  if (mouse.leftDown && mouse.leftHeldFor >= 0.3 && idle && !g.player.job) {
    const hit = groundUnder(mouse.x, mouse.y);
    if (hit) g.player.walkTo(hit.x, hit.z);
    g.ui.setTooltip('');
    return;
  }
  if (mouse.over && idle && !mouse.orbiting) {
    const picked = pick(mouse.x, mouse.y);
    g.ui.setTooltip(picked ? hintFor(picked) : '', mouse.x, mouse.y);
  } else g.ui.setTooltip('');
}

// --- Light and fog follow the time of day and how deep in the wild you are ---

const daySky = new THREE.Color('#b8d4e0');
const nightSky = new THREE.Color('#131a30');
const gloom = new THREE.Color('#5a6b62');
const sky = new THREE.Color();
function updateLight() {
  const night = nightOf(state.time);
  const danger = dangerAt(state.pos.x, state.pos.z);
  sky.copy(daySky).lerp(gloom, danger * 0.6).lerp(nightSky, night);
  scene.fog.color.copy(sky);
  renderer.setClearColor(sky);
  // How far you can see around yourself. Measured from the player, not the camera, so zooming out does not fog the view.
  const sight = lerp(280, 120, danger) * lerp(1, 0.55, night);
  scene.fog.near = view.distance + sight * 0.3;
  scene.fog.far = view.distance + sight;
  hemisphere.intensity = lerp(1.1, 0.95, night);
  hemisphere.color.set('#ffffff').lerp(new THREE.Color('#8fa6ee'), night);
  sun.intensity = lerp(1.6, 0.35, night);
}

// --- The frame loop ---

/** One step of the simulated world. Runs many times a frame while asleep, so nights pass quickly. */
function simulate(dt) {
  state.time += dt;
  g.player.update(dt, g.actions.onReach);
  g.actions.update(dt);
  g.mobs.update(dt, state.pos, g.actions.zone, g.actions.wolfBite);
  g.structures.update(dt, state.time);
  g.flora.update(state.time);
}

let last = performance.now();
let sinceSave = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (g.run.dead) {
    g.run.dead.timer -= dt;
    if (g.run.dead.timer <= 0) g.actions.revive();
  } else if (g.run.sleeping) {
    const steps = 10;
    for (let i = 0; i < steps && g.run.sleeping && !g.run.dead; i++) simulate((dt * CONFIG.needs.sleepSpeed) / steps);
  } else simulate(dt);

  for (let i = effects.length - 1; i >= 0; i--) {
    const effect = effects[i];
    effect.life -= dt;
    effect.object.material.opacity = Math.max(0, effect.life / effect.total);
    if (effect.life <= 0) {
      scene.remove(effect.object);
      effects.splice(i, 1);
    }
  }

  const zone = g.actions.zone;
  const threat = g.threatAt(state.pos.x, state.pos.z);
  updateMouse(dt);
  updateCamera(dt);
  updateLight();
  g.audio.setMood(!!zone, threat);
  g.audio.update();
  g.ui.update({ zone, danger: dangerAt(state.pos.x, state.pos.z), threat, job: g.player.job, sleeping: g.run.sleeping, placing: g.run.placing });

  sinceSave += dt;
  if (sinceSave > 15 && !g.run.dead) {
    sinceSave = 0;
    saveState(state);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener('beforeunload', () => {
  if (!g.run.noSave && !g.run.dead) saveState(state);
});

window.farstead = g; // handy in the browser console for poking at the game
g.ui.openPanel('intro');
requestAnimationFrame(frame);
