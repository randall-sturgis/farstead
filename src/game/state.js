import { CONFIG } from '../config.js';
import { ITEMS } from './items.js';

// The whole saved game in one plain object, plus small helpers for the inventory and the clock.

const SAVE_KEY = 'farstead-save-v1';

export function newState() {
  return {
    time: 0, // game seconds since the first morning
    pos: { x: 0, z: 8 },
    health: 100,
    hunger: 80,
    thirst: 80,
    rest: 85,
    coin: CONFIG.player.startCoin,
    inv: {}, // item id → count
    tools: {}, // tool id → true
    water: 0, // drinks left in the waterskin
    stashes: { town: {} }, // one per safe storage place, keyed by 'town' or a camp's id
    structures: [], // { id, type: 'fire' | 'camp', x, z, fuel }
    nextId: 1,
    deaths: 0,
    farthest: 0,
  };
}

export function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved && saved.pos) return { ...newState(), ...saved };
  } catch {
    // A broken save just means a fresh start.
  }
  return null;
}

export function saveState(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Saving is best-effort (private windows can refuse it).
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nothing to clear.
  }
}

// --- Inventory ---

export const countOf = (bag, id) => bag[id] || 0;
export const carried = (state) => Object.values(state.inv).reduce((sum, n) => sum + n, 0);
export const roomLeft = (state) => CONFIG.player.carryLimit - carried(state);

/** Add up to `count` of an item; returns how many actually fit. */
export function give(state, id, count = 1) {
  const fits = Math.min(count, roomLeft(state));
  if (fits > 0) state.inv[id] = countOf(state.inv, id) + fits;
  return fits;
}

export function take(bag, id, count = 1) {
  const had = countOf(bag, id);
  const taken = Math.min(had, count);
  if (had - taken <= 0) delete bag[id];
  else bag[id] = had - taken;
  return taken;
}

export const canAfford = (bag, cost) => Object.entries(cost).every(([id, n]) => countOf(bag, id) >= n);
export const pay = (bag, cost) => Object.entries(cost).forEach(([id, n]) => take(bag, id, n));
export const costText = (cost) =>
  Object.entries(cost).map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}`).join(', ');

// --- Clock ---

const D = CONFIG.day;
export const hourOf = (time) => (D.startHour + (time / D.lengthSeconds) * 24) % 24;
export const dayOf = (time) => Math.floor((D.startHour + (time / D.lengthSeconds) * 24) / 24) + 1;

/** 0 in full daylight, 1 in the dead of night, with dusk and dawn in between. */
export function nightOf(time) {
  const hour = hourOf(time);
  if (hour >= 21 || hour < 5) return 1;
  if (hour >= 19) return (hour - 19) / 2;
  if (hour < 7) return 1 - (hour - 5) / 2;
  return 0;
}

export function clockText(time) {
  const hour = hourOf(time);
  const h = Math.floor(hour);
  const m = Math.floor((hour - h) * 6) * 10;
  return `Day ${dayOf(time)}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
