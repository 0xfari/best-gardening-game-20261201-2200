// The screenshot scenes behind ?shot=start|play|end|harvest. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (harvest what is ripe, water what is
// thirsty, plant what is empty, clear weeds and pests, buy seed when the pouch runs dry), so the
// frame is what a short game really looks like and the same seed always gives the same frame.
// The start scene is staged by hand instead: beds at every growth stage, a watering can in hand,
// the seed and harvest inventory and the season calendar all on screen at once.
import { CROPS, CROP_ORDER, DAY_LENGTH, STEP } from './config.js';
import { nearestPlot, plotCentre, pointInPlot, stageOf } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_DAY_TIME = 8;
const PLAY_SECONDS = 40;
const HARVEST_SECONDS = 55;
const END_PLAY_SECONDS = 40;
const END_LIMIT_SECONDS = 600;

/** The autopilot's next command: work the nearest job, and walk the gardener toward it. */
function autopilot(world) {
  const state = world.state;
  const g = state.gardener;
  let target = -1;
  let kind = 'idle';
  // Ripe crops first, then thirsty crops, then weeds, then pests, then empty beds.
  for (let i = 0; i < state.plots.length; i += 1) {
    const p = state.plots[i];
    if (p.crop && stageOf(p) === 3) {
      target = i;
      kind = 'harvest';
      break;
    }
  }
  if (target < 0) {
    for (let i = 0; i < state.plots.length; i += 1) {
      const p = state.plots[i];
      if (p.crop && stageOf(p) < 3 && p.water < 0.4) {
        target = i;
        kind = 'water';
        break;
      }
    }
  }
  if (target < 0) {
    for (let i = 0; i < state.plots.length; i += 1) {
      if (state.plots[i].weed) {
        target = i;
        kind = 'weed';
        break;
      }
    }
  }
  if (target < 0) {
    for (let i = 0; i < state.plots.length; i += 1) {
      if (state.plots[i].pest) {
        target = i;
        kind = 'pest';
        break;
      }
    }
  }
  if (target < 0) {
    // Pick a seed the pouch still holds, then plant the first empty bed — but only when a
    // packet exists. With no seed at all, fall through to buying instead of clicking an
    // empty bed forever (which only prints "No seeds" and never earns). Among the seeds on
    // hand, plant the crop with the fewest beds growing, so the garden stays mixed.
    let seed = null;
    let fewest = Infinity;
    for (const k of CROP_ORDER) {
      if (state.seeds[k] === 0) continue;
      let growing = 0;
      for (const p of state.plots) if (p.crop === k) growing += 1;
      if (growing < fewest) {
        fewest = growing;
        seed = k;
      }
    }
    if (seed !== null) {
      for (let i = 0; i < state.plots.length; i += 1) {
        const p = state.plots[i];
        if (!p.crop && !p.weed) {
          target = i;
          kind = 'plant';
          break;
        }
      }
      if (target >= 0) return { cmd: { mx: 0, my: 0, click: plotCentre(target), select: seed }, target, kind };
    }
    // Nothing to plant: buy the cheapest packet the coins allow, preferring the selected seed.
    const order = [state.selected, ...CROP_ORDER.filter((k) => k !== state.selected)];
    for (const k of order) {
      if (state.coins >= CROPS[k].cost && state.seeds[k] < 6) {
        return { cmd: { mx: 0, my: 0, buy: true, select: k }, target: -1, kind: 'buy' };
      }
    }
    return { cmd: { mx: 0, my: 0 }, target: -1, kind: 'idle' };
  }
  const c = plotCentre(target);
  const dx = c.x - g.x;
  const dy = c.y - g.y;
  const len = Math.hypot(dx, dy) || 1;
  // Click only once the gardener is close; walk there first so the can is visibly at work.
  const close = len < 170;
  return {
    cmd: {
      mx: dx / len,
      my: dy / len,
      click: close ? { x: c.x, y: c.y } : null,
    },
    target,
    kind,
  };
}

function playFor(world, seconds) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    const { cmd } = autopilot(world);
    world.step(STEP, cmd, false);
    if (world.state.over) break;
  }
}

function stageStart(world) {
  // Beds at every stage, two crops thirsty, one weed, one pest, the can mid-water.
  const layout = [
    ['carrot', 0.1, 0.9], ['carrot', 0.3, 0.9], ['carrot', 0.6, 0.2], ['carrot', 1.0, 0.8], ['carrot', 0.75, 0.9], ['carrot', 0.4, 0.9],
    ['tomato', 1.0, 0.8], ['tomato', 0.7, 0.9], ['tomato', 0.45, 0.15], ['tomato', 0.15, 0.9], ['tomato', 0.6, 0.9], ['tomato', 1.0, 0.8],
    ['pumpkin', 0.3, 0.9], ['pumpkin', 0.6, 0.9], ['pumpkin', 1.0, 0.8], ['pumpkin', 0.7, 0.9], ['pumpkin', 0.45, 0.9], [null, 0, 0],
  ];
  for (let i = 0; i < layout.length; i += 1) {
    const [crop, growth, water] = layout[i];
    world.setPlot(i, crop, growth, water, false, false);
  }
  world.setPlot(17, null, 0, 0, true, false);
  world.setPlot(9, 'tomato', 0.6, 0.9, false, true);
  world.setClock(1, START_DAY_TIME, 0);
  world.state.coins = 86;
  world.state.earnedTotal = 42;
  world.state.harvests = 3;
  world.state.selected = 'tomato';
  world.state.gardener.x = 640;
  world.state.gardener.y = 492;
  world.state.gardener.dir = -1;
  // Water one bed for real: the droplets and the tilted can are in the frame.
  world.actOnPlot(2);
  return { screen: SCREEN_TITLE, best: 0 };
}

function stagePlay(world) {
  playFor(world, PLAY_SECONDS);
  // Leave the gardener visibly watering a thirsty bed.
  for (let i = 0; i < world.state.plots.length; i += 1) {
    const p = world.state.plots[i];
    if (p.crop && stageOf(p) < 3 && p.water < 0.75) {
      world.actOnPlot(i);
      break;
    }
  }
  return { screen: SCREEN_PLAY, best: world.score() };
}

function stageHarvest(world) {
  // A lush late garden in Summer: pre-grow a full set of beds, then play on.
  const layout = [
    ['carrot', 0.8, 0.9], ['carrot', 0.9, 0.9], ['tomato', 0.7, 0.9], ['tomato', 0.85, 0.9], ['pumpkin', 0.6, 0.9], ['pumpkin', 0.75, 0.9],
    ['tomato', 1.0, 0.8], ['carrot', 1.0, 0.8], ['pumpkin', 0.9, 0.9], ['tomato', 0.7, 0.9], ['carrot', 0.65, 0.9], ['pumpkin', 1.0, 0.8],
    ['pumpkin', 0.8, 0.9], ['tomato', 0.9, 0.9], ['carrot', 1.0, 0.8], ['carrot', 0.75, 0.9], ['tomato', 1.0, 0.8], ['pumpkin', 0.7, 0.9],
  ];
  for (let i = 0; i < layout.length; i += 1) {
    const [crop, growth, water] = layout[i];
    world.setPlot(i, crop, growth, water, false, false);
  }
  world.setClock(3, 20, 1);
  world.state.coins = 240;
  world.state.earnedTotal = 210;
  world.state.harvests = 11;
  playFor(world, HARVEST_SECONDS);
  // Top the garden up so the frame shows a full late garden, not the replant gap: every empty
  // bed gets a crop at a late stage, the way a good player's garden looks mid-harvest.
  const stages = [1.0, 0.85, 0.7, 0.6, 1.0, 0.75];
  for (let i = 0; i < world.state.plots.length; i += 1) {
    const p = world.state.plots[i];
    if (!p.crop && !p.weed) {
      world.setPlot(i, CROP_ORDER[i % 3], stages[i % stages.length], 0.9, false, false);
    }
  }
  for (let i = 0; i < world.state.plots.length; i += 1) {
    const p = world.state.plots[i];
    if (p.crop && stageOf(p) === 3) {
      world.actOnPlot(i);
      break;
    }
  }
  return { screen: SCREEN_PLAY, best: world.score() };
}

function stageEnd(world) {
  playFor(world, END_PLAY_SECONDS);
  // Then stop working: missed quotas take the hearts, one day at a time.
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    world.step(STEP, { mx: 0, my: 0 }, false);
    if (world.state.over) break;
  }
  if (!world.state.over) {
    // A very lucky run met its quotas anyway: force the last day to end short.
    world.state.hearts = 1;
    world.state.earnedToday = 0;
    world.state.dayTime = DAY_LENGTH - 1;
    for (let index = 0; index < 120 / STEP; index += 1) {
      world.step(STEP, { mx: 0, my: 0 }, false);
      if (world.state.over) break;
    }
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.score() };
}

/**
 * Set `world` to the named scene (start, play, end or harvest; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') return stagePlay(world);
  if (name === 'end') return stageEnd(world);
  if (name === 'harvest') return stageHarvest(world);
  return stageStart(world);
}
