// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'sunny-acres.best';

/** Top HUD bar height; the garden sits below it, the shop bar above the bottom edge. */
export const HUD = { height: 64 };
export const GARDEN = { x0: 160, y0: 128, cols: 6, rows: 3, plotW: 150, plotH: 104, gapX: 12, gapY: 12 };
export const SHOP = { y: 552, pouchW: 220, pouchH: 118, gap: 20, x0: 160 };
export const BASKET = { x: 900, y: 552, w: 220, h: 118 };

/** The gardener walks this band; plots sit inside it. */
export const WALK = { x0: 56, x1: 1224, y0: 100, y1: 524 };

export const CROPS = {
  carrot: { name: 'Carrot', cost: 8, value: 18, grow: 14, produce: '#e8722a', leaf: '#4da34d', seed: '#f2c94c' },
  tomato: { name: 'Tomato', cost: 20, value: 45, grow: 24, produce: '#d9382b', leaf: '#3f8f3a', seed: '#e5534b' },
  pumpkin: { name: 'Pumpkin', cost: 45, value: 110, grow: 38, produce: '#e8862e', leaf: '#2f7d32', seed: '#f2994a' },
};
export const CROP_ORDER = ['carrot', 'tomato', 'pumpkin'];

/** Seconds in one day; four days make a season. */
export const DAY_LENGTH = 45;
export const DAYS_PER_SEASON = 4;
export const SEASONS = [
  { name: 'Spring', sky: ['#a5d8f5', '#dff1fc'], grass: '#79bd58', growth: 1.0 },
  { name: 'Summer', sky: ['#7cc0ee', '#d2efff'], grass: '#5fb24a', growth: 1.3 },
  { name: 'Autumn', sky: ['#eec27a', '#f7e3b0'], grass: '#a8a04c', growth: 0.85 },
  { name: 'Winter', sky: ['#b9cbd8', '#e8eff3'], grass: '#8fae7d', growth: 0.55 },
];

export const HEARTS = 3;
export const WATER_DRAIN = 0.09;
export const START_COINS = 30;
export const START_SEEDS = { carrot: 3, tomato: 2, pumpkin: 1 };
export const quotaFor = (day) => 40 + (day - 1) * 25;

export const GARDENER = { speed: 340, radius: 26 };

export const PALETTE = {
  backdrop: '#22301f',
  panel: 'rgba(24, 32, 22, 0.92)',
  panelEdge: '#4a6b3f',
  text: '#f4f1e4',
  muted: '#c9c4a8',
  gold: '#f2c94c',
  soil: '#6b4a2f',
  soilDark: '#54371f',
  soilLight: '#8a6238',
  grassLine: 'rgba(0, 0, 0, 0.08)',
  fence: '#8a6a44',
  heart: '#e5534b',
  heartEmpty: '#5a4632',
  water: '#4fc3f7',
  rain: 'rgba(120, 180, 230, 0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
