// Meridian Cup — config.js
// Single source of truth for pitch geometry, teams, timing and tuning.
// Everything here is original to this game; no licensed names or assets.

export const VIEW_W = 1280;
export const VIEW_H = 800;

// The pitch sits inside the stands. All gameplay coordinates are in
// this 1280x800 world space; the camera only nudges the view around it.
export const FIELD = { x: 110, y: 128, w: 1060, h: 544 };
export const FIELD_CX = FIELD.x + FIELD.w / 2;
export const FIELD_CY = FIELD.y + FIELD.h / 2;

export const GOAL = {
  width: 150, // mouth height (vertical, since goals sit on the left/right edges)
  depth: 30,
  postR: 6,
  netGap: 9,
};

export const PLAYER_R = 13;
export const BALL_R = 7;

export const HALF_SECONDS = 90; // real seconds per half
export const MATCH_SECONDS = HALF_SECONDS * 2;
export const GOAL_CELEBRATION = 2.6; // seconds the GOAL banner stays up
export const COUNTDOWN_SECONDS = 1.6;

export const TEAMS = [
  {
    name: 'Azure Falcons',
    short: 'FAL',
    city: 'Meridian City',
    primary: '#2f7bff',
    dark: '#123a8f',
    light: '#8db4ff',
    trim: '#ffffff',
    keeper: '#ffc53d',
  },
  {
    name: 'Crimson Vipers',
    short: 'VIP',
    city: 'Red Rock',
    primary: '#e63946',
    dark: '#7d1420',
    light: '#ff8a94',
    trim: '#ffffff',
    keeper: '#37d67a',
  },
];

// 5v5 squads: goalkeeper, two defenders, one midfielder, one forward.
// Numbers and names are invented for this game.
export const SQUADS = [
  [
    { num: 1, name: 'R. Halden', role: 'GK' },
    { num: 4, name: 'K. Osei', role: 'DF' },
    { num: 5, name: 'M. Duarte', role: 'DF' },
    { num: 8, name: 'T. Nakamura', role: 'MF' },
    { num: 9, name: 'L. Ferreira', role: 'FW' },
  ],
  [
    { num: 1, name: 'V. Krol', role: 'GK' },
    { num: 3, name: 'D. Petrov', role: 'DF' },
    { num: 6, name: 'S. Adeyemi', role: 'DF' },
    { num: 10, name: 'J. Marlowe', role: 'MF' },
    { num: 11, name: 'A. Haddad', role: 'FW' },
  ],
];

// Formation spots, expressed as fractions of the pitch measured from the
// team's OWN goal line (u: 0 = own line, 1 = opponent line) and across
// the pitch (v: 0 = top touchline, 1 = bottom touchline).
export const FORMATION = [
  { u: 0.045, v: 0.5 }, // GK
  { u: 0.26, v: 0.22 }, // DF
  { u: 0.26, v: 0.78 }, // DF
  { u: 0.5, v: 0.5 }, // MF (kickoff taker stands at the centre spot)
  { u: 0.68, v: 0.5 }, // FW
];

export const TUNE = {
  playerWalk: 195,
  playerSprint: 305,
  playerAccel: 1400,
  keeperSpeed: 235,
  staminaDrain: 34, // per second while sprinting
  staminaRegen: 20, // per second while not sprinting
  staminaLowSlow: 0.72, // speed multiplier when stamina is exhausted
  ballFriction: 0.62, // exponential damping per second on the ground
  ballMaxSpeed: 980,
  passSpeed: 560,
  throughSpeed: 640,
  shotBase: 520,
  shotMax: 950,
  shotLoft: 300, // peak vertical speed for a full-power shot
  dribbleOffset: 17, // ball sits this far ahead of a walking carrier
  dribbleSprintOffset: 27,
  tackleRadius: 20,
  stealCooldown: 0.7,
  interceptRadius: 17,
  keeperDiveSpeed: 560,
  keeperCatchRadius: 24,
  aiReaction: 0.12,
};

export const COLORS = {
  pitchA: '#2e8b3a',
  pitchB: '#2a7f35',
  pitchLine: 'rgba(255,255,255,0.92)',
  night: '#0a1226',
  standA: '#1b2a4a',
  standB: '#16223c',
  standRoof: '#0d1526',
  flood: 'rgba(255,244,200,0.10)',
  hudBg: 'rgba(8,14,30,0.86)',
  hudLine: 'rgba(255,255,255,0.16)',
  gold: '#ffc53d',
  white: '#ffffff',
};

// Short commentary lines rotated under the scoreboard.
export const TICKER_LINES = [
  'Falcons press high up the pitch...',
  'Vipers looking to break on the counter...',
  'The Meridian Bowl is rocking tonight...',
  'Both keepers have been sharp so far...',
  'Midfield battle heating up under the lights...',
  'Falcons building patiently from the back...',
  'Vipers hunting for an equaliser...',
  'What a night for football in Meridian City...',
];

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
// Deterministic PRNG (mulberry32) so staged screenshots are repeatable.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
