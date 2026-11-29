// shots.js — deterministic screenshot staging for Tumbleworks.
// A ?shot=<name>&seed=<n> page load builds one scene, runs the simulation
// a fixed number of steps with no rendering in between, and freezes on a
// frame caught mid-action: a tower half fallen, a car in the air, dominoes
// toppling, a bomb just gone off. window.__shotReady marks the frame.

import { createCircle } from './bodies.js';
import { addBody, stepWorld, explode } from './physics.js';
import { spawnBlast, spawnDust, updateParticles } from './particles.js';
import { SCENE_BUILDERS, floorTop } from './scenes.js';

const SHOT_STEP = 1 / 60;

function runSteps(world, count) {
  for (let index = 0; index < count; index += 1) {
    stepWorld(world, SHOT_STEP);
    updateParticles(world, SHOT_STEP);
  }
}

function stageCover(world, rng) {
  SCENE_BUILDERS.tower(world, rng);
  runSteps(world, 30);
  const dropX = world.width * 0.42;
  const wreckingBall = addBody(world, createCircle(dropX - 30, 66, 26, 'steel', {}));
  wreckingBall.vy = 120;
  const secondBall = addBody(world, createCircle(dropX + 88, 30, 20, 'steel', {}));
  secondBall.vy = 60;
  runSteps(world, 44);
  spawnDust(world, world.width * 0.4, floorTop(world), 12, rng);
}

function stageCar(world, rng) {
  SCENE_BUILDERS.car(world, rng);
  runSteps(world, 30);
}

function stageDomino(world, rng) {
  SCENE_BUILDERS.domino(world, rng);
  runSteps(world, 96);
  spawnDust(world, world.width * 0.3, floorTop(world), 8, rng);
}

function stageChaos(world, rng) {
  SCENE_BUILDERS.pit(world, rng);
  SCENE_BUILDERS.tower(world, rng);
  runSteps(world, 26);
  const blastX = world.width * 0.5;
  const blastY = floorTop(world) - 60;
  explode(world, blastX, blastY, 3.1, 210);
  spawnBlast(world, blastX, blastY, rng);
  runSteps(world, 13);
}

export const SHOT_STAGERS = {
  cover: stageCover,
  car: stageCar,
  domino: stageDomino,
  chaos: stageChaos,
};

export function stageShot(world, shotName, rng) {
  const stager = SHOT_STAGERS[shotName] ?? stageCover;
  stager(world, rng);
  for (const body of world.bodies) {
    body.sleeping = false;
    body.sleepTimer = 0;
  }
}
