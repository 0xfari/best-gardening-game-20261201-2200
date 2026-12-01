// The game's rules and state, with no drawing and no browser in it: the gardener, the grid of
// soil plots, crops with growth stages and water, weeds, pests, rain, the day/season clock, the
// daily quota and hearts, the seed shop and the score. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns, except the small particle/float lists
// the game keeps for its feedback effects.

import {
  CROPS, CROP_ORDER, DAY_LENGTH, DAYS_PER_SEASON, GARDEN, GARDENER, HEARTS,
  SEASONS, SHOP, BASKET, START_COINS, START_SEEDS, WATER_DRAIN, WALK, quotaFor,
} from './config.js';

export const EVENT_PLANT = 1;
export const EVENT_WATER = 2;
export const EVENT_HARVEST = 4;
export const EVENT_WEED = 8;
export const EVENT_PEST = 16;
export const EVENT_DAY = 32;
export const EVENT_SEASON = 64;
export const EVENT_HEART = 128;
export const EVENT_OVER = 256;
export const EVENT_RAIN = 512;
export const EVENT_BUY = 1024;

export const PLOT_COUNT = GARDEN.cols * GARDEN.rows;

/** Growth 0..1 maps to stages 0 seed, 1 sprout, 2 growing, 3 mature. */
export function stageOf(plot) {
  if (!plot.crop) return -1;
  if (plot.growth >= 1) return 3;
  if (plot.growth >= 0.55) return 2;
  if (plot.growth >= 0.25) return 1;
  return 0;
}

export function plotRect(index) {
  const col = index % GARDEN.cols;
  const row = Math.floor(index / GARDEN.cols);
  return {
    x: GARDEN.x0 + col * (GARDEN.plotW + GARDEN.gapX),
    y: GARDEN.y0 + row * (GARDEN.plotH + GARDEN.gapY),
    w: GARDEN.plotW,
    h: GARDEN.plotH,
  };
}

export function plotCentre(index) {
  const r = plotRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function pointInPlot(x, y) {
  for (let index = 0; index < PLOT_COUNT; index += 1) {
    const r = plotRect(index);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return index;
  }
  return -1;
}

export function nearestPlot(x, y, maxDist) {
  let best = -1;
  let bestD = maxDist * maxDist;
  for (let index = 0; index < PLOT_COUNT; index += 1) {
    const c = plotCentre(index);
    const d = (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y);
    if (d < bestD) {
      bestD = d;
      best = index;
    }
  }
  return best;
}

/** The seed pouch rectangles of the shop bar, in field coordinates. */
export function pouchRect(orderIndex) {
  return {
    x: SHOP.x0 + orderIndex * (SHOP.pouchW + SHOP.gap),
    y: SHOP.y,
    w: SHOP.pouchW,
    h: SHOP.pouchH,
  };
}

export function buyButtonRect(orderIndex) {
  const p = pouchRect(orderIndex);
  return { x: p.x + p.w - 46, y: p.y + 10, w: 36, h: 36 };
}

export function createWorld(random) {
  const state = {
    gardener: { x: 640, y: 492, dir: 1, moving: false, watering: 0, targetPlot: -1 },
    plots: [],
    coins: START_COINS,
    earnedTotal: 0,
    earnedToday: 0,
    harvests: 0,
    seeds: { ...START_SEEDS },
    selected: 'carrot',
    day: 1,
    dayTime: 0,
    season: 0,
    quota: quotaFor(1),
    hearts: HEARTS,
    rain: { active: false, t: 0, nextIn: 26 + random() * 20 },
    weedTimer: 11 + random() * 6,
    pestTimer: 16 + random() * 8,
    particles: [],
    floats: [],
    elapsed: 0,
    over: false,
    hoverPlot: -1,
  };
  for (let index = 0; index < PLOT_COUNT; index += 1) {
    state.plots.push({ crop: null, growth: 0, water: 0, weed: false, pest: false });
  }

  function reset() {
    state.gardener.x = 640;
    state.gardener.y = 492;
    state.gardener.dir = 1;
    state.gardener.moving = false;
    state.gardener.watering = 0;
    state.gardener.targetPlot = -1;
    for (const plot of state.plots) {
      plot.crop = null;
      plot.growth = 0;
      plot.water = 0;
      plot.weed = false;
      plot.pest = false;
    }
    state.coins = START_COINS;
    state.earnedTotal = 0;
    state.earnedToday = 0;
    state.harvests = 0;
    state.seeds = { ...START_SEEDS };
    state.selected = 'carrot';
    state.day = 1;
    state.dayTime = 0;
    state.season = 0;
    state.quota = quotaFor(1);
    state.hearts = HEARTS;
    state.rain.active = false;
    state.rain.t = 0;
    state.rain.nextIn = 26 + random() * 20;
    state.weedTimer = 11 + random() * 6;
    state.pestTimer = 16 + random() * 8;
    state.particles.length = 0;
    state.floats.length = 0;
    state.elapsed = 0;
    state.over = false;
    state.hoverPlot = -1;
  }

  function addFloat(x, y, text, color) {
    state.floats.push({ x, y, text, color, life: 1.4 });
    if (state.floats.length > 24) state.floats.shift();
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.6 + random() * 0.4, max: 1, color, size: 2 + random() * 3 });
    }
    if (state.particles.length > 160) state.particles.splice(0, state.particles.length - 160);
  }

  function droplets(fromX, fromY, toX, toY) {
    for (let i = 0; i < 7; i += 1) {
      const t = random();
      state.particles.push({
        x: fromX + (toX - fromX) * t + (random() - 0.5) * 26,
        y: fromY + (toY - fromY) * t - Math.sin(t * Math.PI) * 34,
        vx: (random() - 0.5) * 30,
        vy: 60 + random() * 60,
        life: 0.35 + random() * 0.25,
        max: 0.6,
        color: '#4fc3f7',
        size: 2.5 + random() * 2,
      });
    }
  }

  /** The one context action for a plot: weed, pest, harvest, water or plant, in that order. */
  function actOnPlot(index) {
    const plot = state.plots[index];
    const c = plotCentre(index);
    if (plot.weed) {
      plot.weed = false;
      burst(c.x, c.y, '#7a9a5a', 8, 90);
      addFloat(c.x, c.y - 18, 'Weed cleared', '#cfe8b0');
      return EVENT_WEED;
    }
    if (plot.pest) {
      plot.pest = false;
      burst(c.x, c.y, '#8a7a5a', 8, 110);
      addFloat(c.x, c.y - 18, 'Pest shooed!', '#ffe9a8');
      return EVENT_PEST;
    }
    if (plot.crop) {
      if (stageOf(plot) === 3) {
        const crop = CROPS[plot.crop];
        state.coins += crop.value;
        state.earnedTotal += crop.value;
        state.earnedToday += crop.value;
        state.harvests += 1;
        burst(c.x, c.y - 10, crop.produce, 12, 130);
        burst(c.x, c.y - 10, crop.leaf, 8, 100);
        addFloat(c.x, c.y - 24, `+${crop.value}`, '#f2c94c');
        plot.crop = null;
        plot.growth = 0;
        plot.water = 0;
        return EVENT_HARVEST;
      }
      if (plot.water < 0.75) {
        plot.water = 1;
        state.gardener.watering = 0.45;
        state.gardener.targetPlot = index;
        droplets(state.gardener.x + state.gardener.dir * 18, state.gardener.y - 6, c.x, c.y);
        return EVENT_WATER;
      }
      return 0;
    }
    if (state.seeds[state.selected] > 0) {
      state.seeds[state.selected] -= 1;
      plot.crop = state.selected;
      plot.growth = 0;
      plot.water = 0.6;
      burst(c.x, c.y, '#8a6238', 7, 70);
      addFloat(c.x, c.y - 18, CROPS[state.selected].name, '#e8e0c8');
      return EVENT_PLANT;
    }
    addFloat(c.x, c.y - 18, 'No seeds — buy more', '#ff9a8a');
    return 0;
  }

  function buyPacket(kind) {
    const crop = CROPS[kind];
    if (state.coins < crop.cost) return 0;
    state.coins -= crop.cost;
    state.seeds[kind] += 1;
    const p = pouchRect(CROP_ORDER.indexOf(kind));
    addFloat(p.x + p.w / 2, p.y - 8, `-${crop.cost}`, '#f2c94c');
    return EVENT_BUY;
  }

  function handleClick(x, y) {
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      const b = buyButtonRect(i);
      if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return buyPacket(CROP_ORDER[i]);
      const p = pouchRect(i);
      if (x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) {
        state.selected = CROP_ORDER[i];
        return 0;
      }
    }
    const plot = pointInPlot(x, y);
    if (plot >= 0) return actOnPlot(plot);
    return 0;
  }

  function endDay() {
    let events = EVENT_DAY;
    state.dayTime = 0;
    state.day += 1;
    if (state.earnedToday >= state.quota) {
      const bonus = 10 + state.day * 2;
      state.coins += bonus;
      state.earnedTotal += bonus;
      addFloat(640, 200, `Day done! Bonus +${bonus}`, '#f2c94c');
    } else {
      state.hearts -= 1;
      events |= EVENT_HEART;
      addFloat(640, 200, 'Quota missed — heart lost', '#ff9a8a');
      if (state.hearts <= 0) {
        state.over = true;
        events |= EVENT_OVER;
      }
    }
    state.earnedToday = 0;
    state.quota = quotaFor(state.day);
    if ((state.day - 1) % DAYS_PER_SEASON === 0) {
      state.season = (state.season + 1) % SEASONS.length;
      events |= EVENT_SEASON;
    }
    return events;
  }

  /**
   * One fixed step. `cmd` carries the gardener's move ({mx, my}), one-shot flags (act, buy),
   * a click {x, y} and a seed selection. With `harmless` set (the title screen's backdrop) the
   * garden stays alive and pretty but no quota, heart or game-over ever happens.
   */
  function step(dt, cmd, harmless) {
    let events = 0;
    state.elapsed += dt;
    const g = state.gardener;

    if (cmd) {
      if (cmd.select) state.selected = cmd.select;
      if (cmd.buy) events |= buyPacket(state.selected);
      const mx = cmd.mx || 0;
      const my = cmd.my || 0;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my) || 1;
        g.x = Math.min(WALK.x1, Math.max(WALK.x0, g.x + (mx / len) * GARDENER.speed * dt));
        g.y = Math.min(WALK.y1, Math.max(WALK.y0, g.y + (my / len) * GARDENER.speed * dt));
        if (mx !== 0) g.dir = mx > 0 ? 1 : -1;
        g.moving = true;
      } else {
        g.moving = false;
      }
      if (cmd.click) events |= handleClick(cmd.click.x, cmd.click.y);
      else if (cmd.act) {
        const near = nearestPlot(g.x, g.y, 150);
        if (near >= 0) events |= actOnPlot(near);
      }
    }
    if (g.watering > 0) g.watering = Math.max(0, g.watering - dt);

    // Rain waters everything while it lasts.
    if (!harmless) {
      if (state.rain.active) {
        state.rain.t -= dt;
        for (const plot of state.plots) if (plot.crop) plot.water = 1;
        if (state.rain.t <= 0) state.rain.active = false;
      } else {
        state.rain.nextIn -= dt;
        if (state.rain.nextIn <= 0) {
          state.rain.active = true;
          state.rain.t = 4;
          state.rain.nextIn = 30 + random() * 25;
          events |= EVENT_RAIN;
        }
      }
    }

    // Growth: only while watered; pests eat progress instead.
    const growthMul = SEASONS[state.season].growth;
    for (const plot of state.plots) {
      if (!plot.crop) continue;
      if (harmless) {
        plot.water = 1;
        plot.growth = Math.min(1, plot.growth + (dt * growthMul) / CROPS[plot.crop].grow);
        continue;
      }
      if (plot.pest) {
        plot.growth = Math.max(0.05, plot.growth - dt * 0.015);
        continue;
      }
      if (plot.water > 0) {
        plot.growth = Math.min(1, plot.growth + (dt * growthMul) / CROPS[plot.crop].grow);
        plot.water = Math.max(0, plot.water - dt * WATER_DRAIN);
      }
    }

    // Weeds take empty plots; pests move onto growing crops.
    if (!harmless) {
      state.weedTimer -= dt;
      if (state.weedTimer <= 0) {
        const empty = [];
        for (let i = 0; i < PLOT_COUNT; i += 1) if (!state.plots[i].crop && !state.plots[i].weed) empty.push(i);
        if (empty.length > 0) state.plots[empty[Math.floor(random() * empty.length)]].weed = true;
        state.weedTimer = 9 + random() * 7;
      }
      state.pestTimer -= dt;
      if (state.pestTimer <= 0) {
        const growing = [];
        for (let i = 0; i < PLOT_COUNT; i += 1) {
          const p = state.plots[i];
          if (p.crop && stageOf(p) >= 1 && stageOf(p) < 3 && !p.pest) growing.push(i);
        }
        if (growing.length > 0) state.plots[growing[Math.floor(random() * growing.length)]].pest = true;
        state.pestTimer = 14 + random() * 10;
      }
    }

    // Feedback effects age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      const f = state.floats[i];
      f.y -= 26 * dt;
      f.life -= dt;
      if (f.life <= 0) state.floats.splice(i, 1);
    }

    // The day turns over; the title backdrop just lets the sun travel.
    if (harmless) {
      state.dayTime += dt;
      if (state.dayTime >= DAY_LENGTH) state.dayTime = 0;
    } else if (!state.over) {
      state.dayTime += dt;
      if (state.dayTime >= DAY_LENGTH) events |= endDay();
    }
    return events;
  }

  /** Staging helpers for the screenshot scenes (used by shots.js only). */
  function setPlot(index, crop, growth, water, weed, pest) {
    const p = state.plots[index];
    p.crop = crop;
    p.growth = growth;
    p.water = water;
    p.weed = !!weed;
    p.pest = !!pest;
  }
  function setClock(day, dayTime, season) {
    state.day = day;
    state.dayTime = dayTime;
    state.season = season;
    state.quota = quotaFor(day);
  }

  reset();
  return { state, reset, step, setPlot, setClock, buyPacket, actOnPlot, score: () => state.earnedTotal + state.harvests * 5 };
}
