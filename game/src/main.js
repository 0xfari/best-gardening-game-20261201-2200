// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over. A click on a plot plants, waters,
// harvests, clears a weed or shoos a pest; Space does the same to the plot nearest the gardener;
// 1/2/3 pick a seed, Q buys a packet of the selected seed, P pauses, M mutes.
//
// ?seed=N fixes the garden's random events. ?shot=start|play|end|harvest (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, pointInPlot, EVENT_BUY, EVENT_DAY, EVENT_HARVEST, EVENT_HEART, EVENT_OVER,
  EVENT_PEST, EVENT_PLANT, EVENT_RAIN, EVENT_SEASON, EVENT_WATER, EVENT_WEED,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// Tiny synthesised blips (WebAudio, no files): created on the first gesture, so a screenshot run
// in a headless browser never touches audio at all.
let audio = null;
let muted = false;
function ensureAudio() {
  if (audio !== null || muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    audio = null;
  }
}
function blip(freq, dur, type, vol, delay) {
  if (audio === null || muted) return;
  try {
    const t = audio.currentTime + (delay || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol || 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}
function sfx(events) {
  if (events & EVENT_PLANT) blip(300, 0.09, 'triangle', 0.08);
  if (events & EVENT_WATER) {
    blip(520, 0.07, 'sine', 0.05);
    blip(700, 0.09, 'sine', 0.05, 0.06);
  }
  if (events & EVENT_HARVEST) {
    blip(523, 0.1, 'triangle', 0.09);
    blip(784, 0.14, 'triangle', 0.09, 0.08);
  }
  if (events & (EVENT_WEED | EVENT_PEST)) blip(240, 0.08, 'square', 0.04);
  if (events & EVENT_BUY) blip(440, 0.08, 'triangle', 0.07);
  if (events & EVENT_DAY) {
    blip(392, 0.1, 'triangle', 0.07);
    blip(523, 0.12, 'triangle', 0.07, 0.09);
  }
  if (events & EVENT_HEART) blip(180, 0.2, 'sawtooth', 0.06);
  if (events & EVENT_OVER) {
    blip(392, 0.16, 'triangle', 0.08);
    blip(311, 0.16, 'triangle', 0.08, 0.14);
    blip(233, 0.3, 'triangle', 0.08, 0.28);
  }
  if (events & EVENT_RAIN) blip(880, 0.12, 'sine', 0.03);
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    input.takeClick();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Plant seeds, water them, harvest for coins.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = world.score();
    if (score > best) {
      best = score;
      saveBest(best);
    }
    announce(`Season over. Score ${score}. Best ${best}.`);
  }

  // One-shot actions are taken once per frame; handleActions spends the screen ones, and the
  // first fixed step of the frame spends the gameplay ones (act/click/select/buy).
  function handleActions(actions) {
    let resumed = false;
    if (actions & ACTION_MUTE) {
      muted = !muted;
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM || input.takeClick()) {
        ensureAudio();
        startGame();
      }
      return resumed;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      resumed = true;
      announce('Playing.');
    }
    return resumed;
  }

  function step(actions, firstStep, resumed) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, true);
      return;
    }
    const move = input.move();
    const cmd = {
      mx: move.x,
      my: move.y,
      // Space acts on the plot nearest the gardener, once, on the frame's first step; a click
      // that frame acts where it lands instead, and a resume press acts on nothing.
      act: firstStep && !resumed && !!(actions & ACTION_CONFIRM),
      click: firstStep ? input.takeClick() : null,
      select: firstStep ? input.takeSelect() : null,
      buy: firstStep ? input.takeBuy() : false,
    };
    if (cmd.click) cmd.act = false;
    const events = world.step(STEP, cmd, false);
    sfx(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HEART) announce(`Quota missed. ${world.state.hearts} hearts left.`);
    else if (events & EVENT_SEASON) announce('A new season begins.');
    else if (events & EVENT_DAY) announce(`Day ${world.state.day}. Quota ${world.state.quota} coins.`);
    else if (events & EVENT_RAIN) announce('Rain! Every crop is watered.');
    const hover = input.hover();
    world.state.hoverPlot = screen === SCREEN_PLAY ? pointInPlot(hover.x, hover.y) : -1;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const resumed = handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let firstStep = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions, firstStep, resumed);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the day run out unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunny Acres. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
