// materials.js — the four build materials of Tumbleworks.
// A material fixes density (so mass), grip (friction), bounce (restitution)
// and the painted look, so a steel ball and a rubber ball of the same size
// behave visibly differently in the same pile.

export const MATERIAL_ORDER = ['wood', 'steel', 'rubber', 'ice'];

export const MATERIALS = {
  wood: {
    label: 'Wood',
    density: 0.9,
    friction: 0.62,
    restitution: 0.18,
    fill: '#c98d4e',
    edge: '#8a5a24',
    grain: '#a06a2e',
  },
  steel: {
    label: 'Steel',
    density: 3.4,
    friction: 0.34,
    restitution: 0.42,
    fill: '#9fb2c3',
    edge: '#5d7185',
    grain: '#c7d5e2',
  },
  rubber: {
    label: 'Rubber',
    density: 1.15,
    friction: 0.92,
    restitution: 0.86,
    fill: '#e2574c',
    edge: '#9c322a',
    grain: '#f08379',
  },
  ice: {
    label: 'Ice',
    density: 0.8,
    friction: 0.05,
    restitution: 0.3,
    fill: '#bfe6f5',
    edge: '#6fa8c4',
    grain: '#e8f8ff',
  },
};

export function pairFriction(materialA, materialB) {
  return Math.sqrt(materialA.friction * materialB.friction);
}

export function pairRestitution(materialA, materialB) {
  return Math.max(materialA.restitution, materialB.restitution);
}
