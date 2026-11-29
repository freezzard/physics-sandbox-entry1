// particles.js — lightweight visual particles for Tumbleworks.
// Particles never collide; they sell weight and impact: dust when things
// land, sparks and smoke when a bomb goes off, splashes of colour when a
// rubber ball bounces hard.

export function spawnDust(world, x, y, count, rng) {
  for (let index = 0; index < count; index += 1) {
    world.particles.push({
      x: x + rng.jitter(14),
      y,
      vx: rng.jitter(46),
      vy: -rng.range(8, 52),
      life: 0,
      maxLife: rng.range(22, 44),
      size: rng.range(2, 5.5),
      colour: 'rgba(196,178,150,ALPHA)',
      gravity: -12,
    });
  }
}

export function spawnBlast(world, x, y, rng) {
  const colours = ['rgba(255,166,66,ALPHA)', 'rgba(255,94,58,ALPHA)', 'rgba(120,120,120,ALPHA)', 'rgba(255,214,120,ALPHA)'];
  for (let index = 0; index < 46; index += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(40, 340);
    world.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: 0,
      maxLife: rng.range(20, 52),
      size: rng.range(2, 7),
      colour: colours[index % colours.length],
      gravity: 190,
    });
  }
}

export function spawnBouncePuff(world, x, y, colourCss, rng) {
  for (let index = 0; index < 5; index += 1) {
    world.particles.push({
      x: x + rng.jitter(8),
      y: y + rng.jitter(8),
      vx: rng.jitter(30),
      vy: rng.jitter(30),
      life: 0,
      maxLife: rng.range(12, 24),
      size: rng.range(1.6, 3.4),
      colour: colourCss,
      gravity: 0,
    });
  }
}

export function updateParticles(world, dt) {
  const survivors = [];
  for (const particle of world.particles) {
    particle.life += 1;
    particle.vy += particle.gravity * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    if (particle.life < particle.maxLife) {
      survivors.push(particle);
    }
  }
  world.particles = survivors.slice(-420);
}
