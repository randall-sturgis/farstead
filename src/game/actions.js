import { CONFIG } from '../config.js';
import { clamp } from '../core/math.js';
import { ITEMS, TOOLS, TOWN_PRICES, WATERSKIN_DRINKS, WATERSKIN_THIRST } from './items.js';
import { give, take, countOf, roomLeft, canAfford, pay, nightOf, saveState } from './state.js';
import { isLit } from './structures.js';

// The rules of the game: what clicking on each kind of thing does, how the body's needs run down,
// fighting, sleeping, dying, and everything the town and camp panels can do.
// `g` is the shared game object built in main.js.

const P = CONFIG.player;
const N = CONFIG.needs;
const G = CONFIG.gather;

export function createActions(g) {
  const { state, player, flora, mobs, structures } = g;
  const log = (text, tone) => g.ui.log(text, tone);
  let attackTimer = 0;
  let wasZone = structures.safeZoneAt(state.pos.x, state.pos.z);
  let trip = null; // { seconds, far, fromX, fromZ } while outside any safe place
  const warned = {};

  const collect = (id, count) => {
    const got = give(state, id, count);
    if (got < count) log('Your pack is full.', 'warn');
    return got;
  };

  // --- Arriving at the thing you clicked ---

  const gather = (node) => {
    player.target = null;
    if (node.gone) return;
    if (roomLeft(state) <= 0) return log('Your pack is full.', 'warn');
    const finish = (id, count, text) => () => {
      if (node.gone) return;
      flora.harvest(node, state.time);
      const got = collect(id, count);
      if (got) log(`${text} (+${got} ${ITEMS[id].name.toLowerCase()})`);
      g.audio.blip(520);
    };
    if (node.kind === 'tree') {
      if (!state.tools.hatchet) return log('You need a hatchet to fell a tree. Fallen branches can be gathered by hand.', 'warn');
      player.startJob('Chopping', G.treeSeconds, finish('wood', G.treeWood, 'The tree comes down.'));
    } else if (node.kind === 'branch') player.startJob('Gathering', 0.6, finish('wood', 1, 'You pick up a branch.'));
    else if (node.kind === 'bush') player.startJob('Picking', 1, finish('berries', 2, 'You pick the bush clean.'));
    else player.startJob('Picking', 1, finish('moonwort', 1, 'You gather the moonwort.'));
  };

  const drinkAtRiver = () => {
    player.target = null;
    player.startJob('Drinking', 1.5, () => {
      state.thirst = 100;
      if (state.tools.waterskin) {
        state.water = WATERSKIN_DRINKS;
        log('You drink your fill and top up the waterskin.');
      } else log('You drink your fill.');
      g.audio.blip(660);
    });
  };

  const butcher = (carcass) => {
    player.target = null;
    if (carcass.gone) return;
    player.startJob('Butchering', 1.5, () => {
      if (carcass.gone) return;
      for (const [id, count] of Object.entries(carcass.loot)) collect(id, count);
      log(`You take what the ${carcass.name.toLowerCase()} has to give.`);
      mobs.removeCarcass(carcass);
    });
  };

  const attack = (mob) => {
    if (mob.dead) return (player.target = null);
    if (attackTimer > 0) return;
    const distance = Math.hypot(mob.x - state.pos.x, mob.z - state.pos.z);
    const close = distance <= P.meleeRange + 0.4;
    let damage = P.fistDamage;
    attackTimer = P.meleeCooldown;
    if (state.tools.bow && !(close && state.tools.hatchet)) {
      damage = P.bowDamage;
      attackTimer = P.bowCooldown;
      g.fx.arrow(state.pos, mob);
    } else if (state.tools.hatchet) damage = P.hatchetDamage;
    if (mobs.unaware(mob)) damage *= P.unawareBonus;
    g.audio.blip(180, 0.08);
    if (mobs.hurt(mob, damage)) {
      log(`The ${mob.name.toLowerCase()} is dead.`);
      player.target = null;
    }
  };

  /** Called by the player each frame they stand within reach of their target. */
  const onReach = (target) => {
    if (target.type === 'mob') return attack(target.ref);
    if (target.type === 'node') return gather(target.ref);
    if (target.type === 'water') return drinkAtRiver();
    if (target.type === 'carcass') return butcher(target.ref);
    player.target = null;
    if (target.type === 'structure') g.ui.openPanel(target.ref.type, target.ref);
    else if (target.type === 'spot') g.ui.openPanel(target.ref.kind, target.ref);
  };

  /** Turn something the mouse picked into a thing to walk up to. */
  const targetFor = (picked) => {
    if (picked.type === 'mob') {
      const mob = picked.ref;
      return {
        type: 'mob', ref: mob,
        get x() { return mob.x; },
        get z() { return mob.z; },
        get reach() { return state.tools.bow ? P.bowRange : P.meleeRange; },
      };
    }
    const reach = { node: 1.8, carcass: 1.8, structure: 2.6, spot: 3.6, water: 0.5 }[picked.type];
    return { type: picked.type, ref: picked.ref, x: picked.x, z: picked.z, reach };
  };

  // --- Sleeping, dying ---

  const sleep = () => {
    g.ui.closePanel();
    player.stop();
    player.lieDown(true);
    g.run.sleeping = true;
    log('You lie down to sleep. Click to wake.');
  };

  const wake = (text) => {
    if (!g.run.sleeping) return;
    g.run.sleeping = false;
    player.lieDown(false);
    log(text || 'You wake.');
    saveState(state);
  };

  const die = (cause) => {
    if (g.run.dead) return;
    g.run.sleeping = false;
    player.lieDown(false);
    player.stop();
    g.ui.closePanel();
    g.run.dead = { timer: 4, cause };
    g.ui.showDeath(cause);
  };

  /** After the death screen: back in town, lighter of pack and purse. */
  const revive = () => {
    g.run.dead = null;
    state.inv = {};
    state.coin = Math.floor(state.coin * CONFIG.death.coinKeptFraction);
    state.health = 70;
    state.hunger = state.thirst = state.rest = 70;
    state.water = 0;
    state.pos.x = 0;
    state.pos.z = 8;
    state.deaths += 1;
    // Skip ahead to the next morning.
    const day = CONFIG.day.lengthSeconds;
    state.time = Math.ceil((state.time + 1) / day) * day;
    mobs.clear();
    trip = null;
    wasZone = structures.safeZoneAt(0, 8);
    g.ui.hideDeath();
    log('The townsfolk found you and carried you home. What you carried is lost, and half your coin went to the healer.', 'warn');
    saveState(state);
  };

  const hurtPlayer = (amount, cause) => {
    if (g.run.dead) return;
    state.health -= amount;
    g.ui.flashHurt();
    g.audio.blip(90, 0.2);
    if (g.run.sleeping) wake('You wake to teeth!');
    if (state.health <= 0) die(cause);
  };

  // --- The body ---

  const warnLow = (need, value, lowText, emptyText) => {
    const level = value <= 0 ? 2 : value < N.lowThreshold ? 1 : 0;
    if (level > (warned[need] || 0)) log(level === 2 ? emptyText : lowText, 'warn');
    warned[need] = level;
  };

  const updateNeeds = (dt) => {
    const asleep = g.run.sleeping;
    const drain = asleep ? N.asleepDrainFactor : 1;
    state.hunger = clamp(state.hunger - (100 / N.hungerSeconds) * dt * drain, 0, 100);
    state.thirst = clamp(state.thirst - (100 / N.thirstSeconds) * dt * drain, 0, 100);
    state.rest = clamp(state.rest + (asleep ? N.sleepRestPerSecond : -100 / N.restSeconds) * dt, 0, 100);
    warnLow('hunger', state.hunger, 'You are getting hungry.', 'You are starving.');
    warnLow('thirst', state.thirst, 'You are getting thirsty.', 'You are parched.');
    warnLow('rest', state.rest, 'You are getting tired.', 'You are dead on your feet.');

    const empty = [state.hunger, state.thirst, state.rest].filter((v) => v <= 0).length;
    if (empty > 0) {
      state.health -= empty * N.starveDamagePerSecond * dt;
      if (state.health <= 0) die(state.thirst <= 0 ? 'You died of thirst.' : state.hunger <= 0 ? 'You starved.' : 'You collapsed from exhaustion.');
    } else if (Math.min(state.hunger, state.thirst, state.rest) > N.lowThreshold) {
      state.health = Math.min(100, state.health + N.healPerSecond * dt * (wasZone ? N.safeHealFactor : 1));
    }

    if (asleep) {
      if (state.rest >= 100 && nightOf(state.time) < 0.3) wake('You wake rested.');
      else if (state.hunger < 8 || state.thirst < 8) wake(state.thirst < 8 ? 'Thirst wakes you.' : 'Hunger wakes you.');
    }
  };

  /** Notice crossing in and out of safe places: this is the beat the whole game is built around. */
  const updateSafety = (dt) => {
    const zone = structures.safeZoneAt(state.pos.x, state.pos.z);
    state.farthest = Math.max(state.farthest, Math.hypot(state.pos.x, state.pos.z));
    if (trip) {
      trip.seconds += dt;
      trip.far = Math.max(trip.far, Math.hypot(state.pos.x - trip.fromX, state.pos.z - trip.fromZ));
    }
    if (zone && !wasZone) {
      const where = zone.kind === 'town' ? 'the town' : zone.kind === 'camp' ? 'your camp' : 'the firelight';
      if (trip && trip.seconds > 20) {
        const minutes = Math.max(1, Math.round(trip.seconds / 60));
        log(`Safe in ${where}. You were out ${minutes} min and ranged ${Math.round(trip.far)} paces.`, 'safe');
      } else log(`Safe in ${where}.`, 'safe');
      g.audio.chime();
      trip = null;
      saveState(state);
    } else if (!zone && wasZone) {
      trip = { seconds: 0, far: 0, fromX: state.pos.x, fromZ: state.pos.z };
      if (wasZone.kind === 'fire' && !isLit(wasZone.structure)) {
        log('The fire has gone out.', 'warn');
        if (g.run.sleeping) wake('You wake in the cold. The fire is out.');
      }
    }
    wasZone = zone;
  };

  const spend = (coin) => {
    if (state.coin < coin) return false;
    state.coin -= coin;
    g.audio.blip(880, 0.05);
    return true;
  };

  return {
    onReach,
    targetFor,
    sleep,
    wake,
    revive,
    get zone() { return wasZone; },

    update(dt) {
      attackTimer -= dt;
      updateSafety(dt);
      updateNeeds(dt);
    },

    wolfBite: (mob) => hurtPlayer(mob.damage, `A ${mob.name.toLowerCase()} brought you down.`),

    // --- Things in your pack ---

    eat(id) {
      const food = ITEMS[id].eat;
      if (!food || !take(state.inv, id, 1)) return;
      state.hunger = clamp(state.hunger + (food.hunger || 0), 0, 100);
      state.thirst = clamp(state.thirst + (food.thirst || 0), 0, 100);
      if (food.health) {
        state.health += food.health;
        log('Raw meat sits badly. Better cooked over a fire.', 'warn');
      }
      g.audio.blip(440);
    },

    drinkFromSkin() {
      if (state.water <= 0) return log('The waterskin is empty.', 'warn');
      state.water -= 1;
      state.thirst = clamp(state.thirst + WATERSKIN_THIRST, 0, 100);
      g.audio.blip(660);
    },

    // --- Town ---

    buyTool(id) {
      if (!state.tools[id] && spend(TOOLS[id].price)) {
        state.tools[id] = true;
        log(`You buy a ${TOOLS[id].name.toLowerCase()}.`);
      }
    },
    sell(id, count) {
      const sold = take(state.inv, id, count);
      state.coin += sold * ITEMS[id].sell;
      if (sold) g.audio.blip(880, 0.05);
    },
    wellDrink() {
      if (spend(TOWN_PRICES.wellDrink)) state.thirst = 100;
    },
    wellFill() {
      if (state.tools.waterskin && spend(TOWN_PRICES.wellFill)) state.water = WATERSKIN_DRINKS;
    },
    meal() {
      if (spend(TOWN_PRICES.meal)) {
        state.hunger = clamp(state.hunger + 70, 0, 100);
        log('A bowl of stew and bread.');
      }
    },
    bed() {
      if (spend(TOWN_PRICES.bed)) sleep();
    },

    // --- Fires and camps ---

    addWood(structure) {
      if (take(state.inv, 'wood', 1)) structures.addWood(structure);
    },
    craft(recipe) {
      if (!canAfford(state.inv, recipe.needs)) return;
      pay(state.inv, recipe.needs);
      if (recipe.givesTool) state.tools[recipe.givesTool] = true;
      else for (const [id, count] of Object.entries(recipe.gives)) collect(id, count);
      g.audio.blip(520);
    },
    raiseCamp(structure) {
      if (!canAfford(state.inv, CONFIG.build.campCost)) return;
      pay(state.inv, CONFIG.build.campCost);
      structures.raiseCamp(structure);
      log('The palisade is up. This ground is yours now: no fire to feed, a chest for your goods, and a safe bed.', 'safe');
      g.audio.chime();
      g.ui.openPanel('camp', structure);
      saveState(state);
    },

    // --- Storage ---

    store(key, id, count) {
      const stash = state.stashes[key];
      stash[id] = countOf(stash, id) + take(state.inv, id, count);
    },
    withdraw(key, id, count) {
      const stash = state.stashes[key];
      const got = give(state, id, Math.min(count, countOf(stash, id)));
      take(stash, id, got);
      if (got < count && countOf(stash, id) > 0) log('Your pack is full.', 'warn');
    },

    // --- Placing a campfire ---

    beginPlacing() {
      g.ui.closePanel();
      if (!canAfford(state.inv, CONFIG.build.fireCost)) return log('A campfire takes 3 wood.', 'warn');
      player.stop();
      g.run.placing = true;
      log('Choose a spot near you for the fire. Right-click or Esc to cancel.');
    },
    cancelPlacing() {
      g.run.placing = false;
      structures.hideGhost();
    },
    place(x, z) {
      const problem = structures.canPlace(x, z, state.pos);
      if (problem) return log(`${problem}.`, 'warn');
      pay(state.inv, CONFIG.build.fireCost);
      structures.placeFire(x, z);
      this.cancelPlacing();
      log('The fire catches. Wolves will not cross into its light, for as long as it burns.', 'safe');
      saveState(state);
    },
  };
}
