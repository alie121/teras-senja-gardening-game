// particles.js — water droplets, harvest pops, planting puffs.
// Small, short-lived, drawn in world space on the canvas. Every spawn is a
// plain object; update steps them with a fixed timestep, draw paints them.
// In shot mode the loop is frozen, so staged particles sit still mid-air.

export function createParticles() {
  return [];
}

/** Droplets arcing from the can's rose down onto a tile. */
export function spawnDroplets(particles, x, y, count = 14) {
  for (let i = 0; i < count; i += 1) {
    particles.push({
      kind: 'drop',
      x: x + (i % 5) * 4 - 8,
      y: y - 6 - Math.floor(i / 5) * 7,
      vx: 12 + (i % 3) * 8,
      vy: 30 + (i % 4) * 14,
      age: 0,
      life: 0.55,
      size: 2.5 + (i % 3),
    });
  }
}

/** Leafy pop + a rising "+n" when a crop is harvested. */
export function spawnHarvestPop(particles, x, y, color, text) {
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    particles.push({
      kind: 'leaf',
      x,
      y: y - 10,
      vx: Math.cos(angle) * 46,
      vy: Math.sin(angle) * 46 - 30,
      age: 0,
      life: 0.7,
      size: 4,
      color,
    });
  }
  particles.push({ kind: 'text', x, y: y - 34, vx: 0, vy: -26, age: 0, life: 0.9, size: 18, color: '#fff3c4', text });
}

/** A soft puff of soil when a seed goes in. */
export function spawnPlantPuff(particles, x, y) {
  for (let i = 0; i < 8; i += 1) {
    particles.push({
      kind: 'puff',
      x: x + (i - 4) * 4,
      y: y - 2,
      vx: (i - 4) * 8,
      vy: -18 - (i % 3) * 8,
      age: 0,
      life: 0.5,
      size: 3.5,
      color: '#a08050',
    });
  }
}

export function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'drop') p.vy += 260 * dt;
    if (p.kind === 'leaf') p.vy += 160 * dt;
    if (p.kind === 'puff') p.vy += 40 * dt;
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const alpha = 1 - p.age / p.life;
    if (p.kind === 'drop') {
      ctx.fillStyle = `rgba(120, 190, 255, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.6, p.size, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'leaf' || p.kind === 'puff') {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'text') {
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(60, 35, 12, 0.8)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    }
  }
}
