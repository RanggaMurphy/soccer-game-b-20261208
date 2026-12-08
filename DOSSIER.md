# MERIDIAN CUP — Dossier

## The game

MERIDIAN CUP is a complete 2D soccer game for the make.fun "Make the best
soccer game" bounty. It runs offline in a desktop browser from static files
under `game/` — no build step, no network requests, no libraries.

## Teams

- **Azure Falcons** (blue) — the player's team.
- **Crimson Vipers** (red) — the AI team.

Five players a side including the goalkeeper. Every player has a shirt
number, a position, and stamina. All names, art, and sounds are original.

## The match

- Two halves of 90 seconds of real time, shown on a football clock as
  00:00–45:00 and 45:00–90:00. Teams switch ends at half-time.
- Kickoff countdown, goal celebrations, half-time break, and a full-time
  screen with the result and match statistics (shots, completed passes,
  possession).
- Throw-ins, goal kicks, and corners keep the ball in play with simple,
  fair restarts. No offside rule, by design.

## Depth

- **Passing:** ground passes lead the receiver; through passes play the ball
  into space ahead of a teammate.
- **Shooting:** hold to charge power; a hard shot rises — the ball grows
  while its shadow shrinks — then dips back down.
- **Stamina:** sprinting drains stamina and a tired player runs slower, so
  sprinting is a decision, not a default.
- **Pressing and marking:** the AI presses the ball carrier, marks runners,
  and attacks with passes and shots of its own.
- **Goalkeepers:** they hold their line, track the ball, and dive at shots.

## Feel and polish

- Striped mowed pitch with full markings, goals with nets, floodlit night
  stadium.
- Smooth camera that follows the ball, with a zoom pulse on goals.
- Particles: grass kicked up on strikes, ball trail, goal confetti.
- A living crowd in the stands that jumps on every goal, plus a "GOAL!"
  banner, screen shake, and a commentary ticker.
- Synthesized WebAudio sounds: kick thumps, whistles, crowd cheers. No
  audio files are shipped.

## Controls

WASD/arrows to move, X/J to pass, C/L for a through pass, Space/K to shoot
(hold for power), Shift to sprint, Tab/Q to switch player, mouse click on
the pitch to shoot toward that point, P/Esc to pause, M to mute.

## Files

See `README.md` for the file layout. The game's source is split into one
module per job: config, audio, input, physics, AI, particles, match state,
rendering, and the main loop.

## Screenshots

`1-cover.jpg` — kickoff formation under the floodlights.
`2-play.jpg` — open play in the final third, Falcons 1–0 up.
`3-goal.jpg` — the moment after a Falcons goal: confetti, jumping crowd.
`4-fulltime.jpg` — the full-time result screen, Falcons 2–1.
