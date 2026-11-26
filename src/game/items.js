// Everything the player can carry, buy, or make. The best place to start changing the economy.

export const ITEMS = {
  wood: { name: 'Wood', sell: 1 },
  berries: { name: 'Berries', sell: 1, eat: { hunger: 8, thirst: 2 } },
  rawMeat: { name: 'Raw meat', sell: 2, eat: { hunger: 15, health: -6 } },
  cookedMeat: { name: 'Cooked meat', sell: 3, eat: { hunger: 40 } },
  hide: { name: 'Hide', sell: 5 },
  moonwort: { name: 'Moonwort', sell: 10 },
};

// Tools are owned, not counted, and are never lost.
export const TOOLS = {
  waterskin: { name: 'Waterskin', price: 6, note: 'Carry three drinks. Fill it at the river or the well.' },
  hatchet: { name: 'Hatchet', price: 12, note: 'Fell trees for wood. A fair weapon up close.' },
  bow: { name: 'Bow', price: 25, note: 'Hunt deer, and hit wolves before they reach you.' },
};

export const WATERSKIN_DRINKS = 3;
export const WATERSKIN_THIRST = 50;

// What the town charges for looking after you.
export const TOWN_PRICES = {
  wellDrink: 1,
  wellFill: 1,
  meal: 3,
  bed: 5,
};

// Things made at a fire or camp. `needs` is what is used up; `tool` is what it makes if not an item.
export const RECIPES = [
  { id: 'cook', label: 'Cook meat', needs: { rawMeat: 1 }, gives: { cookedMeat: 1 } },
  { id: 'skin', label: 'Stitch a waterskin', needs: { hide: 2 }, givesTool: 'waterskin' },
];
