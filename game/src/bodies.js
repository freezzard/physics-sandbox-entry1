// bodies.js — body factory for Tumbleworks.
// A body is either a circle (balls, wheels) or a convex polygon (crates,
// planks, triangles, ramps). Mass and rotational inertia come from the
// shape's area and the material's density, so big steel things are heavy.

import { MATERIALS } from './materials.js';

let nextBodyId = 1;

function polygonAreaAndCentroid(localVerts) {
  let crossSum = 0;
  let centroidX = 0;
  let centroidY = 0;
  for (let index = 0; index < localVerts.length; index += 1) {
    const current = localVerts[index];
    const following = localVerts[(index + 1) % localVerts.length];
    const cross = current.x * following.y - following.x * current.y;
    crossSum += cross;
    centroidX += (current.x + following.x) * cross;
    centroidY += (current.y + following.y) * cross;
  }
  const signedArea = crossSum / 2;
  const centroid = {
    x: centroidX / (6 * signedArea),
    y: centroidY / (6 * signedArea),
  };
  return { area: Math.abs(signedArea), centroid };
}

function polygonInertia(localVerts, mass, area) {
  let numerator = 0;
  let denominator = 0;
  for (let index = 0; index < localVerts.length; index += 1) {
    const current = localVerts[index];
    const following = localVerts[(index + 1) % localVerts.length];
    const cross = current.x * following.y - following.x * current.y;
    numerator += cross * (current.x * following.x + current.x * current.x + following.x * following.x
      + current.y * following.y + current.y * current.y + following.y * following.y);
    denominator += cross;
  }
  const inertiaValue = (mass / (6 * area)) * (numerator / 2) * 0.5 + mass * area * 0.08;
  return Math.max(inertiaValue, mass * 40);
}

function baseBody(kind, x, y, materialName, options) {
  const material = MATERIALS[materialName] ?? MATERIALS.wood;
  const body = {
    id: nextBodyId,
    kind,
    x,
    y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    spin: options.spin ?? 0,
    materialName,
    material,
    isStatic: options.isStatic === true,
    pinned: false,
    sleeping: false,
    sleepTimer: 0,
    hueShift: options.hueShift ?? 0,
    label: options.label ?? '',
    bornAtStep: 0,
  };
  nextBodyId += 1;
  return body;
}

export function createCircle(x, y, radius, materialName, options = {}) {
  const body = baseBody('circle', x, y, materialName, options);
  body.shapeName = options.shapeName ?? 'ball';
  body.radius = radius;
  const area = Math.PI * radius * radius;
  body.mass = body.isStatic ? Infinity : area * body.material.density * 0.01;
  body.inertia = 0.5 * body.mass * radius * radius;
  finishBody(body);
  return body;
}

export function createPolygon(x, y, localVerts, materialName, options = {}) {
  const body = baseBody('poly', x, y, materialName, options);
  // Normalise the winding to the box convention (positive shoelace in
  // screen coordinates): the inside tests and contact normals assume it,
  // and a reversed outline (the triangle factory's, say) silently breaks
  // polygon contacts against that shape.
  let shoelace = 0;
  for (let index = 0; index < localVerts.length; index += 1) {
    const current = localVerts[index];
    const following = localVerts[(index + 1) % localVerts.length];
    shoelace += current.x * following.y - following.x * current.y;
  }
  const orderedVerts = shoelace < 0 ? [...localVerts].reverse() : localVerts;
  body.shapeName = options.shapeName ?? 'poly';
  const measured = polygonAreaAndCentroid(orderedVerts);
  body.localVerts = orderedVerts.map((vert) => ({
    x: vert.x - measured.centroid.x,
    y: vert.y - measured.centroid.y,
  }));
  body.x += measured.centroid.x * Math.cos(body.angle) - measured.centroid.y * Math.sin(body.angle);
  body.y += measured.centroid.x * Math.sin(body.angle) + measured.centroid.y * Math.cos(body.angle);
  body.area = measured.area;
  body.mass = body.isStatic ? Infinity : measured.area * body.material.density * 0.01;
  body.inertia = polygonInertia(body.localVerts, body.mass, measured.area);
  body.boundingRadius = Math.max(...body.localVerts.map((vert) => Math.hypot(vert.x, vert.y)));
  finishBody(body);
  return body;
}

function finishBody(body) {
  body.invMass = body.isStatic ? 0 : 1 / body.mass;
  body.invInertia = body.isStatic ? 0 : 1 / body.inertia;
  body.worldVerts = [];
  refreshWorldVerts(body);
}

export function refreshWorldVerts(body) {
  if (body.kind !== 'poly') {
    body.worldVerts = [];
    return body.worldVerts;
  }
  const cosValue = Math.cos(body.angle);
  const sinValue = Math.sin(body.angle);
  body.worldVerts = body.localVerts.map((vert) => ({
    x: body.x + vert.x * cosValue - vert.y * sinValue,
    y: body.y + vert.x * sinValue + vert.y * cosValue,
  }));
  return body.worldVerts;
}

export function createBox(x, y, width, height, materialName, options = {}) {
  const halfW = width / 2;
  const halfH = height / 2;
  const verts = [
    { x: -halfW, y: -halfH },
    { x: halfW, y: -halfH },
    { x: halfW, y: halfH },
    { x: -halfW, y: halfH },
  ];
  const body = createPolygon(x, y, verts, materialName, options);
  body.shapeName = options.shapeName ?? 'crate';
  body.width = width;
  body.height = height;
  return body;
}

export function createTriangle(x, y, width, height, materialName, options = {}) {
  const verts = [
    { x: -width / 2, y: height / 2 },
    { x: width / 2, y: height / 2 },
    { x: 0, y: -height / 2 },
  ];
  const body = createPolygon(x, y, verts, materialName, options);
  body.shapeName = 'triangle';
  body.width = width;
  body.height = height;
  return body;
}

export function bodySpeed(body) {
  return Math.hypot(body.vx, body.vy) + Math.abs(body.spin) * 12;
}
