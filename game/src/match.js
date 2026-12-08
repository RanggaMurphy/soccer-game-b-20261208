// Meridian Cup — match.js
// The match: state machine (title / countdown / play / goal / halftime /
// fulltime / pause), clock, score, stats, restarts, human controls and the
// pass / shoot / through-ball actions. AI movement lives in ai.js, ball
// physics in physics.js — this module wires them together.

import {
  FIELD, FIELD_CX, FIELD_CY, GOAL, HALF_SECONDS, MATCH_SECONDS,
  GOAL_CELEBRATION, COUNTDOWN_SECONDS, TEAMS, SQUADS, FORMATION, TUNE,
  TICKER_LINES, clamp, dist,
} from './config.js';
import { makeBall, makePlayer, steerPlayer, clampPlayerToField, resolvePlayerCollisions, stepBall, canCollect, trySteal, kickBall } from './physics.js';
import { updateAI, pickPassTarget, pickThroughTarget, moveToward } from './ai.js';

export class Match {
  constructor(audio, particles) {
    this.audio = audio;
    this.particles = particles;
    this.humanTeam = 0; // Falcons are the human team
    this.frozen = false; // staging screenshots freeze simulation
    this.resetMatch();
    this.mode = 'title';
  }

  // ------------------------------------------------------------ setup
  resetMatch() {
    this.score = [0, 0];
    this.clock = 0; // real seconds of match time, 0..180
    this.half = 1;
    this.stats = {
      shots: [0, 0],
      passesAtt: [0, 0],
      passesMade: [0, 0],
      possession: [0, 0], // seconds
    };
    this.players = [];
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < 5; i++) {
        const p = makePlayer(t, i, SQUADS[t][i], FIELD_CX, FIELD_CY);
        this.players.push(p);
      }
    }
    this.ball = makeBall(FIELD_CX, FIELD_CY);
    this.selectedPlayer = this.players[4]; // Falcons No. 9 at kickoff
    this.mode = 'title';
    this.countdownT = 0;
    this.goalTimer = 0;
    this.freezeT = 0;
    this.restartInfo = null;
    this.banner = null;
    this.scorer = null;
    this.shotCharge = 0;
    this.charging = false;
    this.autoSwitchT = 0;
    this.tickerText = 'Welcome to the Meridian Bowl under the lights...';
    this.tickerT = 5;
    this.tickerIdx = 0;
    this.pendingPass = null;
    this.cam = { x: FIELD_CX, y: FIELD_CY, zoom: 1, shake: 0 };
    this.kickoffTeam = 0;
    this.placeFormation(1, 0);
  }

  attackDir(team) {
    // Falcons attack right in half 1, left in half 2. Vipers opposite.
    const falconsDir = this.half === 1 ? 1 : -1;
    return team === 0 ? falconsDir : -falconsDir;
  }

  formationSpot(team, idx) {
    const f = FORMATION[idx];
    const dir = this.attackDir(team);
    const x = dir > 0
      ? FIELD.x + f.u * FIELD.w
      : FIELD.x + (1 - f.u) * FIELD.w;
    return { x, y: FIELD.y + f.v * FIELD.h };
  }

  placeFormation(half, kickoffTeam) {
    this.half = half;
    this.kickoffTeam = kickoffTeam;
    for (const p of this.players) {
      const s = this.formationSpot(p.team, p.idx);
      p.x = s.x;
      p.y = s.y;
      p.homeX = s.x;
      p.homeY = s.y;
      p.vx = 0;
      p.vy = 0;
      p.dir = this.attackDir(p.team) > 0 ? 0 : Math.PI;
      p.stamina = 100;
      p.dive = 0;
      p.kickCooldown = 0;
      p.stealCooldown = 0;
      p.hasBall = false;
    }
    // Kickoff taker: the midfield No. 8 stands on the centre spot.
    const taker = this.players.find((p) => p.team === kickoffTeam && p.role === 'MF');
    taker.x = FIELD_CX - this.attackDir(kickoffTeam) * 14;
    taker.y = FIELD_CY;
    const fw = this.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    fw.x = FIELD_CX - this.attackDir(kickoffTeam) * 70;
    fw.y = FIELD_CY;
    // The other team's midfielder must wait outside the centre circle.
    const oppMf = this.players.find((p) => p.team !== kickoffTeam && p.role === 'MF');
    oppMf.x = FIELD_CX - this.attackDir(oppMf.team) * 125;
    oppMf.y = FIELD_CY;
    this.ball = makeBall(FIELD_CX, FIELD_CY);
    this.ball.owner = taker;
    taker.hasBall = true;
    this.ball.lastTouch = kickoffTeam;
    this.ball.lastTouchPlayer = taker;
    this.pendingPass = null;
    if (kickoffTeam === this.humanTeam) this.selectedPlayer = taker;
    else this.selectedPlayer = this.players.find((p) => p.team === 0 && p.role === 'FW');
  }

  startMatch() {
    this.resetMatch();
    this.kickoff(1, 0);
    this.audio.playClick();
  }

  kickoff(half, team) {
    this.placeFormation(half, team);
    this.mode = 'countdown';
    this.countdownT = COUNTDOWN_SECONDS;
    this.banner = null;
  }

  // ------------------------------------------------------------ actions
  get actions() {
    return {
      pass: (from, target) => this.doPass(from, target),
      through: (from, target) => this.doThrough(from, target),
      shoot: (from, power) => this.doShoot(from, power),
    };
  }

  doPass(from, target) {
    if (this.ball.owner !== from || from.kickCooldown > 0) return false;
    const mate = target || pickPassTarget(this, from, 0.6);
    if (!mate) return false;
    // Lead the receiver: aim where they will be, not where they are.
    const leadX = mate.x + mate.vx * 0.35 + this.attackDir(from.team) * 12;
    const leadY = mate.y + mate.vy * 0.35;
    const ang = Math.atan2(leadY - from.y, leadX - from.x);
    kickBall(this.ball, from, ang, TUNE.passSpeed, 0);
    this.ball.passTeam = from.team;
    this.ball.passTarget = mate;
    this.ball.passAge = 0;
    this.stats.passesAtt[from.team] += 1;
    this.pendingPass = { target: mate, team: from.team, t: 0 };
    if (from.team === this.humanTeam) this.selectedPlayer = mate; // control the receiver
    this.audio.playPass();
    return true;
  }

  doThrough(from, target) {
    if (this.ball.owner !== from || from.kickCooldown > 0) return false;
    const runner = target || pickThroughTarget(this, from);
    if (!runner) return false;
    const dir = this.attackDir(from.team);
    const leadX = clamp(runner.x + dir * 150 + runner.vx * 0.4, FIELD.x + 30, FIELD.x + FIELD.w - 30);
    const leadY = clamp(runner.y + runner.vy * 0.4, FIELD.y + 30, FIELD.y + FIELD.h - 30);
    const ang = Math.atan2(leadY - from.y, leadX - from.x);
    kickBall(this.ball, from, ang, TUNE.throughSpeed, 0);
    this.ball.passTeam = from.team;
    this.ball.passTarget = runner;
    this.ball.passAge = 0;
    this.stats.passesAtt[from.team] += 1;
    this.pendingPass = { target: runner, team: from.team, t: 0 };
    if (from.team === this.humanTeam) this.selectedPlayer = runner; // control the runner
    this.particles.grass(from.x, from.y, 0.4, ang);
    this.audio.playPass();
    return true;
  }

  doShoot(from, power, aimX, aimY) {
    if (this.ball.owner !== from || from.kickCooldown > 0) return false;
    const p = clamp(power, 0.25, 1);
    const gc = this.opponentGoal(from.team);
    let tx = gc.x;
    let ty = gc.y;
    if (aimX !== undefined && aimY !== undefined) {
      tx = aimX;
      ty = aimY;
    } else {
      // Aim inside the far post, away from the keeper's likely position.
      const keeper = this.players.find((q) => q.team !== from.team && q.role === 'GK');
      const farPost = keeper && keeper.y > FIELD_CY
        ? FIELD_CY - GOAL.width / 2 + 26
        : FIELD_CY + GOAL.width / 2 - 26;
      ty = clamp(gc.y + (farPost - gc.y) * 0.8 + (Math.random() - 0.5) * 30,
        FIELD_CY - GOAL.width / 2 + 14, FIELD_CY + GOAL.width / 2 - 14);
    }
    const ang = Math.atan2(ty - from.y, tx - from.x);
    const speed = TUNE.shotBase + (TUNE.shotMax - TUNE.shotBase) * p;
    const loft = TUNE.shotLoft * p * p;
    kickBall(this.ball, from, ang, speed, loft);
    this.stats.shots[from.team] += 1;
    this.pendingPass = null;
    this.audio.playKick(p);
    this.particles.grass(from.x, from.y, p, ang);
    if (p > 0.75) this.pushTicker(`${TEAMS[from.team].short} lets fly — a fierce strike!`);
    return true;
  }

  opponentGoal(team) {
    const dir = this.attackDir(team);
    return { x: dir > 0 ? FIELD.x + FIELD.w : FIELD.x, y: FIELD_CY };
  }

  ownGoal(team) {
    const dir = this.attackDir(team);
    return { x: dir > 0 ? FIELD.x : FIELD.x + FIELD.w, y: FIELD_CY };
  }

  switchPlayer() {
    // Cycle to the next outfield team-mate (keepers included on full cycle),
    // preferring the one nearest the ball.
    const mates = this.players.filter((p) => p.team === this.humanTeam);
    mates.sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
    const cur = mates.indexOf(this.selectedPlayer);
    this.selectedPlayer = mates[(cur + 1) % mates.length];
    this.audio.playClick();
  }

  selectNearestToBall() {
    let best = null;
    let bd = Infinity;
    for (const p of this.players) {
      if (p.team !== this.humanTeam || p.role === 'GK') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best && best !== this.selectedPlayer) this.selectedPlayer = best;
  }

  // ------------------------------------------------------------ goals
  goalScored(team, scorer) {
    this.score[team] += 1;
    this.scorer = scorer || this.players.find((p) => p.team === team && p.role === 'FW');
    const name = this.scorer ? `No. ${this.scorer.num} ${this.scorer.name}` : TEAMS[team].name;
    this.banner = {
      text: 'GOAL!',
      sub: `${name} scores for ${TEAMS[team].name}`,
      t: 0,
      dur: GOAL_CELEBRATION,
    };
    this.goalTimer = GOAL_CELEBRATION;
    this.mode = 'goal';
    this.cam.zoom = 1.07;
    this.cam.shake = 9;
    const gc = this.opponentGoal(team);
    this.particles.confetti(gc.x, FIELD_CY, 170);
    this.particles.cheer(team);
    this.audio.playCheer();
    this.audio.playWhistle('goal');
    this.pushTicker(`GOAL! ${name} finds the net for ${TEAMS[team].name}!`);
  }

  // ------------------------------------------------------------ restarts
  handleOut(ev) {
    const ball = this.ball;
    const last = ball.lastTouch;
    const exitX = ball.x;
    const exitY = ball.y;
    if (ev.side === 'top' || ev.side === 'bottom') {
      // Throw-in for the team that did NOT touch it last.
      const team = 1 - last;
      const y = ev.side === 'top' ? FIELD.y : FIELD.y + FIELD.h;
      const x = clamp(exitX, FIELD.x + 40, FIELD.x + FIELD.w - 40);
      this.restartWithOwner(team, x, y, 'throw-in', 'Throw-in');
      this.pushTicker(`${TEAMS[team].short} throw-in...`);
    } else {
      // Behind the goal line: corner if the attackers touched it last,
      // goal kick if the defenders did.
      const goalAtLeft = ev.side === 'left';
      const attackingTeam = this.attackDir(0) > 0
        ? (goalAtLeft ? 1 : 0)
        : (goalAtLeft ? 0 : 1);
      // (attackDir(0)>0 means Falcons attack right, so the left goal is
      // defended by Falcons and attacked by Vipers.)
      const defendedBy = 1 - attackingTeam;
      if (last === attackingTeam) {
        // Corner for the attackers.
        const y = exitY < FIELD_CY ? FIELD.y + 14 : FIELD.y + FIELD.h - 14;
        const x = goalAtLeft ? FIELD.x + 14 : FIELD.x + FIELD.w - 14;
        this.restartWithOwner(attackingTeam, x, y, 'corner', 'Corner!');
        this.pushTicker(`Corner for ${TEAMS[attackingTeam].name}...`);
      } else {
        // Goal kick for the defenders; the keeper takes it.
        const gx = goalAtLeft ? FIELD.x + 120 : FIELD.x + FIELD.w - 120;
        this.restartWithOwner(defendedBy, gx, FIELD_CY, 'goal-kick', 'Goal kick', true);
        this.pushTicker(`Goal kick for ${TEAMS[defendedBy].name}...`);
      }
    }
  }

  restartWithOwner(team, x, y, kind, label, keeperTakes = false) {
    const ball = this.ball;
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
    ball.x = x; ball.y = y;
    ball.owner = null;
    ball.passTeam = -1;
    ball.passTarget = null;
    this.pendingPass = null;
    let taker;
    if (keeperTakes) {
      taker = this.players.find((p) => p.team === team && p.role === 'GK');
    } else {
      let bd = Infinity;
      for (const p of this.players) {
        if (p.team !== team || p.role === 'GK') continue;
        const d = dist(p.x, p.y, x, y);
        if (d < bd) { bd = d; taker = p; }
      }
    }
    if (taker) {
      taker.x = clamp(x + (x < FIELD_CX ? 26 : -26), FIELD.x + 10, FIELD.x + FIELD.w - 10);
      taker.y = clamp(y, FIELD.y + 10, FIELD.y + FIELD.h - 10);
      taker.vx = 0; taker.vy = 0;
      ball.owner = taker;
      taker.hasBall = true;
      ball.lastTouch = team;
      ball.lastTouchPlayer = taker;
      if (team === this.humanTeam) this.selectedPlayer = taker;
    }
    this.restartInfo = { kind, label };
    this.freezeT = 0.8;
  }

  // ------------------------------------------------------------ clock
  clockDisplay() {
    const mapped = this.half === 1
      ? (this.clock / HALF_SECONDS) * 45
      : 45 + ((this.clock - HALF_SECONDS) / HALF_SECONDS) * 45;
    const mm = Math.floor(mapped);
    const ss = Math.floor((mapped - mm) * 60);
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  pushTicker(text) {
    this.tickerText = text;
    this.tickerT = 4.5;
  }

  // ------------------------------------------------------------ update
  update(dt, input) {
    // Camera always eases toward the ball; shake + zoom decay.
    const camTx = clamp(this.ball.x, FIELD_CX - 110, FIELD_CX + 110);
    const camTy = clamp(this.ball.y, FIELD_CY - 70, FIELD_CY + 70);
    this.cam.x += (camTx - this.cam.x) * Math.min(1, dt * 3.2);
    this.cam.y += (camTy - this.cam.y) * Math.min(1, dt * 3.2);
    this.cam.zoom += (1 - this.cam.zoom) * Math.min(1, dt * 1.4);
    this.cam.shake = Math.max(0, this.cam.shake - dt * 14);
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }
    if (this.tickerT > 0) {
      this.tickerT -= dt;
      if (this.tickerT <= 0) {
        this.tickerText = TICKER_LINES[this.tickerIdx % TICKER_LINES.length];
        this.tickerIdx += 1;
        this.tickerT = 5;
      }
    }
    if (this.freezeT > 0) this.freezeT -= dt;

    const clicks = input.takeClicks();
    const clickAt = (x, y, w, h) => clicks.some((c) => c.x >= x && c.x <= x + w && c.y >= y && c.y <= y + h);

    if (this.mode === 'title') {
      if (input.wasPressed('Enter') || input.wasPressed('Space') || clicks.length > 0) {
        this.startMatch();
      }
      return;
    }
    if (this.mode === 'countdown') {
      this.countdownT -= dt;
      if (this.countdownT <= 0) {
        this.mode = 'play';
        this.audio.playWhistle('kickoff');
        this.pushTicker(this.half === 1 ? 'We are underway at the Meridian Bowl!' : 'Second half underway — Falcons switch ends!');
      }
      return;
    }
    if (this.mode === 'halftime') {
      if (input.wasPressed('Enter') || input.wasPressed('Space') || clickAt(490, 520, 300, 64)) {
        this.kickoff(2, 1);
      }
      return;
    }
    if (this.mode === 'fulltime') {
      if (input.wasPressed('Enter') || input.wasPressed('Space') || clickAt(490, 640, 300, 64)) {
        this.startMatch();
      }
      return;
    }
    if (this.mode === 'pause') {
      if (input.wasPressed('KeyP') || input.wasPressed('Escape') || input.wasPressed('Enter')) {
        this.mode = 'play';
      }
      return;
    }
    if (this.mode === 'goal') {
      // Ball trickles into the net; everyone else holds their celebration.
      const evs = [];
      const ev = stepBall(this.ball, dt, evs);
      void ev;
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) {
        if (this.clock >= MATCH_SECONDS) this.finishMatch();
        else if (this.clock >= HALF_SECONDS && this.half === 1) this.startHalftime();
        else this.kickoff(this.half, 1 - this.lastScoringTeam());
      }
      return;
    }
    if (this.mode !== 'play') return;

    // ---- play ----
    if (input.wasPressed('KeyM')) this.audio.toggleMute();
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      this.mode = 'pause';
      return;
    }
    this.clock += dt;
    this.autoSwitchT = Math.max(0, this.autoSwitchT - dt);
    // Cooldowns tick for every player, including the human-controlled one.
    for (const p of this.players) {
      p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      p.stealCooldown = Math.max(0, p.stealCooldown - dt);
    }

    // Possession clock.
    const possTeam = this.ball.owner ? this.ball.owner.team : this.ball.lastTouch;
    this.stats.possession[possTeam] += dt;

    const sel = this.selectedPlayer;
    const frozen = this.freezeT > 0;

    // ---- human control ----
    if (!frozen) {
      const axis = input.moveAxis();
      const wantSprint = input.sprinting && (axis.x !== 0 || axis.y !== 0) && sel.stamina > 1;
      sel.sprinting = wantSprint;
      if (wantSprint) sel.stamina = Math.max(0, sel.stamina - TUNE.staminaDrain * dt);
      else sel.stamina = Math.min(100, sel.stamina + TUNE.staminaRegen * dt);
      const speed = wantSprint ? TUNE.playerSprint : TUNE.playerWalk;
      steerPlayer(sel, axis.x, axis.y, speed, dt);
      clampPlayerToField(sel);
      if (sel.speed > 200 && Math.random() < dt * 6) {
        this.particles.dust(sel.x, sel.y + 10);
      }
      // Auto-switch while defending: jump to the team-mate nearest the ball.
      if (this.ball.owner && this.ball.owner.team !== this.humanTeam && this.autoSwitchT <= 0) {
        let best = null;
        let bd = Infinity;
        for (const p of this.players) {
          if (p.team !== this.humanTeam || p.role === 'GK') continue;
          const d = dist(p.x, p.y, this.ball.x, this.ball.y);
          if (d < bd) { bd = d; best = p; }
        }
        if (best && best !== sel && bd < 150 && dist(sel.x, sel.y, this.ball.x, this.ball.y) > 230) {
          this.selectedPlayer = best;
          this.autoSwitchT = 0.9;
        }
      }
      // Switch player.
      if (input.wasPressed('Tab') || input.wasPressed('KeyQ')) this.switchPlayer();
      // Pass / through ball.
      if (this.ball.owner === sel) {
        if (input.wasPressed('KeyX') || input.wasPressed('KeyJ')) this.doPass(sel);
        if (input.wasPressed('KeyC') || input.wasPressed('KeyL')) this.doThrough(sel);
        // Shot charging on Space / K, fired on release.
        if (input.shooting) {
          this.charging = true;
          this.shotCharge = Math.min(1, this.shotCharge + dt / 0.9);
        } else if (this.charging) {
          this.charging = false;
          this.doShoot(sel, 0.35 + 0.65 * this.shotCharge);
          this.shotCharge = 0;
        }
        // Mouse: release a held click to shoot toward that point.
        if (clicks.length > 0) {
          const c = clicks[clicks.length - 1];
          const d = dist(c.x, c.y, this.ball.x, this.ball.y);
          if (d > 24) {
            const power = clamp(0.45 + d / 1400, 0.45, 1);
            this.doShoot(sel, power, c.x, c.y);
            this.charging = false;
            this.shotCharge = 0;
          }
        }
      } else {
        this.charging = false;
        this.shotCharge = 0;
      }
    }

    // ---- AI (everyone except the selected human player) ----
    if (!frozen) updateAI(this, dt);

    // ---- ball ----
    const events = [];
    const ev = stepBall(this.ball, dt, events);
    for (const e of events) {
      if (e.type === 'bounce') this.audio.playBounce();
    }
    if (ev && ev.type === 'post') {
      this.audio.playBounce();
      this.particles.burst(this.ball.x, this.ball.y, '#ffffff', 10);
    }
    if (ev && ev.type === 'goal') {
      this.goalScored(ev.team, this.ball.lastTouchPlayer);
      return;
    }
    if (ev && ev.type === 'out') {
      this.handleOut(ev);
      return;
    }

    // ---- collection / steals ----
    if (!this.ball.owner) {
      for (const p of this.players) {
        if (this.ball.ignorePlayer === p) continue; // kicker's own brief no-touch window
        const ownX = this.ownGoal(p.team).x;
        if (canCollect(p, this.ball, ownX)) {
          this.ball.owner = p;
          p.hasBall = true;
          this.ball.lastTouch = p.team;
          this.ball.lastTouchPlayer = p;
          if (this.pendingPass && this.pendingPass.target === p) {
            this.stats.passesMade[p.team] += 1;
          }
          this.pendingPass = null;
          this.ball.passTeam = -1;
          this.ball.passTarget = null;
          if (p.team === this.humanTeam) this.selectedPlayer = p;
          break;
        }
      }
      if (this.pendingPass) {
        this.pendingPass.t += dt;
        if (this.pendingPass.t > 2.2) this.pendingPass = null;
      }
    } else {
      for (const p of this.players) {
        if (p.team !== this.ball.owner.team) {
          if (trySteal(p, this.ball, dt)) {
            this.pendingPass = null;
            if (p.team === this.humanTeam) this.selectedPlayer = p;
            this.pushTicker(`${p.name} wins it back for ${TEAMS[p.team].short}!`);
            break;
          }
        }
      }
    }

    resolvePlayerCollisions(this.players);
    for (const p of this.players) clampPlayerToField(p);

    // ---- period end ----
    if (this.clock >= MATCH_SECONDS) {
      // Let a goal in the final seconds celebrate first.
      this.finishMatch();
    } else if (this.clock >= HALF_SECONDS && this.half === 1) {
      this.startHalftime();
    }
  }

  lastScoringTeam() {
    // Team that just scored is the one whose goal banner is showing; the
    // conceding team kicks off. Derive from the score delta is fragile, so
    // track it via the scorer.
    return this.scorer ? this.scorer.team : 0;
  }

  startHalftime() {
    this.mode = 'halftime';
    this.audio.playWhistle('half');
    this.pushTicker('Half-time at the Meridian Bowl.');
  }

  finishMatch() {
    this.mode = 'fulltime';
    this.audio.playWhistle('full');
    const [a, b] = this.score;
    if (a > b) this.pushTicker('Full-time: Falcons take the Meridian Cup night!');
    else if (b > a) this.pushTicker('Full-time: Vipers stun the Meridian Bowl!');
    else this.pushTicker('Full-time: honours even under the lights.');
  }

  // ------------------------------------------------------------ debug API
  state() {
    const possSum = this.stats.possession[0] + this.stats.possession[1];
    const totalPoss = possSum > 0 ? possSum : 1;
    return {
      mode: this.mode,
      score: [...this.score],
      clock: Math.round(this.clock * 10) / 10,
      clockDisplay: this.clockDisplay(),
      half: this.half,
      ball: { x: Math.round(this.ball.x), y: Math.round(this.ball.y), z: Math.round(this.ball.z), owner: this.ball.owner ? this.ball.owner.num : null },
      selected: this.selectedPlayer ? this.selectedPlayer.num : null,
      shots: [...this.stats.shots],
      passes: [...this.stats.passesMade],
      passesAtt: [...this.stats.passesAtt],
      possessionPct: [
        Math.round((this.stats.possession[0] / totalPoss) * 100),
        Math.round((this.stats.possession[1] / totalPoss) * 100),
      ],
      scorer: this.scorer ? this.scorer.name : null,
    };
  }

  setScore(a, b) {
    this.score = [a, b];
  }

  setClock(seconds, half = 1) {
    this.clock = clamp(seconds, 0, MATCH_SECONDS);
    this.half = half;
    if (half === 2 && this.clock < HALF_SECONDS) this.clock = HALF_SECONDS;
  }

  placeBall(x, y) {
    if (this.ball.owner) {
      this.ball.owner.hasBall = false;
      this.ball.owner = null;
    }
    this.ball.x = x;
    this.ball.y = y;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.z = 0;
    this.ball.passTeam = -1;
    this.ball.passTarget = null;
  }

  scoreGoal(team) {
    // Debug hook: accept a team index (0/1) or a team key ('falcons'/'vipers').
    const idx = team === 1 || team === 'vipers' || team === 'Vipers' ? 1 : 0;
    const scorer = this.players.find((p) => p.team === idx && p.role === 'FW');
    this.goalScored(idx, scorer);
  }

  endMatch() {
    this.clock = MATCH_SECONDS;
    this.half = 2;
    this.finishMatch();
  }
}
