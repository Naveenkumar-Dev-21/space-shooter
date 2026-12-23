# HELIX VANGUARD: WHITEOUT (web / RUN.world)

A portrait, touch-first transforming shooter for the RUN.world **Snow Surprise** jam (Dec 17 to Jan 11, noon PT).
Built with Phaser 3.90, TypeScript and Vite. It uses the RUN SDK for cloud saves, leaderboards, haptics and sharing.

## The theme: "Snow Surprise"
**WHITEOUT** is the featured mode. You fly into a blizzard full of snow drifts, frozen crates and wrapped gifts.
Shooting one open reveals one of **23 Snow Surprises**, which fall into four kinds:
- **Gifts:** weapon upgrades, repairs, a frozen boss form, a golden snowflake, an extra life.
- **Monsters:** the Snow Lurker, ice wasp nests, a Frost Brute, a mimic cache, a thawed ace.
- **Secrets:** the Aurora Gate (triple score), a frozen wingman, a lost transmission, a time crystal.
- **Twists:** an avalanche, a whiteout burst, a snowball fight, a gift that is really a bomb.

There are four winter bosses:
- **Snow Globe:** crack the glass and a *random* boss bursts out of it. The four prisoners count toward the codex, so it holds **28 entries** (one more for a gift-wrapped boss).
- **Krampus:** chain whips, coal bombs, the *Naughty List* (coal rains onto your position) and a sack that pulls you in; he ends in an unchained frenzy.
- **Glacier Maw:** a giant rolling snowball. Shoot the snow off and it cracks open into a crystalline ice titan, then reaches Absolute Zero.
- **YULE STORM (the WHITEOUT finale):** Krampus rides the Red Sleigh. Each phase thickens the blizzard (more snow, stronger gusts, then whiteout bursts), and Krampus's chain, coal, Naughty List and sack attacks join Santa's. Knock Krampus off the sleigh (a breakable rider) to silence his attacks until the next phase.
- **The Red Sleigh:** Santa, lost to the storm. Present bombs (some are secretly *nice* and drop power-ups), candy-cane volleys, reindeer that charge one by one, chimney rain. Destroying the lead reindeer's glowing red nose staggers it, and the sack bursts into gifts when it falls.

## PANTHEON: gods of myth
Six mythology bosses, all original designs:
- **Greek:** Zeus (lightning strikes, ball lightning, *Wrath of Olympus*), Poseidon (tidal waves, trident beams, whirlpools that pull you), Hades (a three-headed Cerberus with breakable fire, frost and venom heads; the *Helm of Darkness* hides him and darkens the screen).
- **Norse:** Odin (the spear Gungnir tracks you until it fires, raven drones, rune circles), Thor (a returning hammer throw, chain lightning, a storm charge), Fenrir (ice breath and howls while chained, then breaks free and lunges).

Every one of the 18 bosses drops a **stolen form**. Hades gives *Soul Harvest* (kills restore your shield), the Red Sleigh gives *Gift Sack* (periodic power-ups), Thor gives *Mjolnir* (dashing throws a hammer), Zeus gives *Thunderbolt* (chain lightning), and so on.

## Ships and daily unlocks
There are 3 starter ships and **6 ships you unlock with Flight Points**, earned by playing daily:
- +1 for your first finished run each day
- +1 for flying that day's Daily Storm
- +1 for opening the daily gift

| Ship | Points | Passive | Pierces the ward of |
|---|---|---|---|
| Nova Lancer | 2 | shots pierce +1 target, +10% damage | Omega |
| Wraith | 3 | longer dashes, 2x graze rewards | Mirage |
| Aurora | 5 | shield pickups overcharge (+10 max each), +1 bomb | Krampus |
| Valkyrie | 7 | missiles deal 2x damage, +6 missiles | Odin, Thor, Fenrir |
| Olympian | 9 | starts at weapon level 2, +10% damage, bigger magnet | Zeus, Poseidon, Hades |
| **HELIX ZERO** | 12 | +35% damage, 1.5x Overdrive; **MECHA** mode with sword slashes | every ward |

**Warded bosses.** Nine bosses are warded. A ward takes full damage (+25%) only from its matching ships and HELIX ZERO; other ships' guns and missiles do 40%. Stolen forms, bombs and the Overdrive Titan always do full damage, so every boss can still be beaten with any ship.

**HELIX ZERO** is an original white, gold and red jet.
- Its third mode, **MECHA**, is a humanoid mecha with an energy blade. Its combo is a left slash, a right slash, then a 360° spin that launches three piercing crescent waves.
- Slashes cut enemy bullets out of the air.
- Its Overdrive, **ZERO REQUIEM**, turns it into a giant mecha with huge slashes, ending in a screen-wide **FINAL SLASH**.
- HELIX ZERO can be test-flown **once a day** before you unlock it.

## Tougher bosses
- **Signature skills:** every boss has one, announced when it arrives and shown under its health bar.
  - **Barrier:** break it to stagger the boss.
  - **Regeneration:** it heals if you stop hitting it.
  - **Reflect:** while it glows, some of your shots bounce back.
  - **Drain:** it heals when it hurts you.
  - **Blink:** it teleports away when you burst it down.
  - **Summon:** it calls in escorts.
  - **Frenzy:** it goes berserk below half health.
- **Scaling:** boss health scales with your power (weapon levels, stolen forms, upgrade cards).
- **Boss Rush Ascension:** every boss you beat makes the next one tougher (+6% health per level, harder and faster attacks).
- **Rage:** bosses fire faster as they weaken.
- **Last Stand:** a one-time desperation barrage at 12% health.
- **Transformations:** the boss is invulnerable while it changes shape, but it fires bursts the whole time.
- **Grades S/A/B/C:** based on the hits you took, with a score multiplier of up to ×2. Your best grade per boss is saved under **Codex > Bosses**.

## Shields
Shields do **not** regenerate on their own. Refill them with **shield cells** from drops, the **Shield Capacitor** and **Aegis Cells** upgrade cards, or stolen forms. If your shield stays low for 14 seconds, the next kill is guaranteed to drop a shield cell.

## Features
- **Six modes:**
  - **WHITEOUT:** about 10 minutes, four winter bosses.
  - **PANTHEON:** six Greek and Norse gods.
  - **Daily Storm:** a seeded run that is the same for everyone that day, with its own daily leaderboard.
  - **Campaign:** 12 waves and 8 bosses.
  - **Survival.**
  - **Boss Rush:** all 18 bosses.
- **Your ship transforms:**
  - **Fighter, Strike Jet and Bulwark** modes, each with a different wing layout for each ship.
  - **Overdrive** unfolds the ship into the mech-style **Vanguard Titan**.
- **Stolen forms:** every boss drops its core. Absorb it to keep one of its powers, and each form behaves differently in each mode.
- **Upgrade cards:** after each wave, pick 1 of 3 perks.
- **Breakable boss parts:** the Dreadnought's turrets and ARES-7's cannons stagger the boss when destroyed.
- **Fair, readable fights:**
  - hit-stop on big impacts
  - gentle adaptive difficulty (eases off after deaths, tightens up when you're dominating)
  - bullets near you are cleared when a boss enters
  - the game auto-pauses when it goes into the background
- **Community boss:** the KRAMPUS COLOSSUS (2.5M HP) is shared by every player. Each run's boss damage is added to your weekly total on the `raid` leaderboard, and the board's sum is the community's damage. When it falls, everyone who helped claims +3 Flight Points; a new one arrives each week.
- **Vote prompt:** after a good run (new best, victory, challenge won, 2+ bosses) a button pulses RUN's own Vote button for the Snow Surprise entry (`navigateToRunPage`).
- **Boss voices:** every boss speaks when it arrives and at its final form (RUN TTS, lines in `art/voice/lines.tsv`); the music ducks under each line.
- **Gift-wrapped bosses:** in winter modes Krampus, Glacier Maw and YULE STORM arrive inside a giant present you shoot open.
- **Medals:** 18 achievements in Codex > MEDALS.
- **Languages:** English, Spanish, Portuguese and Indonesian (auto-detected, or pick one in Settings). Fixed UI text is translated in `src/core/i18n.ts`.
- **Left-handed touch layout** (Settings > TOUCH CONTROLS) and today's DAILY STORM podium on the title screen.
- **Faster start:** boss art, titans, music and voices stream in after the title screen (about 3 MB before you can play).
- **Friend challenges:** a shared card carries your mode and score; whoever opens it gets a CHALLENGE screen, a live "BEAT …" target during the run and a CHALLENGE WON / SO CLOSE result.
- **QUICK STORM:** about three minutes, one blizzard wave and one random boss, with its own leaderboard.
- **Boss intros and final forms:** every painted boss arrives with a VS splash (portrait, name, skill), and 12 bosses switch to an enraged painted form for their final phase.
- **Daily missions and the Snow Calendar:** three seeded missions a day (+1 Flight Point each) and a 7-door calendar for the daily gift (door 7: the Starfall Crate and +3 Flight Points).
- **Presentation:** a one-time title cinematic (ZERO warps in, transforms and draws its sword), and a results screen where the score counts up, grades stamp in and a new best bursts gold.
- **Original soundtrack:** five tracks generated with RUN AI music (`tools/gen_music.sh`).
- **First launch:** a 30-second HELIX ZERO prologue: fly, become the sword mecha, fire Overdrive, then start in the Vanguard and earn ZERO.
- **Impact:** freeze-frames on heavy kills, broken boss parts and Overdrive; a white shockwave and slow motion on boss kills; synthesized transformation stings, charge-up tones that peak when boss beams fire, and music that goes muffled in the blizzard.
- **Retention:**
  - a daily gift with a streak, which gives a boost for your next run
  - DAILY STORM: the same seeded run for everyone, a daily leaderboard and one daily **twist** (White Hell, Glass Cannon, Gift Storm, Overcharged, Elite Hunt)
  - ship **liveries**: FROSTBITE after 3 days flown, AURUM after 7 (painted variants of every ship)
  - the Snow Codex collection and the **Boss Gallery** (painted portraits, grades, skills and the form each boss gives)
  - global and daily leaderboards
  - a **share card** after each run (a picture of your ship, score, stats and grades, sent through the RUN share sheet)
  - haptics
  - a first-run tutorial
- **Settings and accessibility:** screen shake FULL / REDUCED / OFF, reduced flash, high-visibility enemy bullets (one bright hue on a dark backing, for colour-blind players), and QUALITY AUTO / HIGH / LOW (AUTO halves particles and snow when a phone can't hold the frame rate).

## Christmas event, ghost races and first run (1.4)

- **CHRISTMAS RAID** (24-26 Dec 2026, local time; add `?xmas=1` to test any day): gifts rain down, then the Red Sleigh and Krampus. One run unlocks the CANDY CANE livery for every ship, and beating Krampus earns the CHRISTMAS 2026 medal. Code: `src/game/event.ts`.
- **Ghost races**: a shared run carries its flight path and score curve (`src/game/ghost.ts`, about 1 KB for 3 minutes). The friend sees a see-through FRIEND ship and an AHEAD / BEHIND counter.
- **First run**: new players skip the menus and the scripted prologue and start a real QUICK STORM run with tips, and Overdrive filled at 14 seconds.
- **Retry hook**: the results screen shows how far the run was from the personal best; R or PLAY AGAIN restarts at once.
- **Analytics**: `run_time` milestones (10/30/60/120/180 s), `player_death` with the cause, `run_quit` (restart, menu, app hidden), a richer `run_end`, `retry`, and first-run funnel steps 3-7.

## Run locally
```bash
npm install
npm run dev          # http://localhost:5173  (works in a desktop browser or a phone on the same network)
```
Useful URL parameters for testing:
- `?mode=whiteout`: start a mode directly.
- `?bot&god&mode=bossrush&speed=8`: autopilot, invincible, 8× simulation speed.
- `&stage=N`: jump to stage N.
- `?mode=prologue`: replay the first-launch prologue.
- `?challenge=50000&cmode=quick&cship=valkyrie`: open as if from a friend's challenge link.

## Rebuild assets (from the desktop game's curated `assets/`)
```bash
../.venv/bin/python tools/build_assets.py   # atlases, portrait nebulas, MP3 audio, fonts -> public/assets
```
Quantize the atlas pages to 256-colour PNGs before deploying (they ship inside the build; loading them through the
RUN CDN failed on the live host).

Voices: `tools/gen_voice.sh` (RUN TTS) then `tools/pack_voice.sh`. Music: `tools/gen_music.sh`. Promotion kit: `art/store/promo.md`.

Painted art (RUN AI generation, prompts in `art/roster.json`):
```bash
python3 tools/gen_art.py <ids...>           # generate missing images into art/raw (needs `rundot login`)
../.venv/bin/python tools/pack_ai.py        # trim/resize to public/assets/ai/*.webp and write src/game/aiart_list.ts
```

## Store page
`tools/make_cover.sh` builds `public/thumbnail.jpg` (512x512) from `art/raw/cover_art.png`. Store screenshots, the
description and a 34-second gameplay clip with music are in `art/store/`.

## Build
```bash
npm run build        # -> dist/  (about 7 MB; Phaser loads from RUN's library CDN)
```

## Deploy and enter the jam
1. Install the RUN CLI (needs Node 20+):
   `curl -fsSL https://github.com/series-ai/rundot-cli-releases/releases/latest/download/install.sh | bash`
2. `rundot login`, then `rundot init` in this folder. Use `dist` as the build path. This writes `game.config.prod.json`.
3. Declare portrait orientation: `rundot game set-orientation portrait`.
4. Run `npm run build`, then `rundot deploy --public`. `public/thumbnail.jpg` (512×512) is uploaded automatically.
   RUN reviews public builds before they appear.
5. In **Creator Hub**, click **Enter the jam** on the Snow Surprise card and choose this game.
   Publishing alone does not enter you.

Leaderboard modes and periods are configured in `rundot/leaderboard.config.json`, which is uploaded on deploy.

## Code layout
```
src/core/    config, renderer (pooled immediate-mode drawing), input (touch/keys), audio, save, platform (RUN SDK)
src/game/    world, player, transform, forms, enemies, bosses, warbosses, winter (WHITEOUT), director, perks, fx
src/ui/      ui widgets, HUD, scenes (title, gift, modes, ships, play, results, codex, leaderboard, settings)
tools/       build_assets.py
```

## Credits
- **Art:** Kenney (CC0).
- **Audio:** sound effects by Kenney (CC0). The web soundtrack is original, generated for this game with RUN AI music generation (prompts in `tools/gen_music.sh`, sources in `art/music/`). The desktop game still uses Juhani Junkala's CC0 chiptunes.
- **Fonts:** Kenney Future (CC0), Orbitron (SIL OFL 1.1).

Full attribution is in `../ASSET_LICENSES.md`. Audio was converted to MP3, and sprites were repacked into atlases.
The winter textures (gifts, snowball, snow caps), nebulas, glows and the siren are generated in code.
