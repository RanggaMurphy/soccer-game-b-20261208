// Meridian Cup — particles.js
// Juice: grass kicked up by hard kicks, sprint dust, ball trail, goal
// confetti, and the crowd — a ring of little supporters around the stands
// who sway, wave and jump when their side scores.

import { VIEW_W, VIEW_H, FIELD, FIELD_CX, FIELD_CY, GOAL, mulberry32, clamp } from './config.js';

const CONFETTI_COLORS = ['#ffc53d', '#2f7bff', '#e63946', '#37d67a', '#ffffff', '#ff8ad8'];

export class Particles {
  constructor(seed = 20261208) {
    this.parts = []; // {x,y,vx,vy,life,maxLife,size,color,grav,shape}
    this.crowd = [];
    this.excite = 0; // 0..1 crowd excitement (jumping)
    this.exciteTeam = 0;
    const rand = mulberry32(seed);
    // Build the crowd: dots filling the stands ring around the pitch,
    // skipping the central camera gantry gap at the top middle.
    const palette = ['#ffd9a0', '#ffb3a0', '#a0c8ff', '#d8b4fe', '#a0ffd0', '#fff3b0', '#f2f2f2'];
    const ring = (x0, y0, x1, y1, n) => {
      for (let i = 0; i < n; i++) {
        const x = x0 + rand() * (x1 - x0);
        const y = y0 + rand() * (y1 - y0);
        if (Math.abs(x - VIEW_W / 2) < 90 && y < 60) continue; // gantry gap
        this.crowd.push({
          x, y,
          baseY: y,
          color: palette[Math.floor(rand() * palette.length)],
          phase: rand() * Math.PI * 2,
          speed: 1.2 + rand() * 1.6,
          amp: 1.5 + rand() * 2.5,
          jump: 0,
        });
      }
    };
    ring(18, 30, VIEW_W - 18, FIELD.y - 26, 300); // top stand
    ring(18, FIELD.y + FIELD.h + 26, VIEW_W - 18, VIEW_H - 26, 300); // bottom stand
    ring(14, FIELD.y - 10, FIELD.x - 22, FIELD.y + FIELD.h + 10, 110); // left stand
    ring(FIELD.x + FIELD.w + 22, FIELD.y - 10, VIEW_W - 14, FIELD.y + FIELD.h + 10, 110); // right stand
  }

  _add(p) {
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
    this.parts.push(p);
  }

  grass(x, y, power = 0.5, dir = 0) {
    const n = 6 + Math.floor(power * 14);
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * 2.2 + Math.PI;
      const sp = 40 + Math.random() * 160 * (0.4 + power);
      this._add({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: 0, maxLife: 0.5 + Math.random() * 0.5,
        size: 2 + Math.random() * 3,
        color: Math.random() < 0.7 ? '#7ed957' : '#4c9a3f',
        grav: 320, shape: 'rect', rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 12,
      });
    }
  }

  dust(x, y) {
    this._add({
      x, y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 20,
      life: 0, maxLife: 0.45, size: 4 + Math.random() * 4,
      color: 'rgba(220,230,200,0.35)', grav: -20, shape: 'circle', rot: 0, vr: 0,
    });
  }

  confetti(x, y, n = 160) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = 180 + Math.random() * 420;
      this._add({
        x: x + (Math.random() - 0.5) * 260,
        y: y + (Math.random() - 0.5) * 60,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, maxLife: 1.6 + Math.random() * 1.4,
        size: 3 + Math.random() * 4,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        grav: 260, shape: 'rect', rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 14,
      });
    }
  }

  burst(x, y, color, n = 18) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 200;
      this._add({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, maxLife: 0.4 + Math.random() * 0.4,
        size: 2 + Math.random() * 3, color, grav: 120, shape: 'circle', rot: 0, vr: 0,
      });
    }
  }

  cheer(team) {
    this.excite = 1;
    this.exciteTeam = team;
  }

  update(dt, time) {
    this.excite = Math.max(0, this.excite - dt * 0.45);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.parts.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.vx *= Math.exp(-1.2 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    for (const c of this.crowd) {
      const wave = Math.sin(time * c.speed + c.phase) * c.amp;
      const jump = this.excite > 0
        ? Math.abs(Math.sin(time * 9 + c.phase * 3)) * 14 * this.excite
        : 0;
      c.jump = wave - jump;
    }
  }

  drawCrowd(ctx) {
    for (const c of this.crowd) {
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.baseY + c.jump, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  draw(ctx) {
    for (const p of this.parts) {
      const t = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, Math.min(1, t * 1.4));
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * t + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Ball trail: fading white/green ghosts behind a fast ball.
  drawTrail(ctx, ball) {
    const n = ball.trail.length;
    for (let i = 0; i < n; i++) {
      const s = ball.trail[i];
      const t = i / n;
      ctx.globalAlpha = t * 0.35;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y - (s.z || 0) * 0.6, 2 + t * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// A small helper so render.js can draw the goal net without owning geometry.
export function netLines() {
  // Returns vertical/horizontal mesh line positions inside each goal mouth.
  const lines = [];
  const top = FIELD_CY - GOAL.width / 2;
  for (let i = 1; i < 8; i++) lines.push({ y: top + (GOAL.width / 8) * i });
  for (let i = 1; i < 4; i++) lines.push({ d: (GOAL.depth / 4) * i });
  return lines;
}
