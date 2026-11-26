import { CONFIG } from '../config.js';
import { ITEMS, TOOLS, TOWN_PRICES, RECIPES, WATERSKIN_DRINKS } from '../game/items.js';
import { countOf, canAfford, costText } from '../game/state.js';
import { isLit } from '../game/structures.js';

// What each panel says and offers. Each function returns a plain description:
//   { title, text, sections: [{ heading, rows: [{ label, note, buttons: [{ label, enabled, run }] }] }] }
// hud.js turns that into buttons on screen. `g` is the shared game object, `a` its actions.

const B = CONFIG.build;

const recipeRows = (g, a) =>
  RECIPES.filter((recipe) => !(recipe.givesTool && g.state.tools[recipe.givesTool])).map((recipe) => ({
    label: recipe.label,
    note: `Uses ${costText(recipe.needs)}`,
    buttons: [{ label: 'Make', enabled: canAfford(g.state.inv, recipe.needs), run: () => a.craft(recipe) }],
  }));

const stashSections = (g, a, key, name) => {
  const stash = g.state.stashes[key];
  const rowsFor = (bag, verb, move) =>
    Object.keys(bag).map((id) => ({
      label: `${ITEMS[id].name} ×${bag[id]}`,
      buttons: [
        { label: `${verb} 1`, enabled: true, run: () => move(key, id, 1) },
        { label: `${verb} all`, enabled: true, run: () => move(key, id, bag[id]) },
      ],
    }));
  const inPack = rowsFor(g.state.inv, 'Store', a.store);
  const inStash = rowsFor(stash, 'Take', a.withdraw);
  return [
    { heading: `Your pack → ${name}`, rows: inPack.length ? inPack : [{ label: 'Nothing in your pack.' }] },
    { heading: `In the ${name}`, rows: inStash.length ? inStash : [{ label: 'Empty.' }] },
  ];
};

export const PANELS = {
  intro: (g) => ({
    title: 'Farstead',
    text:
      'You stand at the edge of a small town, looking out at the wild. Inside the fence nothing can hurt you, ' +
      'but food, water and a bed all cost coin. Out there everything is free, and the further you go the richer ' +
      'and the more dangerous it gets. Gather what you can, buy tools, and when you are ready, light a fire ' +
      'out in the wild and make a safe place of your own.',
    sections: [
      {
        heading: 'How to play',
        rows: [
          { label: 'Left-click', note: 'Walk there, or walk up to a thing and use it. Hold to keep walking.' },
          { label: 'Right-drag / wheel', note: 'Turn and zoom the view.' },
          { label: 'Click your pack', note: 'Eat food or drink from the waterskin.' },
          { label: 'B', note: 'Place a campfire (3 wood). Wolves will not cross into its light.' },
          { label: 'Esc / H / M', note: 'Close a panel / this help / sound on and off.' },
        ],
      },
      {
        heading: '',
        rows: [{ label: '', buttons: [{ label: g.state.time > 5 ? 'Carry on' : 'Begin', enabled: true, run: () => g.ui.closePanel() }] }],
      },
      {
        heading: 'Start over',
        rows: [{ label: 'Erase this save and begin again', buttons: [{ label: 'New game', enabled: true, run: () => g.restart() }] }],
      },
    ],
  }),

  trader: (g, a) => ({
    title: 'Trader',
    text: 'Buys anything from the wild. Sells what you need to get it.',
    sections: [
      {
        heading: 'Buy',
        rows: Object.entries(TOOLS).map(([id, tool]) => ({
          label: `${tool.name} · ${tool.price} coin`,
          note: tool.note,
          buttons: [g.state.tools[id] ? { label: 'Owned', enabled: false } : { label: 'Buy', enabled: g.state.coin >= tool.price, run: () => a.buyTool(id) }],
        })),
      },
      {
        heading: 'Sell',
        rows: Object.keys(g.state.inv).length
          ? Object.entries(g.state.inv).map(([id, count]) => ({
              label: `${ITEMS[id].name} ×${count} · ${ITEMS[id].sell} coin each`,
              buttons: [
                { label: 'Sell 1', enabled: true, run: () => a.sell(id, 1) },
                { label: 'Sell all', enabled: true, run: () => a.sell(id, count) },
              ],
            }))
          : [{ label: 'You have nothing to sell.' }],
      },
    ],
  }),

  inn: (g, a) => ({
    title: 'Inn',
    text: 'A hot meal, a safe bed, and a lockbox for your things.',
    sections: [
      {
        heading: 'Hospitality',
        rows: [
          { label: `Meal · ${TOWN_PRICES.meal} coin`, note: 'Stew and bread.', buttons: [{ label: 'Eat', enabled: g.state.coin >= TOWN_PRICES.meal, run: a.meal }] },
          { label: `Bed · ${TOWN_PRICES.bed} coin`, note: 'Sleep until rested.', buttons: [{ label: 'Sleep', enabled: g.state.coin >= TOWN_PRICES.bed, run: a.bed }] },
        ],
      },
      ...stashSections(g, a, 'town', 'lockbox'),
    ],
  }),

  well: (g, a) => ({
    title: 'Town well',
    text: 'Clean water, for a coin. The river east of town is free, if you care to walk.',
    sections: [
      {
        heading: '',
        rows: [
          { label: `Drink · ${TOWN_PRICES.wellDrink} coin`, buttons: [{ label: 'Drink', enabled: g.state.coin >= TOWN_PRICES.wellDrink, run: a.wellDrink }] },
          {
            label: `Fill waterskin · ${TOWN_PRICES.wellFill} coin`,
            note: g.state.tools.waterskin ? `${g.state.water}/${WATERSKIN_DRINKS} drinks in the skin` : 'You have no waterskin.',
            buttons: [{ label: 'Fill', enabled: !!g.state.tools.waterskin && g.state.water < WATERSKIN_DRINKS && g.state.coin >= TOWN_PRICES.wellFill, run: a.wellFill }],
          },
        ],
      },
    ],
  }),

  fire: (g, a, fire) => {
    const logs = Math.ceil(fire.fuel / B.secondsPerWood);
    return {
      title: 'Campfire',
      text: isLit(fire)
        ? `Burning, with about ${logs} wood left on it. While it burns, wolves keep out of its light. If it dies while you sleep, they will not.`
        : 'Cold ashes. Add wood to light it again.',
      sections: [
        {
          heading: 'Fire',
          rows: [
            { label: 'Add wood', note: `You carry ${countOf(g.state.inv, 'wood')}. It holds ${B.fireMaxWood} at most.`, buttons: [{ label: 'Add 1', enabled: countOf(g.state.inv, 'wood') > 0 && logs < B.fireMaxWood, run: () => a.addWood(fire) }] },
            { label: 'Sleep by the fire', note: 'Free, but only as safe as the fire lasts.', buttons: [{ label: 'Sleep', enabled: isLit(fire), run: a.sleep }] },
          ],
        },
        { heading: 'Make', rows: recipeRows(g, a) },
        {
          heading: 'Make it permanent',
          rows: [
            {
              label: 'Raise a palisade',
              note: `Needs ${costText(B.campCost)}. A camp is always safe, needs no fuel, and has a chest.`,
              buttons: [{ label: 'Build', enabled: canAfford(g.state.inv, B.campCost), run: () => a.raiseCamp(fire) }],
            },
          ],
        },
      ],
    };
  },

  camp: (g, a, camp) => ({
    title: 'Your camp',
    text: 'Stakes, a fire that is always tended, a bed and a chest. Nothing gets in here.',
    sections: [
      { heading: 'Rest', rows: [{ label: 'Sleep', note: 'Safe and free.', buttons: [{ label: 'Sleep', enabled: true, run: a.sleep }] }] },
      { heading: 'Make', rows: recipeRows(g, a) },
      ...stashSections(g, a, camp.id, 'chest'),
    ],
  }),
};
