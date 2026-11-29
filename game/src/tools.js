// tools.js — the player's hands in Tumbleworks.
// Spawn tools drop the chosen shape (a plank is dragged out to length),
// the grab tool picks a body up on a spring and throws it, the bomb tool
// detonates, the pin tool freezes a body in mid-air, and erase removes.

import { createBox, createCircle, createTriangle } from './bodies.js';
import { addBody, removeBody, explode, wakeBody } from './physics.js';
import { spawnBlast, spawnDust } from './particles.js';

export const TOOL_NAMES = ['ball', 'crate', 'plank', 'triangle', 'grab', 'bomb', 'pin', 'erase'];

export function createToolState() {
  return {
    activeTool: 'crate',
    materialName: 'wood',
    pointer: { x: 0, y: 0, down: false },
    dragBody: null,
    dragOffset: { x: 0, y: 0 },
    plankStart: null,
    ghostShape: null,
    lastSpawnStep: -10,
  };
}

export function bodyAtPoint(world, x, y) {
  let found = null;
  for (const body of world.bodies) {
    if (body.isStatic) {
      continue;
    }
    const deltaX = x - body.x;
    const deltaY = y - body.y;
    const reach = body.kind === 'circle' ? body.radius : body.boundingRadius;
    if (deltaX * deltaX + deltaY * deltaY <= reach * reach) {
      found = body;
    }
  }
  return found;
}

export function pointerDown(world, tools, x, y, rng) {
  tools.pointer.x = x;
  tools.pointer.y = y;
  tools.pointer.down = true;
  if (tools.activeTool === 'grab') {
    const grabbed = bodyAtPoint(world, x, y);
    if (grabbed) {
      tools.dragBody = grabbed;
      tools.dragOffset = { x: grabbed.x - x, y: grabbed.y - y };
      wakeBody(grabbed);
    }
    return;
  }
  if (tools.activeTool === 'erase') {
    const target = bodyAtPoint(world, x, y);
    if (target) {
      spawnDust(world, target.x, target.y, 10, rng);
      removeBody(world, target);
    }
    return;
  }
  if (tools.activeTool === 'bomb') {
    explode(world, x, y, 3.4, 190);
    spawnBlast(world, x, y, rng);
    return;
  }
  if (tools.activeTool === 'pin') {
    const target = bodyAtPoint(world, x, y);
    if (target) {
      target.pinned = !target.pinned;
      if (target.pinned) {
        target.vx = 0;
        target.vy = 0;
        target.spin = 0;
        target.sleeping = false;
        target.sleepTimer = 0;
      }
      wakeBody(target);
    }
    return;
  }
  if (tools.activeTool === 'plank') {
    tools.plankStart = { x, y };
    return;
  }
  spawnShape(world, tools, x, y);
}

export function pointerMove(world, tools, x, y) {
  tools.pointer.x = x;
  tools.pointer.y = y;
  if (tools.plankStart) {
    const deltaX = x - tools.plankStart.x;
    const deltaY = y - tools.plankStart.y;
    const length = Math.max(36, Math.hypot(deltaX, deltaY));
    tools.ghostShape = {
      kind: 'box',
      x: tools.plankStart.x + deltaX / 2,
      y: tools.plankStart.y + deltaY / 2,
      width: length,
      height: 13,
      angle: Math.atan2(deltaY, deltaX),
    };
    return;
  }
  if (tools.activeTool === 'ball' || tools.activeTool === 'crate' || tools.activeTool === 'triangle') {
    tools.ghostShape = ghostForTool(tools, x, y);
    return;
  }
  tools.ghostShape = null;
}

export function pointerUp(world, tools, x, y) {
  tools.pointer.down = false;
  if (tools.plankStart) {
    const deltaX = x - tools.plankStart.x;
    const deltaY = y - tools.plankStart.y;
    const length = Math.max(36, Math.hypot(deltaX, deltaY));
    const plank = createBox(
      tools.plankStart.x + deltaX / 2,
      tools.plankStart.y + deltaY / 2,
      length,
      13,
      tools.materialName,
      { shapeName: 'plank', angle: Math.atan2(deltaY, deltaX) },
    );
    addBody(world, plank);
    tools.plankStart = null;
    tools.ghostShape = null;
    return;
  }
  if (tools.dragBody) {
    tools.dragBody.vx = (x - tools.dragBody.x) * 4.2;
    tools.dragBody.vy = (y - tools.dragBody.y) * 4.2;
    tools.dragBody = null;
  }
}

export function applyDragSpring(world, tools, dt) {
  const body = tools.dragBody;
  if (!body) {
    return;
  }
  const targetX = tools.pointer.x + tools.dragOffset.x;
  const targetY = tools.pointer.y + tools.dragOffset.y;
  body.vx += (targetX - body.x) * 26 * dt * 10;
  body.vy += (targetY - body.y) * 26 * dt * 10;
  body.vx *= 0.86;
  body.vy *= 0.86;
  body.spin *= 0.9;
  wakeBody(body);
}

export function applyPins(world) {
  for (const body of world.bodies) {
    if (body.pinned) {
      body.vx = 0;
      body.vy = 0;
      body.spin = 0;
    }
  }
}

function ghostForTool(tools, x, y) {
  if (tools.activeTool === 'ball') {
    return { kind: 'circle', x, y, radius: 17, angle: 0 };
  }
  if (tools.activeTool === 'triangle') {
    return { kind: 'box', x, y, width: 52, height: 44, angle: 0 };
  }
  return { kind: 'box', x, y, width: 40, height: 40, angle: 0 };
}

function spawnShape(world, tools, x, y) {
  if (world.stepCount - tools.lastSpawnStep < 2) {
    return;
  }
  tools.lastSpawnStep = world.stepCount;
  if (tools.activeTool === 'ball') {
    addBody(world, createCircle(x, y, 17, tools.materialName, {}));
    return;
  }
  if (tools.activeTool === 'triangle') {
    addBody(world, createTriangle(x, y, 54, 46, tools.materialName, {}));
    return;
  }
  addBody(world, createBox(x, y, 40, 40, tools.materialName, {}));
}
