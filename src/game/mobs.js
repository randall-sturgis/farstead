import { CONFIG } from '../config.js';
import { clamp } from '../core/math.js';
import { dangerAt, heightAt, isWater } from '../world/terrain.js';
import { wolfModel, deerModel, carcassModel } from '../world/models.js';

// Wolves (the danger) and deer (the reward). Both only exist near the player:
// they appear out of sight and are forgotten when far away.
// How many wolves there are, and how bold and strong, follows the threat level where they stand.

const WV = CONFIG.wolves;
const DR = CONFIG.deer;

export function createMobs(scene, { structures, threatAt }) {
  const mobs = [];
  const carcasses = [];
  let spawnTimer = 0;

  const spawn = (type, x, z) => {
    const danger = dangerAt(x, z);
    const mob = { type, x, z, heading: Math.random() * 6.28, state: 'wander', wanderTimer: 0, goal: null, biteTimer: 0, angry: false, scared: 0, orbit: Math.random() * 6.28, stride: Math.random() * 6 };
    if (type === 'wolf') {
      mob.name = danger > 0.65 ? 'Dire wolf' : 'Wolf';
      mob.maxHealth = WV.baseHealth + WV.healthPerDanger * danger;
      mob.damage = WV.baseDamage + WV.damagePerDanger * danger;
      mob.speed = WV.baseSpeed + WV.speedPerDanger * danger;
      mob.mesh = wolfModel(danger > 0.65);
      mob.mesh.scale.setScalar(1 + danger * 0.5);
      mob.pickHeight = 0.8;
    } else {
      mob.name = 'Deer';
      mob.maxHealth = DR.health;
      mob.speed = DR.speed;
      mob.mesh = deerModel();
      mob.pickHeight = 1.2;
    }
    mob.health = mob.maxHealth;
    scene.add(mob.mesh);
    mobs.push(mob);
  };

  const remove = (mob) => {
    scene.remove(mob.mesh);
    mobs.splice(mobs.indexOf(mob), 1);
    mob.dead = true;
  };

  const step = (mob, toX, toZ, speed, dt) => {
    const dx = toX - mob.x;
    const dz = toZ - mob.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.05) return;
    const move = Math.min(distance, speed * dt * (isWater(mob.x, mob.z) ? 0.6 : 1));
    mob.x += (dx / distance) * move;
    mob.z += (dz / distance) * move;
    mob.heading = Math.atan2(dx, dz);
    mob.stride += move * 2.2;
  };

  /** Amble about. `toward` (optional) is a point the animal tends to drift to: wolves use it to stalk. */
  const wander = (mob, dt, speed, toward, pull = 0) => {
    mob.wanderTimer -= dt;
    if (mob.wanderTimer <= 0 || !mob.goal) {
      let a = Math.random() * 6.28;
      if (toward && Math.random() < pull) a = Math.atan2(toward.z - mob.z, toward.x - mob.x) + (Math.random() - 0.5);
      const r = 6 + Math.random() * 14;
      mob.goal = { x: mob.x + Math.cos(a) * r, z: mob.z + Math.sin(a) * r };
      mob.wanderTimer = 3 + Math.random() * 6;
    }
    if (Math.hypot(mob.goal.x - mob.x, mob.goal.z - mob.z) > 0.5) step(mob, mob.goal.x, mob.goal.z, speed, dt);
  };

  /** Wolves will not cross into firelight or the town. */
  const keepOut = (mob, zones) => {
    for (const zone of zones) {
      const dx = mob.x - zone.x;
      const dz = mob.z - zone.z;
      const distance = Math.hypot(dx, dz) || 0.01;
      const edge = zone.radius + 0.8;
      if (distance < edge) {
        mob.x = zone.x + (dx / distance) * edge;
        mob.z = zone.z + (dz / distance) * edge;
      }
    }
  };

  const updateWolf = (mob, dt, player, playerZone, zones, onBite) => {
    const dx = player.x - mob.x;
    const dz = player.z - mob.z;
    const distance = Math.hypot(dx, dz);
    const notice = WV.baseNotice + WV.noticePerThreat * threatAt(mob.x, mob.z);
    mob.biteTimer -= dt;
    if (distance > 60) mob.angry = false;
    const hunting = mob.angry || distance < notice;

    if (mob.scared > 0) {
      mob.scared -= dt;
      mob.state = 'flee';
      step(mob, mob.x - dx, mob.z - dz, mob.speed * 1.1, dt);
    } else if (hunting && playerZone) {
      // The player is somewhere it cannot follow: pace the edge of the light and wait.
      mob.state = 'prowl';
      mob.orbit += dt * 0.22;
      const r = playerZone.radius + 3;
      step(mob, playerZone.x + Math.cos(mob.orbit) * r, playerZone.z + Math.sin(mob.orbit) * r, mob.speed * 0.6, dt);
    } else if (hunting) {
      mob.state = 'chase';
      if (distance > WV.biteRange * 0.8) step(mob, player.x, player.z, mob.speed, dt);
      if (distance < WV.biteRange && mob.biteTimer <= 0) {
        mob.biteTimer = WV.biteCooldown;
        onBite(mob);
      }
    } else {
      // Not hunting yet, but wolves drift toward you; the wilder the place, the more surely they find you.
      mob.state = 'wander';
      wander(mob, dt, 2.6, player, WV.stalkBase + WV.stalkPerThreat * threatAt(mob.x, mob.z));
    }
    keepOut(mob, zones);
  };

  const updateDeer = (mob, dt, player) => {
    const dx = player.x - mob.x;
    const dz = player.z - mob.z;
    if (Math.hypot(dx, dz) < DR.startle) mob.scared = Math.max(mob.scared, 5);
    if (mob.scared > 0) {
      mob.scared -= dt;
      mob.state = 'flee';
      step(mob, mob.x - dx, mob.z - dz, mob.speed, dt);
    } else {
      mob.state = 'wander';
      wander(mob, dt, 1.4);
    }
  };

  /** Try to add one animal out of sight of the player. */
  const trySpawn = (type, player) => {
    const a = Math.random() * 6.28;
    const r = WV.spawnNear + Math.random() * (WV.spawnFar - WV.spawnNear);
    const x = player.x + Math.cos(a) * r;
    const z = player.z + Math.sin(a) * r;
    if (Math.hypot(x, z) > CONFIG.world.radius || isWater(x, z) || structures.safeZoneAt(x, z)) return;
    if (type === 'wolf' && threatAt(x, z) < WV.minThreat) return;
    if (type === 'deer' && (dangerAt(x, z) > DR.maxDanger || Math.hypot(x, z) < CONFIG.world.townRadius + 15)) return;
    spawn(type, x, z);
  };

  return {
    mobs,
    carcasses,

    /** Hurt an animal. Returns true if that killed it. */
    hurt(mob, amount) {
      mob.health -= amount;
      mob.angry = true;
      if (mob.type === 'deer') mob.scared = 8;
      else if (mob.health < mob.maxHealth * 0.25) mob.scared = 6;
      if (mob.health > 0) return false;
      const carcass = {
        type: 'carcass', name: `${mob.name} carcass`, x: mob.x, z: mob.z, pickHeight: 0.3, age: 0,
        loot: mob.type === 'deer' ? { rawMeat: 2, hide: 1 } : { hide: 1 },
        mesh: carcassModel(mob.type === 'deer' ? '#8c5f33' : '#55565a'),
      };
      carcass.mesh.position.set(mob.x, heightAt(mob.x, mob.z), mob.z);
      carcass.mesh.rotation.y = mob.heading;
      scene.add(carcass.mesh);
      carcasses.push(carcass);
      remove(mob);
      return true;
    },

    removeCarcass(carcass) {
      scene.remove(carcass.mesh);
      carcasses.splice(carcasses.indexOf(carcass), 1);
      carcass.gone = true;
    },

    /** Is the deer unaware of the player (for the hunter's first-shot bonus)? */
    unaware: (mob) => mob.type === 'deer' && mob.scared <= 0,

    update(dt, player, playerZone, onBite) {
      const zones = structures.zones();
      for (const mob of [...mobs]) {
        if (Math.hypot(mob.x - player.x, mob.z - player.z) > WV.despawn) {
          remove(mob);
          continue;
        }
        if (mob.type === 'wolf') updateWolf(mob, dt, player, playerZone, zones, onBite);
        else updateDeer(mob, dt, player);
        const bounce = mob.state === 'wander' ? 0.04 : 0.12;
        mob.mesh.position.set(mob.x, Math.max(heightAt(mob.x, mob.z), -1) + Math.abs(Math.sin(mob.stride)) * bounce, mob.z);
        mob.mesh.rotation.y = mob.heading;
      }
      for (const carcass of [...carcasses]) {
        carcass.age += dt;
        if (carcass.age > 240) this.removeCarcass(carcass);
      }

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = 0.6;
        const threat = threatAt(player.x, player.z);
        const wolvesWanted = threat < WV.minThreat ? 0 : Math.ceil(clamp(threat) * WV.maxAround);
        if (mobs.filter((m) => m.type === 'wolf').length < wolvesWanted) trySpawn('wolf', player);
        if (mobs.filter((m) => m.type === 'deer').length < DR.around) trySpawn('deer', player);
      }
    },

    clear() {
      for (const mob of [...mobs]) remove(mob);
    },
  };
}
