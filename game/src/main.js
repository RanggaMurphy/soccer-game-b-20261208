// Meridian Cup — main.js
// Wiring: canvas setup, game loop (requestAnimationFrame + delta time),
// staged screenshots (?shot=cover|play|goal|end&seed=N) and the debug hook
// window.__SOCCER__ used by playtests. No network, no storage, no eval.

import { VIEW_W, VIEW_H, FIELD, FIELD_CX, FIELD_CY } from './config.js';
import { AudioSys } from './audio.js';
import { Input } from './input.js';
import { Particles } from './particles.js';
import { Match } from './match.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '20261208', 10) || 20261208;
const shot = params.get('shot');

const audio = new AudioSys();
const particles = new Particles(seed);
const match = new Match(audio, particles);
const input = new Input(canvas);
input.onFirstGesture = () => audio.ensure();

// ------------------------------------------------------- staged shots
function applyShot(kind) {
  match.frozen = true;
  if (kind === 'cover') {
    match.startMatch();
    match.mode = 'play';
    match.clock = 0;
    match.cam.x = FIELD_CX;
    match.cam.y = FIELD_CY;
    match.cam.zoom = 0.94;
  } else if (kind === 'play') {
    match.startMatch();
    match.setScore(1, 0);
    match.setClock(46, 1); // ~23:00, first half
    const fw = match.players.find((p) => p.team === 0 && p.role === 'FW');
    fw.x = FIELD.x + FIELD.w * 0.78;
    fw.y = FIELD_CY + 46;
    fw.dir = 0;
    match.ball.owner = fw;
    fw.hasBall = true;
    match.selectedPlayer = fw;
    match.mode = 'play';
    match.pushTicker('Ferreira drives into the final third...');
  } else if (kind === 'goal') {
    match.startMatch();
    match.setScore(1, 0);
    match.setClock(61, 1);
    match.placeBall(FIELD.x + FIELD.w + 12, FIELD_CY - 10);
    match.scoreGoal(0); // makes it 2-0
    match.goalTimer = 99; // hold the celebration freeze for the screenshot
  } else if (kind === 'end') {
    match.startMatch();
    match.setScore(2, 1);
    match.setClock(180, 2);
    match.stats.shots = [14, 9];
    match.stats.passesMade = [86, 71];
    match.stats.passesAtt = [104, 92];
    match.stats.possession = [98, 82];
    match.endMatch();
  }
}
if (shot) {
  try {
    applyShot(shot);
  } catch (e) {
    console.error('shot staging failed', e);
  }
}

// ------------------------------------------------------- debug hook
window.__SOCCER__ = {
  state: () => match.state(),
  setScore: (a, b) => match.setScore(a, b),
  setClock: (seconds, half) => match.setClock(seconds, half),
  placeBall: (x, y) => match.placeBall(x, y),
  scoreGoal: (team) => match.scoreGoal(team),
  endMatch: () => match.endMatch(),
  startMatch: () => match.startMatch(),
};

// ------------------------------------------------------- game loop
let last = performance.now();
let time = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  time += dt;
  if (!match.frozen) {
    match.update(dt, input);
  }
  particles.update(dt, time);
  render(ctx, match, input, particles, time);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
