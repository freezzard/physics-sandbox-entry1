// rng.js — deterministic seeded random numbers for Tumbleworks.
// One generator per world so a staged screenshot scene replays exactly the
// same way on every load: mulberry32 with a seed mixed from the scene name.

export function hashSeedText(seedText) {
  let hashValue = 2166136261;
  for (let index = 0; index < seedText.length; index += 1) {
    hashValue ^= seedText.charCodeAt(index);
    hashValue = Math.imul(hashValue, 16777619);
  }
  return hashValue >>> 0;
}

export function createRng(seedText) {
  let state = hashSeedText(String(seedText)) || 987654321;
  const nextFloat = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const rngApi = {
    nextFloat,
    range(minimum, maximum) {
      return minimum + (maximum - minimum) * nextFloat();
    },
    pick(options) {
      const chosenIndex = Math.floor(nextFloat() * options.length) % options.length;
      return options[chosenIndex];
    },
    jitter(amount) {
      return (nextFloat() * 2 - 1) * amount;
    },
  };
  return rngApi;
}
