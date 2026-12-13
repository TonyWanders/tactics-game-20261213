[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/TonyWanders/tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/TonyWanders/tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

# Ashen Banner: Tactics of the Ember Vale

A complete, original turn-based tactics game that plays offline in a desktop browser. Lead five heroes of the Ashen Banner through four battles against the Ashen Horde: hold the Ember Ford, survive the Thornwood ambush, break the Sunken Chapel garrison, and fell Vex Morath in his keep.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open http://localhost:8080).

- Units act one at a time in initiative order, fastest first. The strip at the top always shows whose turn is next.
- On a hero turn, blue tiles are reachable and red rings are enemies in weapon range. Click a tile to move, then attack, use the class ability, or Wait. Attacking without moving works too, and Undo move takes a move back.
- Hover any enemy to read the battle forecast before committing: exact damage, hit chance, crit chance, cover effects, and whether the enemy will counter. When a shot misses, the log tells you why.
- Keyboard: arrows move the cursor, Enter confirms, Tab jumps to the active hero, A attack, Q ability, E wait, Esc cancel, H help, M mute.

## The tactics

- Five hero classes with signature abilities: Ser Branna the Knight (Shield Wall), Tovin the Archer (Pinning Volley), Isolde the Mage (3x3 Fireball that sets survivors burning), Mother Sera the Cleric (Mend), and Nix the Rogue (Venom Strike, plus heavy flanking damage).
- Five enemy classes with their own silhouettes and habits: Ash Brutes, Slingers, Hexers, Wraiths, and the Warlord himself. The enemy AI scores every reachable tile and action: it takes kills, focuses the wounded, hunts soft targets, seeks cover and high ground, mends its own, fireballs clusters, and falls back when badly hurt.
- Terrain changes the plan: thornwood cover spoils aim, hills extend bow and spell range, ruined forts and villages heal, rivers block and bridges choke, ash flats slow the march.
- Flanking bonuses, counterattacks, crits, burn, poison, pinning, bracing, reinforcements, three difficulty levels, star ratings, and heroes who level up between missions. Progress saves locally.
- All art is drawn from canvas shapes and all sound, from sword rings to the war-drum music loop, is synthesized with WebAudio. No image files, no audio files, no network requests.

## What is in here

- `game/index.html` plus `game/src/`: the game, plain ES modules, no libraries and no build step.
- `game/src/config.js` classes, terrain and tuning; `maps.js` the four missions; `engine.js` the pure battle rules (movement floods, forecasts, status ticks, enemy AI) with no DOM, so they also run headlessly under Node; `render.js` all canvas drawing; `audio.js` synthesized sound and music; `main.js` the campaign shell, turn loop and input; `shots.js` staged screenshot scenes.
- `screenshots/`: 4 real renders of the game's own code (mid-battle forecast, title, fireball targeting, victory).
- `main.ts`: the make.fun hand-in program. `vendor/makefun-game.ts`: the kit's library, unchanged.

## Entry

Built for the make.fun bounty [Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) ($100, ends 14 Dec 2026 17:00 WAT). Serve and check with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
