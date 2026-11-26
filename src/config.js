// Every tunable number in the spike lives here, so the feel can be adjusted without hunting through code.
// Distances are in "paces" (world units), times in real seconds unless noted.

export const CONFIG = {
  seed: 20261114,

  world: {
    radius: 420, // the map is a disc this many paces across from the town at the centre
    townRadius: 30, // inside this ring you are always safe
    dangerStart: 50, // danger begins to rise this far from town...
    dangerFull: 360, // ...and tops out here
    riverDangerBump: 0.12, // the far bank of the river is this much wilder
  },

  day: {
    lengthSeconds: 480, // one full day and night
    startHour: 8,
    nightThreat: 0.35, // how much the dark adds to danger everywhere outside a safe place
  },

  player: {
    speed: 5.6,
    wadeSpeedFactor: 0.5,
    carryLimit: 40,
    startCoin: 4,
    fistDamage: 3,
    hatchetDamage: 11,
    bowDamage: 14,
    meleeRange: 2.4,
    bowRange: 24,
    meleeCooldown: 0.9,
    bowCooldown: 1.4,
    unawareBonus: 2, // damage multiplier for shooting an animal that has not noticed you
  },

  needs: {
    hungerSeconds: 480, // full → empty while awake
    thirstSeconds: 300,
    restSeconds: 720,
    asleepDrainFactor: 0.3, // hunger and thirst drain this much slower while asleep
    starveDamagePerSecond: 1.2, // per need sitting at zero
    healPerSecond: 0.5, // when no need is low
    safeHealFactor: 3, // healing is this much faster in a safe place
    lowThreshold: 30,
    sleepRestPerSecond: 0.6, // in simulated seconds
    sleepSpeed: 25, // how much faster the world runs while you sleep
  },

  wolves: {
    minThreat: 0.18, // below this, no wolves at all
    maxAround: 7, // pack size around you at full threat
    spawnNear: 45,
    spawnFar: 70,
    despawn: 115,
    baseHealth: 20,
    healthPerDanger: 30,
    baseDamage: 6,
    damagePerDanger: 10,
    baseSpeed: 5.2,
    speedPerDanger: 1.8,
    baseNotice: 10,
    noticePerThreat: 16,
    stalkBase: 0.2, // chance a wandering wolf's next amble heads your way...
    stalkPerThreat: 0.6, // ...plus this much at full threat
    biteRange: 1.9,
    biteCooldown: 1.2,
  },

  deer: {
    around: 4,
    maxDanger: 0.75,
    health: 20,
    speed: 7.6,
    startle: 14,
  },

  build: {
    reach: 12, // how far from yourself you can place something
    fireCost: { wood: 3 },
    fireRadius: 9,
    secondsPerWood: 45,
    fireMaxWood: 8,
    campCost: { wood: 20, hide: 2 },
    campRadius: 11,
  },

  gather: {
    treeSeconds: 2.5,
    treeWood: 3,
    treeRegrow: 240,
    branchRegrow: 150,
    bushRegrow: 200,
    herbRegrow: 400,
  },

  death: {
    coinKeptFraction: 0.5,
  },
};
