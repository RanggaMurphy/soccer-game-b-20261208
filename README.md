# MERIDIAN CUP

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/RanggaMurphy/soccer-game-b-20261208/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/RanggaMurphy/soccer-game-b-20261208/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

**MERIDIAN CUP** is a complete, original 2D soccer game that runs offline in a
desktop browser from static files — built for the
[make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

Two teams of five (including goalkeepers) play two 45-minute halves under the
floodlights of the Meridian Bowl: the **Azure Falcons** (you, blue) against
the **Crimson Vipers** (AI, red). Pass, press, sprint, shoot — and listen to
the crowd roar when the ball crosses the line.

## Play it

Serve `game/` with any static HTTP server and open `game/index.html` in
desktop Chrome. No network requests, no build step, no install.

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Move the selected player |
| X / J | Pass to the best teammate in your facing direction |
| C / L | Through pass into space ahead of a teammate |
| Space / K | Shoot toward the opponent goal (hold for power) |
| Shift | Sprint (drains stamina) |
| Tab / Q | Switch controlled player |
| Mouse click on the pitch | Shoot toward that point (hold to aim, release to shoot) |
| P / Esc | Pause |
| M | Mute |

## What is inside

- **A real match:** kickoff, two halves with a half-time break and switched
  ends, throw-ins, goal kicks, corners, and a full-time result screen with
  match statistics (shots, completed passes, possession).
- **Depth:** passing with lead, through balls, shooting with power and lift,
  stamina that rewards timing a sprint, pressing and marking AI, goalkeepers
  that position themselves and dive.
- **Feel:** a pass that travels, a shot that rises (the ball grows and its
  shadow shrinks), grass kicked up on hard strikes, a ball trail, confetti
  and a jumping crowd on every goal, screen shake, and a commentary ticker.
- **Look:** striped mowed pitch with full markings, goals with nets, floodlit
  night stadium, readable kits with shirt numbers, and a scoreboard with
  clock and half.
- **Sound:** everything synthesized with WebAudio — kick thumps, whistles,
  crowd cheers. No audio files.

## Layout

```
main.ts                  hand-in program (Node 22, stdlib only)
vendor/makefun-game.ts   kit library, unchanged
game/                    the playable game (static files)
  index.html
  src/
    config.js            pitch, teams, timing, tuning
    audio.js             synthesized sounds
    input.js             keyboard + mouse
    physics.js           ball and player movement, collisions, goals
    ai.js                teammate, opponent and goalkeeper AI
    particles.js         grass, confetti, trails, crowd
    match.js             match state machine, clock, score, stats
    render.js            pitch, players, ball, crowd, HUD
    main.js              game loop and wiring
screenshots/              4 real renders of the game (first is the cover)
```

## License

MIT — see [LICENSE](LICENSE).
