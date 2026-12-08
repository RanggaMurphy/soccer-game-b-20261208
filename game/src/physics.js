// Meridian Cup — physics.js
// Pure movement, collision and ball-boundary logic. No rendering, no AI,
// no match rules beyond "did the ball cross a line" — the match module
// decides what a crossing means (goal / corner / goal kick / throw-in).

import { FIELD, FIELD_CX, FIELD_CY, GOAL, BALL_R, PLAYER_R, TUNE, clamp } from './config.js';

// ---------------------------------------------------------------- helpers
export function makeBall(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    z: 0, vz: 0, // height above the pitch (px) — lofted shots rise and fall
    owner: null, // player object currently dribbling, or null
    lastTouch: 0, // team index (0 Falcons, 1 Vipers) that last touched it
    lastTouchPlayer: null,
    passTeam: -1, // team a pass/through ball is travelling to, else -1
    passTarget: null, // player the pass is aimed at
    passAge: 0,
    ignorePlayer: null, // kicker may not re-collect their own kick briefly
    ignoreT: 0,
    loose: 0, // seconds since the ball became free (for steal windows)
    trail: [], // recent {x, y, z} samples for the trail renderer
    spin: 0,
  };
}

export function makePlayer(team, idx, def, x, y) {
  return {
    team, idx,
    num: def.num,
    name: def.name,
    role: def.role,
    x, y,
    vx: 0, vy: 0,
    dir: team === 0 ? 0 : Math.PI, // facing angle; Falcons face right at kickoff
    stamina: 100,
    sprinting: false,
    speed: 0, // current speed magnitude, for animation + dribble feel
    homeX: x, homeY: y, // formation anchor (updated when sides swap)
    kickCooldown: 0,
    stealCooldown: 0,
    dive: 0, // keeper dive timer; >0 while diving
    diveX: 0, diveY: 0,
    diveTargetX: 0, diveTargetY: 0,
    targetX: x, targetY: y, // AI / human movement target
    hasBall: false,
    animPhase: Math.random() * Math.PI * 2,
  };
}

// ------------------------------------------------------- player movement
// Steer a player toward a velocity vector with acceleration and a speed cap.
export function steerPlayer(p, mx, my, maxSpeed, dt) {
  const wantX = mx * maxSpeed;
  const wantY = my * maxSpeed;
  p.vx += (wantX - p.vx) * Math.min(1, (TUNE.playerAccel / Math.max(1, maxSpeed)) * dt * 3.2);
  p.vy += (wantY - p.vy) * Math.min(1, (TUNE.playerAccel / Math.max(1, maxSpeed)) * dt * 3.2);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.speed = Math.hypot(p.vx, p.vy);
  if (p.speed > 12) p.dir = Math.atan2(p.vy, p.vx);
  p.animPhase += dt * (4 + p.speed * 0.045);
}

// Keep a player inside the pitch (plus a small margin for restarts).
export function clampPlayerToField(p, margin = 6) {
  p.x = clamp(p.x, FIELD.x - margin, FIELD.x + FIELD.w + margin);
  p.y = clamp(p.y, FIELD.y - margin, FIELD.y + FIELD.h + margin);
}

// Soft body collision: players push each other apart, no hard stops.
export function resolvePlayerCollisions(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.001 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      } else if (d <= 0.001) {
        a.x -= 1;
        b.x += 1;
      }
    }
  }
}

// ------------------------------------------------------------- ball step
// Advances the ball one tick. Returns an event object or null:
//   { type: 'goal', team }          ball crossed a goal line inside the mouth
//   { type: 'out', side, team }     ball left the pitch elsewhere; team is
//                                   the last-touch team (for corner/throw logic)
//   { type: 'post' }                ball bounced off a goal post
export function stepBall(ball, dt, events) {
  // Loose-ball timer.
  if (!ball.owner) ball.loose += dt;
  else ball.loose = 0;
  if (ball.ignoreT > 0) {
    ball.ignoreT -= dt;
    if (ball.ignoreT <= 0) ball.ignorePlayer = null;
  }
  if (ball.passTeam >= 0) ball.passAge += dt;

  if (ball.owner) {
    // Dribbling: the ball rides just ahead of its carrier.
    const o = ball.owner;
    const off = o.sprinting && o.speed > 235 ? TUNE.dribbleSprintOffset : TUNE.dribbleOffset;
    ball.x = o.x + Math.cos(o.dir) * off;
    ball.y = o.y + Math.sin(o.dir) * off;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.z = 0;
    ball.vz = 0;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    // Ground friction (exponential damping).
    const damp = Math.exp(-TUNE.ballFriction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    const sp = Math.hypot(ball.vx, ball.vy);
    if (sp > TUNE.ballMaxSpeed) {
      ball.vx = (ball.vx / sp) * TUNE.ballMaxSpeed;
      ball.vy = (ball.vy / sp) * TUNE.ballMaxSpeed;
    }
    // Height: gravity pulls a lofted ball back to the turf.
    if (ball.z > 0 || ball.vz !== 0) {
      ball.z += ball.vz * dt;
      ball.vz -= 950 * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 140 && events) events.push({ type: 'bounce' });
        ball.vz = 0;
      }
    }
    ball.spin += dt * sp * 0.02;
  }

  // Trail sampling (renderer consumes this).
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();

  if (ball.owner) return null;

  const goalTop = FIELD_CY - GOAL.width / 2;
  const goalBot = FIELD_CY + GOAL.width / 2;
  const leftX = FIELD.x;
  const rightX = FIELD.x + FIELD.w;

  // Goal posts are circles at the mouth corners; the ball bounces off them.
  const posts = [
    { x: leftX, y: goalTop }, { x: leftX, y: goalBot },
    { x: rightX, y: goalTop }, { x: rightX, y: goalBot },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.hypot(dx, dy);
    const min = BALL_R + GOAL.postR;
    if (d > 0.001 && d < min) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.82;
        ball.vy *= 0.82;
      }
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
      return { type: 'post' };
    }
  }

  // Goal line crossings (only count while the ball is low enough to be
  // "in" the goal — a high lob over the bar is not a goal).
  const inMouth = ball.y > goalTop + 2 && ball.y < goalBot - 2;
  if (ball.x < leftX - 4 && inMouth && ball.z < 46) return { type: 'goal', team: 1 };
  if (ball.x > rightX + 4 && inMouth && ball.z < 46) return { type: 'goal', team: 0 };
  if (ball.x < leftX - GOAL.depth - 6 && !inMouth) return { type: 'out', side: 'left' };
  if (ball.x > rightX + GOAL.depth + 6 && !inMouth) return { type: 'out', side: 'right' };
  // A ball that sails over the bar but inside the mouth still goes out
  // behind the goal once it is clearly past the line.
  if (ball.x < leftX - GOAL.depth - 6 && inMouth) return { type: 'out', side: 'left' };
  if (ball.x > rightX + GOAL.depth + 6 && inMouth) return { type: 'out', side: 'right' };
  if (ball.y < FIELD.y - 4) return { type: 'out', side: 'top' };
  if (ball.y > FIELD.y + FIELD.h + 4) return { type: 'out', side: 'bottom' };
  return null;
}

// ------------------------------------------------------- ball possession
// Can `p` take a loose ball? Keepers may only catch inside their own box;
// outfield players need the ball low and close.
export function canCollect(p, ball, ownGoalX) {
  if (ball.owner) return false;
  if (ball.z > 26) return false;
  const d = Math.hypot(ball.x - p.x, ball.y - p.y);
  if (p.role === 'GK') {
    const inOwnBox = ownGoalX < FIELD_CX
      ? ball.x < FIELD.x + 165
      : ball.x > FIELD.x + FIELD.w - 165;
    if (inOwnBox && d < TUNE.keeperCatchRadius + 6) return true;
  }
  return d < PLAYER_R + BALL_R + 5;
}

// Steal: a defender touching a carrier's ball wins it (with a cooldown so
// it is not a coin-flip every frame).
export function trySteal(defender, ball, dt) {
  if (!ball.owner || ball.owner.team === defender.team) return false;
  if (defender.stealCooldown > 0) return false;
  if (ball.z > 10) return false;
  const d = Math.hypot(ball.x - defender.x, ball.y - defender.y);
  if (d > TUNE.tackleRadius + 4) return false;
  defender.stealCooldown = TUNE.stealCooldown;
  // Carriers sprinting with the ball loose ahead of them are easier to rob.
  const carrier = ball.owner;
  const chance = (carrier.sprinting ? 0.85 : 0.55) * dt * 8;
  if (Math.random() < Math.min(0.9, chance)) {
    ball.owner.hasBall = false;
    ball.owner = defender;
    defender.hasBall = true;
    ball.lastTouch = defender.team;
    ball.lastTouchPlayer = defender;
    ball.passTeam = -1;
    ball.passTarget = null;
    ball.vx = defender.vx;
    ball.vy = defender.vy;
    return true;
  }
  return false;
}

// Launch the ball from a player: used by passes, through balls and shots.
export function kickBall(ball, from, angle, speed, loft = 0) {
  if (ball.owner) {
    ball.owner.hasBall = false;
    ball.owner = null;
  }
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = loft;
  ball.lastTouch = from.team;
  ball.lastTouchPlayer = from;
  ball.passTeam = -1;
  ball.passTarget = null;
  ball.passAge = 0;
  ball.loose = 0;
  ball.ignorePlayer = from;
  ball.ignoreT = 0.4;
  from.kickCooldown = 0.25;
}
