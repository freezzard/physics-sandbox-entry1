// main.js — Tumbleworks boot, input wiring and the frame loop.
// Two modes share one world: the live sandbox (toolbar, pointer tools, a
// fixed-step simulation under requestAnimationFrame) and the staged
// screenshot mode (?shot=<name>) that freezes one deterministic frame.

import { createRng } from './rng.js';
import { createWorld, stepWorld, totalKineticEnergy } from './physics.js';
import { buildArena, SCENE_BUILDERS } from './scenes.js';
import { createToolState, pointerDown, pointerMove, pointerUp, applyDragSpring, applyPins } from './tools.js';
import { updateParticles } from './particles.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedText = params.get('seed') ?? 'tumbleworks';

const rng = createRng(seedText + ':' + (shotName ?? 'live'));
const world = createWorld(canvas.width, canvas.height);
const tools = createToolState();
buildArena(world);

const view = {
  pointer: tools.pointer,
  dragTarget: null,
  ghostShape: null,
  selectedBody: null,
};

let paused = false;
let currentSceneName = 'tower';

function loadScene(sceneName) {
  currentSceneName = sceneName;
  world.bodies = [];
  world.joints = [];
  world.particles = [];
  buildArena(world);
  const builder = SCENE_BUILDERS[sceneName];
  if (builder) {
    builder(world, rng);
  }
  tools.dragBody = null;
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function wireToolbar() {
  for (const button of document.querySelectorAll('[data-tool]')) {
    button.addEventListener('click', () => {
      tools.activeTool = button.dataset.tool;
      markActive('[data-tool]', button);
    });
  }
  for (const button of document.querySelectorAll('[data-material]')) {
    button.addEventListener('click', () => {
      tools.materialName = button.dataset.material;
      markActive('[data-material]', button);
    });
  }
  for (const button of document.querySelectorAll('[data-scene]')) {
    button.addEventListener('click', () => loadScene(button.dataset.scene));
  }
  const slider = document.getElementById('gravitySlider');
  slider.addEventListener('input', () => {
    world.gravity = Number(slider.value) * 38.75;
  });
  world.gravity = Number(slider.value) * 38.75;
  document.getElementById('flipGravity').addEventListener('click', () => {
    world.gravity = -world.gravity;
    slider.value = String(Math.round(world.gravity / 38.75));
    for (const body of world.bodies) {
      body.sleeping = false;
      body.sleepTimer = 0;
    }
  });
  document.getElementById('pauseButton').addEventListener('click', (event) => {
    paused = !paused;
    event.target.textContent = paused ? '▶ Play' : '⏸ Pause';
  });
  document.getElementById('shakeButton').addEventListener('click', () => {
    for (const body of world.bodies) {
      if (body.invMass === 0 || body.pinned) {
        continue;
      }
      body.vx += rng.jitter(260);
      body.vy -= rng.range(60, 260);
      body.spin += rng.jitter(3);
      body.sleeping = false;
      body.sleepTimer = 0;
    }
  });
  document.getElementById('clearButton').addEventListener('click', () => loadScene('empty'));
}

function markActive(selector, chosen) {
  for (const button of document.querySelectorAll(selector)) {
    button.classList.toggle('active', button === chosen);
  }
}

function wirePointer() {
  canvas.addEventListener('pointerdown', (event) => {
    const point = canvasPoint(event);
    pointerDown(world, tools, point.x, point.y, rng);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = canvasPoint(event);
    pointerMove(world, tools, point.x, point.y);
  });
  canvas.addEventListener('pointerup', (event) => {
    const point = canvasPoint(event);
    pointerUp(world, tools, point.x, point.y);
  });
  window.addEventListener('keydown', (event) => {
    const toolKeys = ['ball', 'crate', 'plank', 'triangle', 'grab', 'bomb', 'pin', 'erase'];
    const digit = Number(event.key);
    if (digit >= 1 && digit <= 8) {
      tools.activeTool = toolKeys[digit - 1];
      for (const button of document.querySelectorAll('[data-tool]')) {
        button.classList.toggle('active', button.dataset.tool === tools.activeTool);
      }
    }
    if (event.key === ' ') {
      paused = !paused;
      event.preventDefault();
    }
    if (event.key.toLowerCase() === 'g') {
      document.getElementById('flipGravity').click();
    }
  });
}

function refreshCounters() {
  document.getElementById('bodyCount').textContent = String(world.bodies.length);
  document.getElementById('energyReadout').textContent = String(totalKineticEnergy(world));
}

function trimOverflowBodies() {
  const dynamic = world.bodies.filter((body) => !body.isStatic);
  if (dynamic.length > 240) {
    const oldest = dynamic[0];
    world.bodies = world.bodies.filter((body) => body !== oldest);
    world.joints = world.joints.filter((joint) => joint.bodyA !== oldest && joint.bodyB !== oldest);
  }
}

function frameLoop() {
  const fixedStep = 1 / 60;
  if (!paused) {
    applyDragSpring(world, tools, fixedStep);
    applyPins(world);
    stepWorld(world, fixedStep);
    updateParticles(world, fixedStep);
    trimOverflowBodies();
  }
  view.dragTarget = tools.dragBody ? { x: tools.dragBody.x, y: tools.dragBody.y } : null;
  view.ghostShape = tools.ghostShape;
  drawWorld(ctx, world, view);
  refreshCounters();
  requestAnimationFrame(frameLoop);
}

if (shotName) {
  loadScene('empty');
  stageShot(world, shotName, rng);
  view.ghostShape = null;
  drawWorld(ctx, world, view);
  refreshCounters();
  document.getElementById('modeReadout').textContent = shotName.toUpperCase();
  window.__shotReady = true;
} else {
  loadScene('tower');
  wireToolbar();
  wirePointer();
  requestAnimationFrame(frameLoop);
}
