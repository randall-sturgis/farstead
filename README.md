# Farstead (spike)

A rough playable sketch of one idea: a **danger gradient** around a safe town, and the tools to push out
into it and make a safe place of your own. It exists to find out whether stepping back into safety feels
like relief, before any real content is designed.

Low-poly 3D in the browser. Every model and sound is generated in code; there are no asset files.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5174. Sound starts on your first click (M mutes).

## Play

| Input | Does |
| --- | --- |
| Left-click | walk there, or walk up to a thing and use it (hold to keep walking) |
| Right-drag, wheel | turn and zoom the view |
| Click an item in your pack | eat it, or drink from the waterskin |
| B | place a campfire (3 wood) |
| H / Esc / M | help and new game / close / sound |

What is in the spike:

- **The gradient.** Danger rises with distance from town, jumps on the far bank of the river, and rises
  everywhere at night. Wolves get more numerous, tougher, faster and bolder with it. The banner at the top
  always says where you stand: *Safe*, *quiet*, *wolves about*, *dangerous*, *deadly*.
- **Needs.** Food, water and rest run down. In town all three cost coin (inn, well). Outside they are free:
  berries, deer, the river, and sleeping by a fire.
- **Work.** Fallen branches and berries can be gathered bare-handed and sold. The trader sells a waterskin,
  a hatchet (fell trees) and a bow (hunt deer, shoot wolves). Moonwort, the most valuable thing, only grows
  deep in.
- **Making safety.** A campfire is a small circle wolves will not enter, for as long as you feed it. Sleep
  by it and it burns down while you sleep. Raise a palisade around it (20 wood, 2 hide) and it becomes a
  permanent camp with a bed and a chest.
- **Dying.** You wake in town the next morning without what you were carrying and with half your coin.
  Tools, camps and anything in a chest or the inn's lockbox are kept.

The game saves itself in the browser as you play.

## How the code is laid out

```
src/
  config.js          every tunable number: distances, drain rates, wolf strength, costs
  main.js            builds everything; frame loop, camera, mouse picking, light and fog
  audio.js           generated music (safe tune, wandering notes, danger drone) and blips
  core/              math helpers and noise
  world/
    terrain.js       height, the river, and dangerAt(x, z): the gradient itself
    flora.js         trees, branches, berry bushes, moonwort; what grows where follows danger
    models.js        low-poly models built from boxes and cones
    shapes.js        helpers for building those models
  game/
    items.js         items, tools, town prices, recipes: the economy in one place
    state.js         the saved game, inventory helpers, the clock
    actions.js       the rules: gathering, fighting, needs, sleep, death, town and camp actions
    structures.js    campfires and camps, and "is this spot safe?"
    mobs.js          wolves and deer
    player.js        walking and timed jobs
  ui/
    hud.js           banner, bars, pack, log, panel drawing
    panels.js        what each panel (trader, inn, well, fire, camp) says and offers
    style.css
```

## Not in the spike

Skills, most crafting, cold and heat, more than one predator, a map, placeable things beyond the fire and
palisade, collision with trees and walls, and the late game.
