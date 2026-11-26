import { CONFIG } from '../config.js';
import { angleDelta } from '../core/math.js';
import { heightAt, isWater, WATER_LEVEL } from '../world/terrain.js';
import { personModel } from '../world/models.js';

// The player's body: walking to where you clicked, walking up to a thing you clicked,
// and standing still while doing a timed job (chopping, drinking...).
// What happens on arrival is decided in actions.js.

export function createPlayer(scene, state) {
  const mesh = personModel();
  scene.add(mesh);
  let heading = 0;
  let stride = 0;

  const player = {
    mesh,
    pos: state.pos, // { x, z }, saved with the game
    destination: null, // a point on the ground
    target: null, // { x, z, reach, ... } a thing to walk up to
    job: null, // { label, elapsed, duration, done }
    moving: false,

    walkTo(x, z) {
      this.target = null;
      this.job = null;
      this.destination = { x, z };
    },

    approach(target) {
      this.destination = null;
      this.job = null;
      this.target = target;
    },

    startJob(label, duration, done) {
      this.job = { label, elapsed: 0, duration, done };
    },

    stop() {
      this.destination = null;
      this.target = null;
      this.job = null;
    },

    /** `onReach(target)` is called each frame the player stands within reach of their target. */
    update(dt, onReach) {
      this.moving = false;
      if (this.job) {
        this.job.elapsed += dt;
        if (this.job.elapsed >= this.job.duration) {
          const { done } = this.job;
          this.job = null;
          done();
        }
      } else {
        const goal = this.target || this.destination;
        if (goal) {
          const dx = goal.x - this.pos.x;
          const dz = goal.z - this.pos.z;
          const distance = Math.hypot(dx, dz);
          const reach = this.target ? this.target.reach : 0.3;
          if (distance > 0.01) heading += angleDelta(heading, Math.atan2(dx, dz)) * Math.min(1, dt * 12);
          if (distance <= reach) {
            if (this.target) onReach(this.target);
            else this.destination = null;
          } else {
            const speed = CONFIG.player.speed * (isWater(this.pos.x, this.pos.z) ? CONFIG.player.wadeSpeedFactor : 1);
            const move = Math.min(distance - reach + 0.01, speed * dt);
            this.pos.x += (dx / distance) * move;
            this.pos.z += (dz / distance) * move;
            stride += move * 2.4;
            this.moving = true;
          }
        }
      }
      // Stay on the map.
      const fromTown = Math.hypot(this.pos.x, this.pos.z);
      if (fromTown > CONFIG.world.radius) {
        this.pos.x *= CONFIG.world.radius / fromTown;
        this.pos.z *= CONFIG.world.radius / fromTown;
      }
      const ground = Math.max(heightAt(this.pos.x, this.pos.z), WATER_LEVEL - 0.7);
      mesh.position.set(this.pos.x, ground + (this.moving ? Math.abs(Math.sin(stride)) * 0.12 : 0), this.pos.z);
      mesh.rotation.y = heading;
    },

    lieDown(lying) {
      mesh.rotation.x = lying ? -Math.PI / 2 : 0;
      if (lying) mesh.position.y += 0.3;
    },
  };
  return player;
}
