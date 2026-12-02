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

/**
 * Coins arcing from a sale to the coin counter in the top bar. The counter
 * sits at screen point (640, 30); when a shot camera is active the coins
 * are drawn inside its transform, so the target is converted to world
 * coordinates first (zoom 1 leaves it untouched).
 */
export function spawnCoinFly(particles, x, y, camera = null) {
  let x1 = 640;
  let y1 = 30;
  if (camera && camera.zoom !== 1) {
    x1 = camera.px + (x1 - camera.px) / camera.zoom;
    y1 = camera.py + (y1 - camera.py) / camera.zoom;
  }
  for (let i = 0; i < 3; i += 1) {
    particles.push({
      kind: 'coin',
      x0: x + (i - 1) * 10,
      y0: y - i * 6,
      x1,
      y1,
      age: -i * 0.12,
      life: 0.8,
      size: 9,
    });
  }
}

/** Confetti for an order delivered or a season completed. */
export function spawnConfetti(particles, count = 40) {
  const colors = ['#ffd166', '#ff6b6b', '#8fd694', '#4cc9f0', '#ff8fab', '#c77dff'];
  for (let i = 0; i < count; i += 1) {
    particles.push({
      kind: 'confetti',
      x: (i * 173 + 41) % 1280,
      y: -20 - ((i * 97) % 120),
      vx: ((i % 5) - 2) * 12,
      vy: 55 + (i % 4) * 22,
      age: 0,
      life: 2.6,
      size: 6.5,
      color: colors[i % colors.length],
      rot: (i % 6) * 0.9,
      vr: ((i % 3) - 1) * 3,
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
    if (p.kind === 'coin') continue; // coins ride a fixed arc, aged only
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'drop') p.vy += 260 * dt;
    if (p.kind === 'leaf') p.vy += 160 * dt;
    if (p.kind === 'puff') p.vy += 40 * dt;
    if (p.kind === 'confetti') {
      p.vy += 30 * dt;
      p.rot += p.vr * dt;
    }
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
    } else if (p.kind === 'coin') {
      // Position rides the arc from the sale to the counter, by age alone.
      const f = Math.max(0, Math.min(1, p.age / p.life));
      const x = p.x0 + (p.x1 - p.x0) * f;
      const y = p.y0 + (p.y1 - p.y0) * f - Math.sin(f * Math.PI) * 60;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#e07b00';
      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(x, y, p.size - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}
