// physics.js — the Tumbleworks rigid-body engine.
// Semi-implicit Euler integration, sequential-impulse contacts with Coulomb
// friction and restitution, distance joints for axles, and sleep so tall
// stacks settle instead of jittering forever. Plain convex shapes only:
// circles and convex polygons, collided with closest-point and SAT tests.

import { pairFriction, pairRestitution } from './materials.js';
import { refreshWorldVerts, bodySpeed } from './bodies.js';

const SOLVER_PASSES = 9;
const POSITION_SLOP = 0.6;
const POSITION_CORRECTION = 0.55;
const SLEEP_SPEED_LIMIT = 9;
const SLEEP_FRAMES_NEEDED = 42;
const RESTITUTION_VELOCITY_FLOOR = 26;

export function createWorld(width, height) {
  return {
    width,
    height,
    bodies: [],
    joints: [],
    particles: [],
    gravity: 620,
    wind: 0,
    stepCount: 0,
    explosions: [],
  };
}

export function addBody(world, body) {
  body.bornAtStep = world.stepCount;
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((candidate) => candidate !== body);
  world.joints = world.joints.filter((joint) => joint.bodyA !== body && joint.bodyB !== body);
}

export function addDistanceJoint(world, bodyA, bodyB, anchorA, anchorB) {
  const worldA = anchorWorld(bodyA, anchorA);
  const worldB = anchorWorld(bodyB, anchorB);
  const joint = {
    bodyA,
    bodyB,
    anchorA,
    anchorB,
    restLength: Math.hypot(worldB.x - worldA.x, worldB.y - worldA.y),
  };
  world.joints.push(joint);
  return joint;
}

function anchorWorld(body, anchor) {
  const cosValue = Math.cos(body.angle);
  const sinValue = Math.sin(body.angle);
  return {
    x: body.x + anchor.x * cosValue - anchor.y * sinValue,
    y: body.y + anchor.x * sinValue + anchor.y * cosValue,
  };
}

function pointVelocity(body, point) {
  const relX = point.x - body.x;
  const relY = point.y - body.y;
  return {
    x: body.vx - body.spin * relY,
    y: body.vy + body.spin * relX,
  };
}

function applyImpulse(body, impulseX, impulseY, point) {
  if (body.invMass === 0) {
    return;
  }
  body.vx += impulseX * body.invMass;
  body.vy += impulseY * body.invMass;
  const relX = point.x - body.x;
  const relY = point.y - body.y;
  body.spin += (relX * impulseY - relY * impulseX) * body.invInertia;
  wakeBody(body);
}

export function wakeBody(body) {
  body.sleeping = false;
  body.sleepTimer = 0;
}

function broadphasePairs(world) {
  const pairs = [];
  const bodies = world.bodies;
  for (let first = 0; first < bodies.length; first += 1) {
    const bodyA = bodies[first];
    const reachA = bodyA.kind === 'circle' ? bodyA.radius : bodyA.boundingRadius;
    for (let second = first + 1; second < bodies.length; second += 1) {
      const bodyB = bodies[second];
      if (bodyA.invMass === 0 && bodyB.invMass === 0) {
        continue;
      }
      if (bodyA.sleeping && bodyB.sleeping) {
        continue;
      }
      const reachB = bodyB.kind === 'circle' ? bodyB.radius : bodyB.boundingRadius;
      const deltaX = bodyB.x - bodyA.x;
      const deltaY = bodyB.y - bodyA.y;
      const reachSum = reachA + reachB;
      if (deltaX * deltaX + deltaY * deltaY <= reachSum * reachSum) {
        pairs.push([bodyA, bodyB]);
      }
    }
  }
  return pairs;
}

function circleCircleContact(bodyA, bodyB) {
  const deltaX = bodyB.x - bodyA.x;
  const deltaY = bodyB.y - bodyA.y;
  const distance = Math.hypot(deltaX, deltaY);
  const depth = bodyA.radius + bodyB.radius - distance;
  if (depth <= 0) {
    return [];
  }
  const normal = distance > 0.001
    ? { x: deltaX / distance, y: deltaY / distance }
    : { x: 1, y: 0 };
  const point = {
    x: bodyA.x + normal.x * (bodyA.radius - depth / 2),
    y: bodyA.y + normal.y * (bodyA.radius - depth / 2),
  };
  return [{ bodyA, bodyB, normal, depth, point }];
}

function closestPointOnSegment(point, start, end) {
  const edgeX = end.x - start.x;
  const edgeY = end.y - start.y;
  const lengthSq = edgeX * edgeX + edgeY * edgeY;
  const rawT = lengthSq === 0 ? 0 : ((point.x - start.x) * edgeX + (point.y - start.y) * edgeY) / lengthSq;
  const clampedT = Math.max(0, Math.min(1, rawT));
  return {
    x: start.x + edgeX * clampedT,
    y: start.y + edgeY * clampedT,
    distance: Math.hypot(point.x - (start.x + edgeX * clampedT), point.y - (start.y + edgeY * clampedT)),
  };
}

function pointInsidePolygon(point, verts) {
  let inside = true;
  for (let index = 0; index < verts.length; index += 1) {
    const current = verts[index];
    const following = verts[(index + 1) % verts.length];
    const edgeX = following.x - current.x;
    const edgeY = following.y - current.y;
    const cross = edgeX * (point.y - current.y) - edgeY * (point.x - current.x);
    if (cross < 0) {
      inside = false;
    }
  }
  return inside;
}

function circlePolygonContact(circle, polygon) {
  const verts = polygon.worldVerts;
  let best = null;
  for (let index = 0; index < verts.length; index += 1) {
    const current = verts[index];
    const following = verts[(index + 1) % verts.length];
    const closest = closestPointOnSegment({ x: circle.x, y: circle.y }, current, following);
    if (best === null || closest.distance < best.distance) {
      best = closest;
    }
  }
  const centreInside = pointInsidePolygon({ x: circle.x, y: circle.y }, verts);
  if (!centreInside && best.distance >= circle.radius) {
    return [];
  }
  const deltaX = circle.x - best.x;
  const deltaY = circle.y - best.y;
  const distance = Math.hypot(deltaX, deltaY);
  const normal = distance > 0.001
    ? { x: deltaX / distance, y: deltaY / distance }
    : { x: best.x - polygon.x, y: best.y - polygon.y };
  const normalLength = Math.hypot(normal.x, normal.y) || 1;
  const unitNormal = { x: normal.x / normalLength, y: normal.y / normalLength };
  const depth = centreInside ? circle.radius + best.distance : circle.radius - best.distance;
  const point = centreInside
    ? { x: best.x, y: best.y }
    : { x: best.x + unitNormal.x * circle.radius * 0.5, y: best.y + unitNormal.y * circle.radius * 0.5 };
  return [{ bodyA: polygon, bodyB: circle, normal: unitNormal, depth, point }];
}

function projectOntoAxis(verts, axisX, axisY) {
  let minimum = Infinity;
  let maximum = -Infinity;
  for (const vert of verts) {
    const projection = vert.x * axisX + vert.y * axisY;
    minimum = Math.min(minimum, projection);
    maximum = Math.max(maximum, projection);
  }
  return { minimum, maximum };
}

function polygonPolygonContacts(bodyA, bodyB) {
  const axes = [];
  for (const body of [bodyA, bodyB]) {
    const verts = body.worldVerts;
    for (let index = 0; index < verts.length; index += 1) {
      const current = verts[index];
      const following = verts[(index + 1) % verts.length];
      const edgeX = following.x - current.x;
      const edgeY = following.y - current.y;
      const length = Math.hypot(edgeX, edgeY) || 1;
      axes.push({ x: -edgeY / length, y: edgeX / length });
    }
  }
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const projA = projectOntoAxis(bodyA.worldVerts, axis.x, axis.y);
    const projB = projectOntoAxis(bodyB.worldVerts, axis.x, axis.y);
    const overlap = Math.min(projA.maximum, projB.maximum) - Math.max(projA.minimum, projB.minimum);
    if (overlap <= 0) {
      return [];
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }
  const centreDeltaX = bodyB.x - bodyA.x;
  const centreDeltaY = bodyB.y - bodyA.y;
  const facing = centreDeltaX * bestAxis.x + centreDeltaY * bestAxis.y;
  const normal = facing >= 0 ? bestAxis : { x: -bestAxis.x, y: -bestAxis.y };
  const contacts = [];
  for (const vert of bodyA.worldVerts) {
    if (pointInsidePolygon(vert, bodyB.worldVerts)) {
      contacts.push({ bodyA, bodyB, normal, depth: minOverlap, point: { x: vert.x, y: vert.y } });
    }
  }
  for (const vert of bodyB.worldVerts) {
    if (pointInsidePolygon(vert, bodyA.worldVerts)) {
      contacts.push({ bodyA, bodyB, normal, depth: minOverlap, point: { x: vert.x, y: vert.y } });
    }
  }
  if (contacts.length === 0) {
    contacts.push({
      bodyA,
      bodyB,
      normal,
      depth: minOverlap,
      point: { x: (bodyA.x + bodyB.x) / 2, y: (bodyA.y + bodyB.y) / 2 },
    });
  }
  return contacts.slice(0, 3);
}

function contactsForPair(bodyA, bodyB) {
  if (bodyA.kind === 'circle' && bodyB.kind === 'circle') {
    return circleCircleContact(bodyA, bodyB);
  }
  if (bodyA.kind === 'circle' && bodyB.kind === 'poly') {
    return circlePolygonContact(bodyA, bodyB);
  }
  if (bodyA.kind === 'poly' && bodyB.kind === 'circle') {
    return circlePolygonContact(bodyB, bodyA);
  }
  return polygonPolygonContacts(bodyA, bodyB);
}

function solveContact(contact) {
  const { bodyA, bodyB, normal, point } = contact;
  const velocityA = pointVelocity(bodyA, point);
  const velocityB = pointVelocity(bodyB, point);
  const relativeX = velocityB.x - velocityA.x;
  const relativeY = velocityB.y - velocityA.y;
  const relAlongNormal = relativeX * normal.x + relativeY * normal.y;
  const relA = { x: point.x - bodyA.x, y: point.y - bodyA.y };
  const relB = { x: point.x - bodyB.x, y: point.y - bodyB.y };
  const crossA = relA.x * normal.y - relA.y * normal.x;
  const crossB = relB.x * normal.y - relB.y * normal.x;
  const massSum = bodyA.invMass + bodyB.invMass
    + crossA * crossA * bodyA.invInertia + crossB * crossB * bodyB.invInertia;
  if (massSum === 0) {
    return;
  }
  const restitution = relAlongNormal < -RESTITUTION_VELOCITY_FLOOR
    ? pairRestitution(bodyA.material, bodyB.material)
    : 0;
  const impulseMagnitude = (-(1 + restitution) * relAlongNormal) / massSum;
  if (impulseMagnitude > 0) {
    applyImpulse(bodyA, -impulseMagnitude * normal.x, -impulseMagnitude * normal.y, point);
    applyImpulse(bodyB, impulseMagnitude * normal.x, impulseMagnitude * normal.y, point);
  }
  const afterA = pointVelocity(bodyA, point);
  const afterB = pointVelocity(bodyB, point);
  const tangent = { x: -(normal.y), y: normal.x };
  const relTangent = (afterB.x - afterA.x) * tangent.x + (afterB.y - afterA.y) * tangent.y;
  const crossAT = relA.x * tangent.y - relA.y * tangent.x;
  const crossBT = relB.x * tangent.y - relB.y * tangent.x;
  const tangentMass = bodyA.invMass + bodyB.invMass
    + crossAT * crossAT * bodyA.invInertia + crossBT * crossBT * bodyB.invInertia;
  const frictionCoefficient = pairFriction(bodyA.material, bodyB.material);
  const maxFriction = Math.abs(impulseMagnitude) * frictionCoefficient + 0.02;
  const rawFrictionImpulse = tangentMass === 0 ? 0 : -relTangent / tangentMass;
  const frictionImpulse = Math.max(-maxFriction, Math.min(maxFriction, rawFrictionImpulse));
  applyImpulse(bodyA, -frictionImpulse * tangent.x, -frictionImpulse * tangent.y, point);
  applyImpulse(bodyB, frictionImpulse * tangent.x, frictionImpulse * tangent.y, point);
}

function correctPositions(contact) {
  const { bodyA, bodyB, normal, depth } = contact;
  const totalInvMass = bodyA.invMass + bodyB.invMass;
  if (totalInvMass === 0 || depth <= POSITION_SLOP) {
    return;
  }
  const push = ((depth - POSITION_SLOP) * POSITION_CORRECTION) / totalInvMass;
  bodyA.x -= normal.x * push * bodyA.invMass;
  bodyA.y -= normal.y * push * bodyA.invMass;
  bodyB.x += normal.x * push * bodyB.invMass;
  bodyB.y += normal.y * push * bodyB.invMass;
}

function solveJoint(joint, dt) {
  const worldA = anchorWorld(joint.bodyA, joint.anchorA);
  const worldB = anchorWorld(joint.bodyB, joint.anchorB);
  const deltaX = worldB.x - worldA.x;
  const deltaY = worldB.y - worldA.y;
  const distance = Math.hypot(deltaX, deltaY);
  if (distance < 0.001) {
    return;
  }
  const axis = { x: deltaX / distance, y: deltaY / distance };
  const error = distance - joint.restLength;
  const relA = { x: worldA.x - joint.bodyA.x, y: worldA.y - joint.bodyA.y };
  const relB = { x: worldB.x - joint.bodyB.x, y: worldB.y - joint.bodyB.y };
  const velocityA = pointVelocity(joint.bodyA, worldA);
  const velocityB = pointVelocity(joint.bodyB, worldB);
  const relAlong = (velocityB.x - velocityA.x) * axis.x + (velocityB.y - velocityA.y) * axis.y;
  const crossA = relA.x * axis.y - relA.y * axis.x;
  const crossB = relB.x * axis.y - relB.y * axis.x;
  const effectiveMass = joint.bodyA.invMass + joint.bodyB.invMass
    + crossA * crossA * joint.bodyA.invInertia + crossB * crossB * joint.bodyB.invInertia;
  if (effectiveMass === 0) {
    return;
  }
  const biasVelocity = Math.max(-620, Math.min(620, (-error * 0.22) / dt));
  const impulseMagnitude = -(relAlong + biasVelocity) / effectiveMass;
  applyImpulse(joint.bodyA, -impulseMagnitude * axis.x, -impulseMagnitude * axis.y, worldA);
  applyImpulse(joint.bodyB, impulseMagnitude * axis.x, impulseMagnitude * axis.y, worldB);
}

export function explode(world, blastX, blastY, power, radius) {
  for (const body of world.bodies) {
    if (body.invMass === 0) {
      continue;
    }
    const deltaX = body.x - blastX;
    const deltaY = body.y - blastY;
    const distance = Math.hypot(deltaX, deltaY);
    if (distance < radius) {
      const falloff = 1 - distance / radius;
      const strength = power * falloff;
      const unitX = distance > 1 ? deltaX / distance : 0;
      const unitY = distance > 1 ? deltaY / distance : -1;
      body.vx += unitX * strength * 60 * body.invMass * Math.min(body.mass, 30);
      body.vy += (unitY * strength * 60 - strength * 22) * body.invMass * Math.min(body.mass, 30);
      body.spin += (Math.random() - 0.5) * strength * 0.06;
      wakeBody(body);
    }
  }
  world.explosions.push({ x: blastX, y: blastY, radius, age: 0 });
}

export function stepWorld(world, dt) {
  world.stepCount += 1;
  for (const body of world.bodies) {
    if (body.invMass === 0 || body.sleeping) {
      continue;
    }
    body.vy += world.gravity * dt;
    body.vx += world.wind * dt;
    body.vx *= 0.999;
    body.vy *= 0.999;
    body.spin *= 0.998;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.spin * dt;
    if (body.shapeName === 'car') {
      body.wheelAngle = (body.wheelAngle ?? 0) + (body.vx * dt) / 14;
      if (body.motorSpeed && body.vx < body.motorSpeed) {
        body.vx = Math.min(body.motorSpeed, body.vx + 1500 * dt);
        wakeBody(body);
      }
    }
  }
  for (const body of world.bodies) {
    refreshWorldVerts(body);
  }
  const pairs = broadphasePairs(world);
  const contacts = [];
  for (const [bodyA, bodyB] of pairs) {
    contacts.push(...contactsForPair(bodyA, bodyB));
  }
  for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
    for (const contact of contacts) {
      solveContact(contact);
    }
    for (const joint of world.joints) {
      solveJoint(joint, dt);
    }
  }
  for (const contact of contacts) {
    correctPositions(contact);
  }
  for (const body of world.bodies) {
    refreshWorldVerts(body);
  }
  updateSleep(world);
  world.explosions = world.explosions
    .map((blast) => ({ ...blast, age: blast.age + 1 }))
    .filter((blast) => blast.age < 26);
}

function updateSleep(world) {
  for (const body of world.bodies) {
    if (body.invMass === 0 || body.sleeping) {
      continue;
    }
    if (bodySpeed(body) < SLEEP_SPEED_LIMIT) {
      body.sleepTimer += 1;
      if (body.sleepTimer >= SLEEP_FRAMES_NEEDED) {
        body.sleeping = true;
        body.vx = 0;
        body.vy = 0;
        body.spin = 0;
      }
    } else {
      body.sleepTimer = 0;
    }
  }
}

export function totalKineticEnergy(world) {
  let energy = 0;
  for (const body of world.bodies) {
    if (body.invMass === 0) {
      continue;
    }
    energy += 0.5 * body.mass * (body.vx * body.vx + body.vy * body.vy);
  }
  return Math.round(energy / 1000);
}
