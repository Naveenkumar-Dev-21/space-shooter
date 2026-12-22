# HELIX VANGUARD

A neon arcade space shooter. Fly a Helix-line fighter through four sectors of escalating waves, upgrade
three weapon systems, and take down eight multi-phase bosses, several of which transform mid-fight.
Built with **pygame-ce**.

## Quick start

Requires Python 3.10 or newer (tested on 3.14).

```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt    # pygame-ce, numpy
python main.py
```

The first launch takes a moment while it generates and caches the nebula backgrounds. Later launches start in about 1.5 s.
Settings and high scores are saved to `~/.local/share/helix_vanguard/save.json`
(`%APPDATA%\helix_vanguard` on Windows).

## Building a standalone executable

```bash
pip install pyinstaller
tools/build.sh                     # produces dist/HelixVanguard/HelixVanguard
```

On Windows, run the `pyinstaller` command from `tools/build.sh` with `--add-data "assets;assets"`.

## Controls

| Action | Keyboard / mouse | Gamepad |
|---|---|---|
| Move | WASD / arrow keys | Left stick / D-pad |
| Fire | Space / J / left mouse (auto-fire is **on** by default) | A |
| Dash (brief invulnerability) | Shift / K | B |
| Homing missiles | E / L / right mouse | X |
| Nova bomb (clears bullets, damages everything) | B / X / middle mouse | Y |
| Swap weapon | Q / Tab / mouse wheel | LB / RB |
| Transform (Fighter > Strike Jet > Bulwark) | C / I | Left-stick click |
| Overdrive: Vanguard Titan (meter full) | V / O | Right-stick click |
| Pause | Esc / P | Start |
| Fullscreen | F11 | |

Menus work with the arrow keys and Enter, or with the mouse. Turn on *Mouse steering* in Settings to fly the
ship towards the cursor.

**Tips:** your hitbox is the small glowing core in the middle of the ship. Skimming past bullets without
being hit (**grazing**) scores bonus points. Consecutive kills build a chain multiplier of up to ×8, and
taking a hit halves the chain.

## Game modes

- **Campaign:** 12 waves and 8 bosses in four sectors (Helix Drift, Ember Reach, The Abyss, Crimson Void).
  Each sector runs: wave, asteroid-belt wave, mid-boss, wave, sector boss.
- **Survival:** endless waves. Enemy HP and fire rate keep scaling, and a boss returns stronger after every
  5 waves.
- **Boss Rush:** all eight bosses back to back at rising power. Each victory drops repairs and upgrades.

Difficulty (Easy / Normal / Hard) is set in Settings. It scales enemy damage, HP and fire rate.

## Features

**Player**
- Momentum-based 8-way movement.
- Three ship frames: Interceptor, Vanguard and Bulwark, each with its own speed, hull, shield and dash cooldown.
- Three upgradeable primary weapons, five levels each:
  - Pulse Laser: spreading lasers.
  - Plasma Lance: piercing bolts that home at level 5.
  - Ion Scatter: short-range shotgun.
- Homing missiles that recharge over time.
- Nova bombs.
- Dash with afterimages and invulnerability frames.
- Regenerating shield over hull, and three lives.

**Enemies (8 classes, each with its own AI)**
- Scout: homes in, then commits to a kamikaze dive.
- Fighter: strafes in a sine pattern, fires aimed 3-round bursts.
- Tank: armored (35% damage reduction), fires rotating bullet rings and heavy shells.
- Sniper: warps in, paints you with a laser that locks before firing a hypersonic round, then relocates.
- Swarm: drones fly a rotating formation, then break off to dive.
- Elite: shielded; orbits you, blink-teleports, and fires spirals and homing orbs.
- Morpher (transforming): streaks in as an armoured jet, unfolds its wings into a turret to fire rings and
  fans, then folds back up and dives at you. It takes reduced damage while folded.
- Splitter: a bio-cell that divides into two smaller, faster cells when destroyed (three generations).

**Hazards**
- Asteroids that split into smaller rocks.
- Proximity mines that detonate into shrapnel rings.

**Bosses (8, three phases each, in campaign order)**
- Dreadnought VX-9: twin turret streams, fan and ring volleys, spirals, launches scouts, then a
  telegraphed mega-laser that tracks you.
- Gemini Twins (transforms): two linked hulls share one health bar and fire crossing patterns. A laser
  tether between them sweeps as they spin and dive. At 33% they fuse into **Gemini Prime**.
- Citadel Array: shielded until its 4 orbiting turret pods are destroyed. Then flower patterns, curving
  curtains, mines, and 4 rotating beams.
- Leviathan (transforms): a segmented serpent whose armoured body takes reduced damage, so aim for the
  head. It coils into a spinning **ouroboros ring**, then sheds its tail as drones and starts lunging at you.
- Mirage Engine: hides among holographic decoys that also fire. Decoys pop when shot, and the group
  vanishes and shuffles positions.
- Hive Queen: homing spores, crossing spirals, drone broods, a blink assault, and bullet rain.
- ARES-7 Warframe (transforms twice): **strike jet** (strafing bombs, homing missiles), then **siege
  fortress** (crossing cannon beams, bursting artillery, bullet walls), then **berserk**, with its wings
  detached as orbiting blades and telegraphed dash slashes.
- Omega Singularity, the final boss (transforms twice): a **bastion** whose rotating armour panels block
  your shots. The panels break away into a **containment cage** of turrets firing laser grids, then
  collapse into a **black hole** that pulls your ship toward it.
- The **Boss Archive** on the main menu shows every boss live, cycling through its forms.

**Transforming ship**
Your fighter transforms too. Its wing and cannon pieces visibly reconfigure for each mode:
- **Fighter:** balanced.
- **Strike Jet:** wings swept back. 30% faster, focused fire with 20% more damage, half the dash cooldown.
- **Bulwark:** wings swing forward into a shield that destroys bullets coming from the front. Slower, with
  a much wider spread.
- **Overdrive:** dealing damage, kills and grazes fill the meter. Press V and the ship unfolds into the
  **Vanguard Titan** for 8 seconds: a larger frame and wings, a continuous lance beam up the screen,
  homing shoulder plasma, and immunity to bullets.

**Stolen Forms: defeat bosses, wear their pieces**
Every boss drops its glowing core when destroyed. Absorbing it grafts one of the boss's abilities onto your
ship for the rest of the run. Defeating the same boss again (Survival) levels the form up to 3. Owned forms
are shown above the hull panel.

| Boss | Stolen form | Effect |
|---|---|---|
| Dreadnought VX-9 | Turret Pods | two side turrets auto-aim at the nearest enemy |
| Gemini Twins | Twin Drone | a mirrored drone copies your moves on the other side and fires |
| Citadel Array | Shield Pods | orbiting pods absorb enemy bullets, then recharge |
| Leviathan | Serpent Tail | a trailing tail blocks bullets and burns enemies it touches |
| Mirage Engine | Holo Decoy | dashing leaves a hologram that keeps firing |
| Hive Queen | Brood | periodically launches mini homing missiles |
| ARES-7 Warframe | Blade Wings | blades orbit the ship, cutting enemies and bullets |
| Omega Singularity | Singularity | bombs also open a black hole that swallows bullets (+1 bomb) |
- Every boss has a warning sequence, phase-transition shockwaves, smoke and fire as it takes damage, and a
  multi-explosion death with slow-motion and a reward drop.

**Power-ups**
- Weapon pickups: switch weapon or upgrade the current one.
- Hull repair, shield recharge, invincibility, missiles, Nova bomb, ×2 score.

**Juice**
- Trauma-based screen shake, hit flashes and floating damage numbers.
- Additive glow and pooled particles.
- Sprite explosions with shockwave rings.
- Speed lines while dashing.
- Damage vignette.
- Animated banners and a boss WARNING screen with a synthesized siren.
- Slow-motion on big kills.
- Announcer voice lines.

**Presentation**
- Procedural parallax nebula with a different palette in each sector.
- Three star layers, drifting planets and station silhouettes.
- Glowing HUD panels.

**Menus**
- Main menu, mode select and ship select.
- Settings: volumes, fullscreen, shake, auto-fire, mouse steering, difficulty, FPS counter.
- Controls, high scores (top 8 per mode) and credits.
- Pause menu, plus game-over and victory screens with animated stats.

## Testing

`tools/autoplay.py` runs the real game loop headlessly, with an autopilot bot:

```bash
python tools/autoplay.py --menus --shots /tmp/shots                 # walks every menu, pause, restart, results
python tools/autoplay.py --mode campaign --seconds 120               # normal play
python tools/autoplay.py --mode campaign --stage 19 --god           # jump to the final boss
python tools/autoplay.py --mode bossrush --stage 6 --god            # jump to boss 7 (ARES-7)
python tools/autoplay.py --mode survival --god --forms all --form-level 3   # every stolen form at max
python tools/autoplay.py --mode bossrush --god --seconds 240         # full boss rush to victory
```

The script prints state transitions, frame-time statistics and the final results. Pass `--shots DIR --shot-every N` to save screenshots.

## Project layout

```
main.py              entry point
game/
  app.py             window, main loop, scene switching
  config.py          resolution, palette, ship/weapon/mode tables
  assets.py          image/font loading, glow and tint caches
  audio.py           SFX with rate limiting, music, synthesized siren
  save.py            settings and high scores (JSON)
  background.py      procedural nebula and parallax layers
  fx.py              particle pool, explosions, rings, floating text, screen shake
  projectiles.py     pooled bullets, homing missiles, beams
  player.py          player ship, weapons, dash, shield/hull
  enemies.py         eight enemy AIs (incl. transforming Morpher), asteroids, mines
  bosses.py          boss framework: generator attack scripts, multi-part rigs, hittable parts,
                     transformations, delayed-burst shells; Dreadnought, Citadel, Hive Queen
  warbosses.py       Gemini Twins, Leviathan, Mirage Engine, ARES-7 Warframe, Omega Singularity
  archive.py         Boss Archive gallery (live previews)
  forms.py           stolen boss forms (abilities grafted onto the player) and boss cores
  transform.py       player transformation modes, Overdrive and the Vanguard Titan
  powerups.py        pickups
  director.py        wave generation and stage flow for all modes
  world.py           entity simulation, collisions, scoring, events
  hud.py             in-game HUD, boss bar, banners, warning
  ui.py              widgets: glow text, panels, bars, menus
  scenes.py          all menus and game screens
assets/              curated CC0/OFL assets (see ASSET_LICENSES.md)
tools/               autoplay tester and build script
```

`game.py` and `data/` belong to the earlier prototype. HELIX VANGUARD does not use them.

## Credits

Art and sound effects by **Kenney** (kenney.nl), CC0. Music by **Juhani Junkala**, CC0. **Orbitron** font
by The League of Moveable Type, SIL OFL 1.1. Full details are in [ASSET_LICENSES.md](ASSET_LICENSES.md).
