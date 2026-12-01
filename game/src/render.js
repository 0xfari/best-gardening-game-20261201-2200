// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Everything
// is canvas-drawn (no image assets, no network): sky, sun and clouds, the fence and the grass,
// soil beds with crops at four growth stages, weeds, pests, the gardener with a watering can,
// rain and water particles, the HUD with the season calendar and quota, and the seed shop.

import { BASKET, CROPS, CROP_ORDER, DAY_LENGTH, FIELD, FONT, HEARTS, HUD, PALETTE, SEASONS, SHOP } from './config.js';
import { plotCentre, plotRect, pouchRect, buyButtonRect, stageOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 134, line: 34, bottom: 70 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function hash(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const coinsLabel = cachedLabel('');
  const dayLabel = cachedLabel('Day ');
  const quotaLabel = cachedLabel('Quota ');
  const harvestLabel = cachedLabel('');
  const earnedLabel = cachedLabel('Earned ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const daysLabel = cachedLabel('Days survived ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function ellipse(x, y, rx, ry, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function leaf(x, y, len, angle, color) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(0, -len / 2, len * 0.28, len / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawSky(state) {
    const season = SEASONS[state.season];
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, season.sky[0]);
    grad.addColorStop(1, season.sky[1]);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Sun travels across the sky through the day.
    const t = state.dayTime / DAY_LENGTH;
    const sunX = 90 + t * 1100;
    const sunY = 150 - Math.sin(t * Math.PI) * 82;
    circle(sunX, sunY, 46, 'rgba(255, 217, 77, 0.25)');
    circle(sunX, sunY, 32, '#ffd94d');
    context.strokeStyle = '#ffd94d';
    context.lineWidth = 3;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + state.elapsed * 0.05;
      context.beginPath();
      context.moveTo(sunX + Math.cos(a) * 40, sunY + Math.sin(a) * 40);
      context.lineTo(sunX + Math.cos(a) * 52, sunY + Math.sin(a) * 52);
      context.stroke();
    }

    // Clouds drift with the clock.
    context.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let i = 0; i < 3; i += 1) {
      const cx = ((state.elapsed * (10 + i * 4) + i * 430) % 1500) - 110;
      const cy = 34 + i * 30;
      circle(cx, cy, 22, 'rgba(255, 255, 255, 0.9)');
      circle(cx + 22, cy + 4, 18, 'rgba(255, 255, 255, 0.9)');
      circle(cx + 44, cy, 20, 'rgba(255, 255, 255, 0.9)');
      circle(cx - 22, cy + 5, 15, 'rgba(255, 255, 255, 0.9)');
    }

    // Seasonal drift: petals, butterflies, falling leaves or snow.
    const e = state.elapsed;
    if (state.season === 0) {
      for (let i = 0; i < 12; i += 1) {
        const x = (hash(i) * 1280 + e * 16) % 1280;
        const y = 70 + ((hash(i + 40) * 300 + e * 26) % 320);
        circle(x + Math.sin(e + i) * 8, y, 3, 'rgba(244, 160, 190, 0.85)');
      }
    } else if (state.season === 1) {
      for (let i = 0; i < 2; i += 1) {
        const bx = 300 + i * 420 + Math.sin(e * 0.7 + i * 2) * 120;
        const by = 170 + i * 30 + Math.cos(e * 0.9 + i) * 36;
        const flap = Math.sin(e * 10 + i) * 0.6;
        context.fillStyle = i === 0 ? '#f2a541' : '#c98bf2';
        context.save();
        context.translate(bx, by);
        context.rotate(flap * 0.3);
        context.beginPath();
        context.ellipse(-6, 0, 7, 4 + flap * 3, -0.5, 0, Math.PI * 2);
        context.ellipse(6, 0, 7, 4 + flap * 3, 0.5, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    } else if (state.season === 2) {
      for (let i = 0; i < 14; i += 1) {
        const x = (hash(i + 9) * 1280 + e * 24) % 1280;
        const y = 70 + ((hash(i + 60) * 380 + e * 52) % 400);
        context.save();
        context.translate(x, y);
        context.rotate(e * 0.8 + i);
        context.fillStyle = i % 2 === 0 ? '#d98a3d' : '#b8642e';
        context.fillRect(-4, -2, 8, 4);
        context.restore();
      }
    } else {
      for (let i = 0; i < 22; i += 1) {
        const x = (hash(i + 3) * 1280 + e * 12) % 1280;
        const y = 60 + ((hash(i + 77) * 420 + e * 34) % 440);
        circle(x + Math.sin(e * 1.5 + i) * 10, y, 2.5, 'rgba(255, 255, 255, 0.9)');
      }
    }
  }

  function drawGarden(state) {
    const season = SEASONS[state.season];
    // Grass with mow stripes.
    context.fillStyle = season.grass;
    context.fillRect(0, 96, FIELD.width, FIELD.height - 96);
    context.fillStyle = PALETTE.grassLine;
    for (let i = 0; i < 8; i += 1) {
      if (i % 2 === 0) context.fillRect(i * 160, 96, 160, FIELD.height - 96);
    }
    // Distant hills.
    context.fillStyle = 'rgba(90, 140, 70, 0.55)';
    context.beginPath();
    context.ellipse(240, 118, 320, 42, 0, Math.PI, 0);
    context.fill();
    context.beginPath();
    context.ellipse(1040, 118, 360, 48, 0, Math.PI, 0);
    context.fill();
    // Fence.
    context.fillStyle = PALETTE.fence;
    context.fillRect(0, 96, FIELD.width, 6);
    context.fillRect(0, 116, FIELD.width, 6);
    for (let x = 30; x < FIELD.width; x += 110) context.fillRect(x, 88, 10, 42);

    // Soil plots.
    for (let index = 0; index < state.plots.length; index += 1) {
      const r = plotRect(index);
      const plot = state.plots[index];
      context.fillStyle = PALETTE.soilDark;
      context.fillRect(r.x - 3, r.y + 28, r.w + 6, r.h - 22);
      context.fillStyle = PALETTE.soil;
      context.fillRect(r.x, r.y + 30, r.w, r.h - 26);
      context.strokeStyle = PALETTE.soilLight;
      context.lineWidth = 2;
      for (let f = 1; f <= 3; f += 1) {
        const fy = r.y + 30 + (f * (r.h - 26)) / 4;
        context.beginPath();
        context.moveTo(r.x + 8, fy);
        context.lineTo(r.x + r.w - 8, fy);
        context.stroke();
      }
      drawPlotPlants(plot, r, state);
    }
  }

  function drawPlotPlants(plot, r, state) {
    const cx = r.x + r.w / 2;
    const baseY = r.y + r.h - 14;
    if (plot.weed) {
      context.strokeStyle = '#7a9a5a';
      context.lineWidth = 3;
      for (let i = -2; i <= 2; i += 1) {
        context.beginPath();
        context.moveTo(cx + i * 8, baseY);
        context.lineTo(cx + i * 14, baseY - 26 - Math.abs(i) * -4);
        context.stroke();
      }
      return;
    }
    if (!plot.crop) return;
    const crop = CROPS[plot.crop];
    const stage = stageOf(plot);
    const thirsty = plot.water < 0.25 && stage < 3;
    const droop = thirsty ? 0.7 : 0;
    const spots = [-46, 0, 46];
    for (const dx of spots) {
      const px = cx + dx;
      if (plot.crop === 'carrot') {
        if (stage === 0) {
          leaf(px, baseY, 10, -0.2 + droop, crop.leaf);
          leaf(px, baseY, 10, 0.2 - droop, crop.leaf);
        } else if (stage === 1) {
          leaf(px, baseY, 18, -0.5 + droop, crop.leaf);
          leaf(px, baseY, 20, 0, crop.leaf);
          leaf(px, baseY, 18, 0.5 - droop, crop.leaf);
        } else {
          leaf(px, baseY, 26, -0.7 + droop, crop.leaf);
          leaf(px, baseY, 30, -0.2 + droop, crop.leaf);
          leaf(px, baseY, 30, 0.3 - droop, crop.leaf);
          leaf(px, baseY, 26, 0.8 - droop, crop.leaf);
          if (stage === 3) {
            context.fillStyle = crop.produce;
            context.beginPath();
            context.moveTo(px - 7, baseY - 2);
            context.lineTo(px + 7, baseY - 2);
            context.lineTo(px, baseY + 12);
            context.closePath();
            context.fill();
          }
        }
      } else if (plot.crop === 'tomato') {
        context.strokeStyle = crop.leaf;
        context.lineWidth = 4;
        const h = stage === 1 ? 16 : stage === 2 ? 26 : 34;
        context.beginPath();
        context.moveTo(px, baseY);
        context.quadraticCurveTo(px - 6, baseY - h / 2, px + 2, baseY - h);
        context.stroke();
        leaf(px - 4, baseY - h * 0.5, 12, -0.9, crop.leaf);
        leaf(px + 6, baseY - h * 0.7, 12, 0.9, crop.leaf);
        if (stage >= 2) {
          const fruit = stage === 3 ? crop.produce : '#7a9a4a';
          circle(px - 8, baseY - h * 0.55, stage === 3 ? 7 : 5, fruit);
          circle(px + 9, baseY - h * 0.8, stage === 3 ? 6 : 4, fruit);
          if (stage === 3) circle(px + 1, baseY - h * 0.4, 6, fruit);
        }
      } else {
        // Pumpkin: broad leaves and a round fruit.
        leaf(px - 12, baseY - 4, 20, -1.1, crop.leaf);
        leaf(px + 12, baseY - 4, 20, 1.1, crop.leaf);
        if (stage >= 1) leaf(px, baseY - 8, 22, 0, crop.leaf);
        if (stage === 2) circle(px + 10, baseY - 6, 9, '#7a9a4a');
        if (stage === 3) {
          context.fillStyle = crop.produce;
          context.beginPath();
          context.ellipse(px + 8, baseY - 8, 20, 15, 0, 0, Math.PI * 2);
          context.fill();
          context.strokeStyle = '#b85c14';
          context.lineWidth = 2;
          context.beginPath();
          context.moveTo(px + 8, baseY - 22);
          context.lineTo(px + 8, baseY + 6);
          context.stroke();
        }
      }
    }
    if (plot.pest) {
      for (let i = 0; i < 3; i += 1) {
        const px = cx + Math.sin(state.elapsed * 2 + i * 2.1) * 34;
        const py = baseY - 18 - (i % 2) * 12;
        circle(px, py, 4, '#3a2f28');
        circle(px - 5, py - 2, 2, '#3a2f28');
        circle(px + 5, py - 2, 2, '#3a2f28');
      }
    }
    if (thirsty) {
      // A droplet with a slash: this crop is thirsty.
      const dx = r.x + r.w - 16;
      const dy = r.y + 12;
      context.fillStyle = '#4fc3f7';
      context.beginPath();
      context.moveTo(dx, dy - 8);
      context.quadraticCurveTo(dx + 7, dy + 2, dx, dy + 7);
      context.quadraticCurveTo(dx - 7, dy + 2, dx, dy - 8);
      context.fill();
      context.strokeStyle = '#ff6b5e';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(dx - 9, dy - 9);
      context.lineTo(dx + 9, dy + 9);
      context.stroke();
    }
    if (stage === 3) {
      // Ready to harvest: a soft pulsing glow and a sparkle.
      const pulse = 0.25 + 0.15 * Math.sin(state.elapsed * 4 + r.x);
      context.strokeStyle = `rgba(242, 201, 76, ${pulse + 0.25})`;
      context.lineWidth = 3;
      context.strokeRect(r.x + 2, r.y + 28, r.w - 4, r.h - 30);
      const sx = cx + 34;
      const sy = r.y + 42 + Math.sin(state.elapsed * 3) * 3;
      context.fillStyle = '#fff3b0';
      context.beginPath();
      context.moveTo(sx, sy - 7);
      context.lineTo(sx + 2, sy - 2);
      context.lineTo(sx + 7, sy);
      context.lineTo(sx + 2, sy + 2);
      context.lineTo(sx, sy + 7);
      context.lineTo(sx - 2, sy + 2);
      context.lineTo(sx - 7, sy);
      context.lineTo(sx - 2, sy - 2);
      context.closePath();
      context.fill();
    }
  }

  function drawGardener(state) {
    const g = state.gardener;
    const bob = g.moving ? Math.sin(state.elapsed * 12) * 2 : 0;
    const x = g.x;
    const y = g.y + bob;
    ellipse(x, y + 22, 20, 7, 'rgba(0, 0, 0, 0.25)');
    // Legs and boots.
    context.fillStyle = '#3a5a8c';
    context.fillRect(x - 12, y + 4, 9, 16);
    context.fillRect(x + 3, y + 4, 9, 16);
    context.fillStyle = '#5a3a22';
    context.fillRect(x - 13, y + 18, 11, 5);
    context.fillRect(x + 2, y + 18, 11, 5);
    // Body: green shirt, blue overalls.
    context.fillStyle = '#4da34d';
    context.fillRect(x - 13, y - 12, 26, 18);
    context.fillStyle = '#3a5a8c';
    context.fillRect(x - 11, y - 2, 22, 12);
    // Head and straw hat.
    circle(x, y - 20, 11, '#f2c9a0');
    context.fillStyle = '#e8c95a';
    context.beginPath();
    context.ellipse(x, y - 26, 17, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(x, y - 30, 10, 7, 0, Math.PI, 0);
    context.fill();
    // The watering can, in hand on the facing side.
    const canX = x + g.dir * 20;
    const tilt = g.watering > 0 ? -0.55 : -0.15;
    context.save();
    context.translate(canX, y - 6);
    context.rotate(g.dir * tilt);
    context.fillStyle = '#9aa5ad';
    context.fillRect(-10, -8, 20, 14);
    context.fillStyle = '#7d8891';
    context.fillRect(8, -12, 14, 4);
    context.beginPath();
    context.moveTo(22, -10);
    context.lineTo(30, -4);
    context.lineTo(22, -4);
    context.closePath();
    context.fill();
    context.strokeStyle = '#7d8891';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(-10, -1, 7, Math.PI / 2, (Math.PI * 3) / 2);
    context.stroke();
    context.restore();
  }

  function drawEffects(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.max);
      circle(p.x, p.y, p.size, p.color);
    }
    context.globalAlpha = 1;
    if (state.rain.active) {
      context.strokeStyle = PALETTE.rain;
      context.lineWidth = 2;
      for (let i = 0; i < 42; i += 1) {
        const x = (hash(i) * 1280 + state.elapsed * 320) % 1280;
        const y = (hash(i + 50) * 720 + state.elapsed * 760) % 720;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x - 4, y + 14);
        context.stroke();
      }
    }
    for (const f of state.floats) {
      context.globalAlpha = Math.min(1, f.life);
      text(f.text, f.x, f.y, 20, f.color, 'center', true);
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    context.fillStyle = '#2c3a26';
    context.fillRect(0, 0, FIELD.width, HUD.height);
    context.fillStyle = '#f2c94c';
    context.fillRect(0, HUD.height - 3, FIELD.width, 3);

    text('Sunny Acres', 24, 40, 26, PALETTE.text, 'left', true);
    circle(216, 32, 13, '#f2c94c');
    text('C', 216, 40, 16, '#7a5a00', 'center', true);
    text(coinsLabel(state.coins), 238, 40, 26, '#f2c94c', 'left', true);

    // Season calendar: four chips, the current one lit.
    const chipW = 92;
    const chipGap = 8;
    const chipsX = 444;
    for (let i = 0; i < SEASONS.length; i += 1) {
      const cx = chipsX + i * (chipW + chipGap);
      context.fillStyle = i === state.season ? '#f2c94c' : '#3d4a33';
      context.fillRect(cx, 10, chipW, 34);
      text(SEASONS[i].name, cx + chipW / 2, 34, 15, i === state.season ? '#3a2f10' : PALETTE.muted, 'center', i === state.season);
    }
    text(dayLabel(state.day), 856, 36, 20, PALETTE.text, 'left', true);
    context.fillStyle = '#3d4a33';
    context.fillRect(444, 50, 4 * chipW + 3 * chipGap, 6);
    context.fillStyle = '#f2c94c';
    context.fillRect(444, 50, (4 * chipW + 3 * chipGap) * (state.dayTime / DAY_LENGTH), 6);

    // Hearts and the daily quota, right side.
    for (let i = 0; i < HEARTS; i += 1) {
      text('♥', 1010 + i * 30, 40, 26, i < state.hearts ? PALETTE.heart : PALETTE.heartEmpty, 'left');
    }
    text(quotaLabel(`${state.earnedToday}/${state.quota}`), 1112, 30, 18, PALETTE.text, 'left', true);
    context.fillStyle = '#3d4a33';
    context.fillRect(1112, 38, 144, 8);
    context.fillStyle = state.earnedToday >= state.quota ? '#7ed957' : '#f2c94c';
    context.fillRect(1112, 38, 144 * Math.min(1, state.earnedToday / state.quota), 8);
  }

  function drawShop(state) {
    context.fillStyle = '#2c3a26';
    context.fillRect(0, SHOP.y - 12, FIELD.width, FIELD.height - SHOP.y + 12);
    context.fillStyle = '#f2c94c';
    context.fillRect(0, SHOP.y - 12, FIELD.width, 3);
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      const kind = CROP_ORDER[i];
      const crop = CROPS[kind];
      const p = pouchRect(i);
      const selected = state.selected === kind;
      context.fillStyle = selected ? '#4a5a3a' : '#3d4a33';
      context.fillRect(p.x, p.y, p.w, p.h);
      if (selected) {
        context.strokeStyle = '#f2c94c';
        context.lineWidth = 3;
        context.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
      }
      // Seed icon: a little sprout in the crop's colours.
      leaf(p.x + 34, p.y + 62, 26, -0.5, crop.leaf);
      leaf(p.x + 34, p.y + 62, 26, 0.5, crop.leaf);
      circle(p.x + 34, p.y + 46, 8, crop.produce);
      text(`${i + 1} ${crop.name}`, p.x + 62, p.y + 34, 20, PALETTE.text, 'left', true);
      text(`x${state.seeds[kind]} seeds`, p.x + 62, p.y + 60, 16, PALETTE.muted, 'left');
      text(`Cost ${crop.cost} • Sells ${crop.value}`, p.x + 62, p.y + 84, 15, '#f2c94c', 'left');
      const b = buyButtonRect(i);
      circle(b.x + b.w / 2, b.y + b.h / 2, 17, state.coins >= crop.cost ? '#f2c94c' : '#5a5a4a');
      text('+', b.x + b.w / 2, b.y + b.h / 2 + 8, 24, '#3a2f10', 'center', true);
    }
    // Harvest basket.
    context.fillStyle = '#3d4a33';
    context.fillRect(BASKET.x, BASKET.y, BASKET.w, BASKET.h);
    context.fillStyle = '#8a6a44';
    context.beginPath();
    context.moveTo(BASKET.x + 30, BASKET.y + 46);
    context.lineTo(BASKET.x + 78, BASKET.y + 46);
    context.lineTo(BASKET.x + 72, BASKET.y + 92);
    context.lineTo(BASKET.x + 36, BASKET.y + 92);
    context.closePath();
    context.fill();
    context.strokeStyle = '#8a6a44';
    context.lineWidth = 4;
    context.beginPath();
    context.arc(BASKET.x + 54, BASKET.y + 46, 16, Math.PI, 0);
    context.stroke();
    circle(BASKET.x + 44, BASKET.y + 40, 8, '#e8722a');
    circle(BASKET.x + 62, BASKET.y + 38, 8, '#d9382b');
    circle(BASKET.x + 54, BASKET.y + 30, 9, '#e8862e');
    text(`Harvest ${state.harvests}`, BASKET.x + 116, BASKET.y + 42, 20, PALETTE.text, 'left', true);
    text(earnedLabel(state.earnedTotal), BASKET.x + 116, BASKET.y + 70, 16, PALETTE.muted, 'left');
    text(`Season: ${SEASONS[state.season].name}`, BASKET.x + 116, BASKET.y + 94, 15, PALETTE.muted, 'left');

    text('Click a plot to plant, water or harvest  •  1/2/3 pick a seed  •  Q buy a packet  •  P pause  •  M mute', FIELD.width / 2, 700, 15, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.gold, 'center', true);
  }

  const TITLE_LINES = [
    'Plant seeds, water them, harvest for coins.',
    'Meet the daily quota, or lose a heart.',
    'Three hearts lost and the season ends.',
    'Click a plot to plant, water or harvest. 1 2 3 pick a seed.',
    '',
  ];
  const PAUSED_LINES = ['The crops will wait for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: sky, garden, gardener, effects, HUD, shop, then a panel for the screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state);
    drawGarden(state);
    // Hover ring on the plot under the pointer.
    if (screen === SCREEN_PLAY && state.hoverPlot >= 0) {
      const r = plotRect(state.hoverPlot);
      context.strokeStyle = 'rgba(242, 201, 76, 0.8)';
      context.lineWidth = 3;
      context.strokeRect(r.x + 2, r.y + 28, r.w - 4, r.h - 30);
    }
    drawGardener(state);
    drawEffects(state);
    drawHud(state);
    drawShop(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('Sunny Acres', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.earnedTotal + state.harvests * 5);
      OVER_LINES[1] = `${harvestLabel(state.harvests)} harvests  •  ${daysLabel(state.day)}`;
      OVER_LINES[2] = bestLabel(best);
      drawPanel('Season over', OVER_LINES, 'Press Space or click to plant again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
