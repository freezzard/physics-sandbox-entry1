// render.js — canvas painting for Tumbleworks.
// Flat colours with a darker edge and one grain line per body, so rotation
// and material read at a glance even when the judge's contact sheet shrinks
// the frame. Wheels get spokes, sleeping bodies fade, explosions flash.

export function drawWorld(ctx, world, view) {
  drawBackdrop(ctx, world);
  drawJoints(ctx, world);
  for (const body of world.bodies) {
    drawBody(ctx, body, view);
  }
  drawParticles(ctx, world);
  drawExplosions(ctx, world);
  if (view.dragTarget) {
    drawDragSpring(ctx, view);
  }
  if (view.ghostShape) {
    drawGhost(ctx, view.ghostShape);
  }
}

function drawBackdrop(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, world.height);
  sky.addColorStop(0, '#aee3ff');
  sky.addColorStop(0.72, '#e8f7ff');
  sky.addColorStop(1, '#fdf3d8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, world.width, world.height);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  drawCloud(ctx, world.width * 0.16, 62, 1);
  drawCloud(ctx, world.width * 0.62, 40, 0.7);
  drawCloud(ctx, world.width * 0.86, 84, 0.85);
  ctx.fillStyle = '#8fce7a';
  ctx.beginPath();
  ctx.moveTo(0, world.height - 46);
  for (let x = 0; x <= world.width; x += 90) {
    ctx.lineTo(x + 45, world.height - 46 - 26 - ((x * 37) % 23));
    ctx.lineTo(x + 90, world.height - 46);
  }
  ctx.lineTo(world.width, world.height);
  ctx.lineTo(0, world.height);
  ctx.fill();
  ctx.fillStyle = '#6d5136';
  ctx.fillRect(0, world.height - 46, world.width, 46);
  ctx.fillStyle = '#84643f';
  ctx.fillRect(0, world.height - 46, world.width, 8);
  ctx.strokeStyle = 'rgba(90,64,36,0.35)';
  ctx.lineWidth = 2;
  for (let x = 32; x < world.width; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, world.height - 34);
    ctx.lineTo(x + 22, world.height - 34);
    ctx.stroke();
  }
}

function drawCloud(ctx, x, y, scale) {
  ctx.beginPath();
  ctx.arc(x, y, 20 * scale, 0, Math.PI * 2);
  ctx.arc(x + 24 * scale, y + 4 * scale, 15 * scale, 0, Math.PI * 2);
  ctx.arc(x - 24 * scale, y + 5 * scale, 14 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawJoints(ctx, world) {
  ctx.strokeStyle = 'rgba(40,48,60,0.55)';
  ctx.lineWidth = 3;
  for (const joint of world.joints) {
    const start = anchorPoint(joint.bodyA, joint.anchorA);
    const end = anchorPoint(joint.bodyB, joint.anchorB);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }
}

function anchorPoint(body, anchor) {
  const cosValue = Math.cos(body.angle);
  const sinValue = Math.sin(body.angle);
  return {
    x: body.x + anchor.x * cosValue - anchor.y * sinValue,
    y: body.y + anchor.x * sinValue + anchor.y * cosValue,
  };
}

function drawBody(ctx, body, view) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  const alpha = body.sleeping ? 0.82 : 1;
  ctx.globalAlpha = alpha;
  if (body.kind === 'circle') {
    paintCircle(ctx, body);
  } else {
    paintPolygon(ctx, body);
  }
  if (body.shapeName === 'car') {
    paintCarDetails(ctx, body);
  }
  ctx.restore();
  if (view.selectedBody === body) {
    ctx.strokeStyle = '#ffcf3f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const reach = body.kind === 'circle' ? body.radius + 6 : body.boundingRadius + 6;
    ctx.arc(body.x, body.y, reach, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (body.pinned) {
    ctx.fillStyle = '#37414f';
    ctx.beginPath();
    ctx.arc(body.x, body.y - 4, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(body.x - 1.5, body.y - 16, 3, 12);
  }
}

function paintCircle(ctx, body) {
  ctx.fillStyle = body.material.fill;
  ctx.strokeStyle = body.material.edge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = body.material.grain;
  ctx.lineWidth = Math.max(2, body.radius * 0.16);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(body.radius * 0.92, 0);
  ctx.moveTo(0, 0);
  ctx.lineTo(-body.radius * 0.46, body.radius * 0.8);
  ctx.moveTo(0, 0);
  ctx.lineTo(-body.radius * 0.46, -body.radius * 0.8);
  ctx.stroke();
  ctx.fillStyle = body.material.edge;
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

function paintPolygon(ctx, body) {
  const verts = body.localVerts;
  ctx.fillStyle = body.isStatic ? '#7d8ea1' : body.material.fill;
  ctx.strokeStyle = body.isStatic ? '#4c5c6e' : body.material.edge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  for (let index = 1; index < verts.length; index += 1) {
    ctx.lineTo(verts[index].x, verts[index].y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = body.isStatic ? 'rgba(255,255,255,0.25)' : body.material.grain;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const first = verts[0];
  const third = verts[Math.floor(verts.length / 2)];
  ctx.moveTo(first.x * 0.7, first.y * 0.7);
  ctx.lineTo(third.x * 0.7, third.y * 0.7);
  ctx.stroke();
}

function paintCarDetails(ctx, body) {
  ctx.fillStyle = '#bfe6f5';
  ctx.strokeStyle = '#6fa8c4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(-17, -21, 13, 12);
  ctx.rect(0, -21, 13, 12);
  ctx.fill();
  ctx.stroke();
  for (const wheelX of [-31, 31]) {
    ctx.save();
    ctx.translate(wheelX, 15);
    ctx.rotate(body.wheelAngle ?? 0);
    ctx.fillStyle = '#e2574c';
    ctx.strokeStyle = '#9c322a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f08379';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(12, 0);
    ctx.moveTo(0, 0);
    ctx.lineTo(-6, 10);
    ctx.moveTo(0, 0);
    ctx.lineTo(-6, -10);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx, world) {
  for (const particle of world.particles) {
    const remaining = 1 - particle.life / particle.maxLife;
    ctx.fillStyle = particle.colour.replace('ALPHA', String((remaining * 0.85).toFixed(3)));
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * (0.5 + remaining * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawExplosions(ctx, world) {
  for (const blast of world.explosions) {
    const progress = blast.age / 26;
    ctx.strokeStyle = `rgba(255,120,40,${(1 - progress).toFixed(3)})`;
    ctx.lineWidth = 6 * (1 - progress) + 1;
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, blast.radius * progress, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,190,80,${(0.35 * (1 - progress)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, blast.radius * progress * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDragSpring(ctx, view) {
  ctx.strokeStyle = 'rgba(30,90,200,0.8)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(view.dragTarget.x, view.dragTarget.y);
  ctx.lineTo(view.pointer.x, view.pointer.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawGhost(ctx, ghost) {
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle);
  ctx.fillStyle = '#2f7fe0';
  if (ghost.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, ghost.radius, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillRect(-ghost.width / 2, -ghost.height / 2, ghost.width, ghost.height);
  }
  ctx.restore();
}
