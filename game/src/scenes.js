// scenes.js — one-click constructions for Tumbleworks.
// Each scene is a small building a player can knock down, drive over or
// blow up: the arena itself, a crate tower, a pyramid, a domino run, a
// ramp with a working jointed car, a plank bridge and a ball pit.

import { createBox, createCircle, createPolygon, createTriangle } from './bodies.js';
import { addBody } from './physics.js';

export const FLOOR_HEIGHT = 46;

export function floorTop(world) {
  return world.height - FLOOR_HEIGHT;
}

export function buildArena(world) {
  const ground = createBox(world.width / 2, world.height - FLOOR_HEIGHT / 2, world.width + 240, FLOOR_HEIGHT, 'steel', { isStatic: true, shapeName: 'ground' });
  const leftWall = createBox(-24, world.height / 2, 48, world.height * 2, 'steel', { isStatic: true, shapeName: 'wall' });
  const rightWall = createBox(world.width + 24, world.height / 2, 48, world.height * 2, 'steel', { isStatic: true, shapeName: 'wall' });
  addBody(world, ground);
  addBody(world, leftWall);
  addBody(world, rightWall);
  return ground;
}

export function buildTowerScene(world, rng) {
  const baseY = floorTop(world);
  const centreX = world.width * 0.42;
  const levels = 6;
  for (let level = 0; level < levels; level += 1) {
    const y = baseY - 21 - level * 42;
    const spread = 118 - level * 9;
    addBody(world, createBox(centreX - spread / 2, y, 40, 40, 'wood', { angle: rng.jitter(0.02) }));
    addBody(world, createBox(centreX + spread / 2, y, 40, 40, 'wood', { angle: rng.jitter(0.02) }));
    addBody(world, createBox(centreX, y - 26, spread + 66, 13, 'wood', { shapeName: 'plank' }));
  }
  const topY = baseY - 21 - levels * 42 - 30;
  addBody(world, createTriangle(centreX, topY, 74, 52, 'rubber', {}));
  addBody(world, createCircle(centreX - 260, baseY - 120, 21, 'steel', {}));
  addBody(world, createCircle(centreX - 260, baseY - 78, 21, 'steel', {}));
  addBody(world, createCircle(centreX - 260, baseY - 36, 21, 'steel', {}));
  addBody(world, createCircle(world.width * 0.78, baseY - 18, 18, 'rubber', {}));
  addBody(world, createCircle(world.width * 0.83, baseY - 18, 18, 'rubber', {}));
}

export function buildPyramidScene(world, rng) {
  const baseY = floorTop(world);
  const centreX = world.width * 0.5;
  const rows = 6;
  for (let row = 0; row < rows; row += 1) {
    const count = rows - row;
    const y = baseY - 20 - row * 41;
    for (let index = 0; index < count; index += 1) {
      const x = centreX + (index - (count - 1) / 2) * 43;
      addBody(world, createBox(x, y, 40, 40, row % 2 === 0 ? 'wood' : 'ice', { angle: rng.jitter(0.015) }));
    }
  }
  addBody(world, createCircle(centreX, baseY - 20 - rows * 41 - 26, 17, 'steel', {}));
  addBody(world, createCircle(world.width * 0.16, baseY - 60, 24, 'steel', {}));
  addBody(world, createBox(world.width * 0.16, baseY - 16, 120, 12, 'wood', { shapeName: 'plank', angle: 0.1 }));
}

export function buildDominoScene(world, rng) {
  const baseY = floorTop(world);
  const startX = world.width * 0.14;
  const spacing = 47;
  for (let index = 0; index < 15; index += 1) {
    const x = startX + index * spacing;
    addBody(world, createBox(x, baseY - 34, 11, 66, index % 3 === 0 ? 'rubber' : 'wood', { shapeName: 'domino' }));
  }
  const lastX = startX + 14 * spacing;
  addBody(world, createBox(lastX + 92, baseY - 20, 40, 40, 'wood', {}));
  addBody(world, createBox(lastX + 92, baseY - 60, 40, 40, 'wood', {}));
  addBody(world, createTriangle(lastX + 92, baseY - 106, 70, 50, 'rubber', {}));
  const ramp = createTriangle(startX - 92, baseY - 30, 150, 62, 'steel', { isStatic: true, shapeName: 'ramp' });
  addBody(world, ramp);
  addBody(world, createCircle(startX - 108, baseY - 84, 15, 'steel', {}));
}

export function buildCarScene(world, rng) {
  const baseY = floorTop(world);
  const ramp = createTriangle(world.width * 0.36, baseY - 38, 360, 76, 'steel', { isStatic: true, shapeName: 'ramp' });
  addBody(world, ramp);
  // The car is caught leaving the ramp at speed: it spawns just past the
  // lip, already airborne, aimed at the crate stack on the far side.
  const car = buildCar(world, world.width * 0.42, baseY - 196);
  car.body.vx = 430;
  car.body.vy = -30;
  car.body.angle = -0.13;
  car.body.motorSpeed = 430;
  const landingX = world.width * 0.68;
  for (let level = 0; level < 3; level += 1) {
    addBody(world, createBox(landingX, baseY - 20 - level * 41, 40, 40, 'wood', {}));
    addBody(world, createBox(landingX + 44, baseY - 20 - level * 41, 40, 40, 'ice', {}));
  }
  addBody(world, createBox(landingX + 22, baseY - 143, 130, 13, 'wood', { shapeName: 'plank' }));
  addBody(world, createCircle(world.width * 0.88, baseY - 16, 16, 'rubber', {}));
  return car;
}

export function buildCar(world, x, y) {
  // One convex silhouette body: hull, bonnet slope and cabin in a single
  // rigid shape, with the wheels drawn on it (see render.paintCar) and
  // spun from its ground speed. A single body never tears itself apart
  // the way a jointed one can under a hard landing.
  const silhouette = [
    { x: -22, y: -24 },
    { x: 18, y: -24 },
    { x: 46, y: -4 },
    { x: 50, y: 14 },
    { x: -50, y: 14 },
    { x: -44, y: -4 },
  ];
  const carBody = createPolygon(x, y, silhouette, 'wood', { shapeName: 'car' });
  carBody.wheelAngle = 0;
  addBody(world, carBody);
  return { body: carBody };
}

export function buildBridgeScene(world, rng) {
  const baseY = floorTop(world);
  const leftPillarX = world.width * 0.3;
  const rightPillarX = world.width * 0.72;
  for (const pillarX of [leftPillarX, rightPillarX]) {
    addBody(world, createBox(pillarX, baseY - 20, 44, 40, 'steel', {}));
    addBody(world, createBox(pillarX, baseY - 60, 44, 40, 'steel', {}));
    addBody(world, createBox(pillarX, baseY - 100, 44, 40, 'steel', {}));
  }
  const deckY = baseY - 128;
  const span = rightPillarX - leftPillarX;
  addBody(world, createBox(leftPillarX + span * 0.25, deckY, span * 0.52, 13, 'wood', { shapeName: 'plank' }));
  addBody(world, createBox(leftPillarX + span * 0.75, deckY, span * 0.52, 13, 'wood', { shapeName: 'plank' }));
  addBody(world, createBox(world.width * 0.51, deckY - 32, 40, 40, 'wood', {}));
  addBody(world, createBox(world.width * 0.51, deckY - 73, 40, 40, 'rubber', {}));
  addBody(world, createCircle(world.width * 0.51, deckY - 116, 16, 'steel', {}));
  addBody(world, createCircle(world.width * 0.1, baseY - 17, 17, 'rubber', {}));
  addBody(world, createCircle(world.width * 0.92, baseY - 17, 17, 'rubber', {}));
}

export function buildBallPitScene(world, rng) {
  const baseY = floorTop(world);
  const pitLeft = world.width * 0.3;
  const pitRight = world.width * 0.7;
  addBody(world, createBox(pitLeft, baseY - 40, 14, 82, 'steel', { shapeName: 'plank' }));
  addBody(world, createBox(pitRight, baseY - 40, 14, 82, 'steel', { shapeName: 'plank' }));
  const colours = ['rubber', 'ice', 'wood', 'rubber'];
  for (let index = 0; index < 42; index += 1) {
    const x = rng.range(pitLeft + 30, pitRight - 30);
    const y = rng.range(baseY - 260, baseY - 60);
    addBody(world, createCircle(x, y, rng.range(11, 19), colours[index % colours.length], {}));
  }
  addBody(world, createBox(world.width * 0.14, baseY - 20, 40, 40, 'wood', {}));
  addBody(world, createTriangle(world.width * 0.87, baseY - 26, 76, 54, 'wood', {}));
}

export const SCENE_BUILDERS = {
  tower: buildTowerScene,
  pyramid: buildPyramidScene,
  domino: buildDominoScene,
  car: buildCarScene,
  bridge: buildBridgeScene,
  pit: buildBallPitScene,
};
