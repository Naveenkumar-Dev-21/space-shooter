# Asset Licenses — HELIX VANGUARD

Every third-party file shipped in `assets/` is listed below with its original source, author, and license.
All assets are **CC0 1.0 (public domain)** except the Orbitron font (**SIL Open Font License 1.1**).
The original license files are kept, unmodified, in `assets/licenses/`.

**How the files were obtained.** kenney.nl and opengameart.org could not be reached from the build machine.
A network firewall replaced their TLS certificates, and certificate checks were left on. Each pack was
downloaded instead from a public mirror that keeps every pack's original `License.txt` next to its files.
Each file was checked against the SHA-256 recorded in the mirror's Git LFS pointer. The mirror is noted per
entry. Some files were changed during import:

- Planets and particle textures were downscaled (planets to ≤360 px, particles to 128 px).
- Music was transcoded from WAV to OGG Vorbis.
- Nothing else was edited.

The kenney.nl page URLs in the table are the packs' canonical pages. They could not be opened from the build
machine, so each license was checked against the `License.txt` that ships inside each pack.
No asset with an unclear license is used.

| Asset (pack) | Original source | Author | License | Attribution required? | Location in project |
|---|---|---|---|---|---|
| Space Shooter Redux / "Remastered" 1.0: player ships, enemies, UFOs, lasers, meteors, power-up icons, engine flames, shields, UI numerals and life icons, background tiles | https://kenney.nl/assets/space-shooter-redux | Kenney (www.kenney.nl) | CC0 1.0 | No (credit appreciated) | `assets/sprites/player/`, `assets/sprites/enemies/enemy*.png`, `assets/sprites/enemies/ufo*.png`, `assets/sprites/projectiles/laser*.png`, `assets/sprites/environment/meteor*.png`, `assets/sprites/effects/fire*.png`, `shield*.png`, `star*.png`, `speed.png`, `assets/ui/*.png`, `assets/ui/powerups/`, `assets/backgrounds/` |
| Space Shooter Extension 1.0: capital ships, space-station modules, missiles, debris parts, effects | https://kenney.nl/assets/space-shooter-extension | Kenney | CC0 1.0 | No | `assets/sprites/bosses/`, `assets/sprites/bosses/parts/` (2x-resolution "Sprites X2" ships, parts, station and building modules used for the multi-part bosses and the Morpher), `assets/sprites/enemies/spaceShips_*.png`, `assets/sprites/projectiles/spaceMissiles_*.png`, `assets/sprites/environment/spaceMeteors_*.png`, `assets/sprites/environment/station/`, `assets/sprites/environment/debris/`, `assets/sprites/effects/space/` |
| Explosion Pack 1.0: regular, sonic and simple explosion frames | https://kenney.nl/assets/explosion-pack | Kenney | CC0 1.0 | No | `assets/sprites/effects/explosions/` |
| Particle Pack 1.1: glow, flare, spark, smoke, trace textures (black-background variants, downscaled to 128 px) | https://kenney.nl/assets/particle-pack | Kenney (filter templates credited to Indigo Ray, Craig Nisbet, Zoltan Erdokovy, Heliagon, ThreeDee, Killst4r, Tim2501) | CC0 1.0 | No | `assets/sprites/effects/particles/` |
| Smoke Particles 1.0: black smoke (downscaled) | https://kenney.nl/assets/smoke-particles | Kenney | CC0 1.0 | No | `assets/sprites/effects/smoke/` |
| Planets 1.0: planet renders (downscaled to 360 px) | https://kenney.nl/assets/planets | Kenney | CC0 1.0 | No | `assets/sprites/environment/planets/` |
| UI Pack: Sci-Fi 2.0: crosshair and cursor | https://kenney.nl/assets/ui-pack-sci-fi | Kenney | CC0 1.0 | No | `assets/ui/crossair_*.png`, `assets/ui/cursor_pointerFlat.png` |
| Sci-Fi Sounds 1.0: lasers, explosions, force fields, engines, thrusters | https://kenney.nl/assets/sci-fi-sounds | Kenney | CC0 1.0 | No | `assets/audio/sfx/laser*.ogg`, `explosionCrunch_*.ogg`, `lowFrequency_explosion_*.ogg`, `forceField_*.ogg`, `impactMetal_00*.ogg`, `thrusterFire_*.ogg`, `spaceEngine*.ogg`, `computerNoise_*.ogg`, `doorOpen_000.ogg` |
| Impact Sounds 1.0: metal, plate, glass, mining impacts | https://kenney.nl/assets/impact-sounds | Kenney | CC0 1.0 | No | `assets/audio/sfx/impactMetal_light_*.ogg`, `impactPlate_light_*.ogg`, `impactGlass_light_*.ogg`, `impactMining_*.ogg` |
| Interface Sounds 1.0: menu clicks, selects, confirmations, errors | https://kenney.nl/assets/interface-sounds | Kenney | CC0 1.0 | No | `assets/audio/sfx/click_*.ogg`, `select_*.ogg`, `confirmation_*.ogg`, `back_*.ogg`, `error_*.ogg`, `glitch_*.ogg`, `maximize_*.ogg`, `pluck_*.ogg`, `toggle_*.ogg`, `switch_*.ogg` |
| Synth Voice 1.0: announcer lines ("go", "power up", "game over", "mission complete"…) | Kenney "Synth Voice" pack, listed at https://kenney.nl/assets (exact page not confirmed: kenney.nl was unreachable; pack name and CC0 license come from its bundled `License.txt`) | Kenney | CC0 1.0 | No | `assets/audio/sfx/voice/` |
| Kenney Fonts: Kenney Future, Kenney Future Narrow | https://kenney.nl/assets/kenney-fonts | Kenney | CC0 1.0 | No | `assets/fonts/Kenney_Future.ttf`, `assets/fonts/Kenney_Future_Narrow.ttf` |
| Retro Game Music Pack ("5 Chiptunes (Action)"): Title Screen, Level 1, Level 2, Level 3, Ending | https://opengameart.org/content/5-chiptunes-action | Juhani Junkala | CC0 1.0 (the author's INFO.txt: "released under CC0 creative commons license. You can do anything you want with these tunes.") | No | `assets/audio/music/title.ogg`, `level1.ogg`, `level2.ogg`, `level3.ogg`, `ending.ogg`, `JUHANI_JUNKALA_INFO.txt` |
| Orbitron (variable weight) | https://github.com/google/fonts/tree/main/ofl/orbitron (upstream: https://github.com/theleagueof/orbitron) | Matt McInerney / The Orbitron Project Authors | SIL Open Font License 1.1 | Keep the copyright and license notice with the font; reserved font name "Orbitron" | `assets/fonts/Orbitron.ttf`, `assets/fonts/Orbitron_OFL.txt` |

## Download mirrors used

| Packs | Mirror | Revision |
|---|---|---|
| All Kenney packs above | https://github.com/series-ai/jam-ready-assets (directories `kenney-space-shooter-remastered`, `kenney-space-shooter-extension`, `kenney-explosion-pack`, `kenney-particle-pack`, `kenney-smoke-particles`, `kenney-planets`, `kenney-ui-pack-sci-fi`, `kenney-sci-fi-sounds`, `kenney-impact-sounds`, `kenney-interface-sounds`, `kenney-synth-voice-1`, `kenney-fonts`) | commit `88e1f81fe021d31420d606c5a38f99aeaa79a151` |
| Juhani Junkala music | https://github.com/skillmoph/academe-play-assets (`music__*` files with the author's `INFO.txt`) | `main` branch, fetched 2026-12-22 |
| Orbitron | https://github.com/google/fonts (`ofl/orbitron/`) | `main` branch, fetched 2026-12-22 |

## Original / generated content (no third-party license)

These are created by the game's own code at runtime and contain no third-party material:

- Nebula backgrounds (`game/background.py`): fractal noise, cached to the user data directory.
- Glow, orb and vignette textures (`game/assets.py`).
- Boss-warning alarm siren (`game/audio.py`): synthesized with numpy.
- Proximity mine graphics, shockwave rings, beams and HUD panels: drawn with pygame primitives.

## Not used

The files in `data/` came with the original prototype (`game.py`), and their sources and licenses are
not documented. Some look like stock imagery: `data/realistic-galaxy-background/` contains numeric-ID
`.ai/.eps` files of the kind used by stock-image sites. **None of the files in `data/` are used by HELIX
VANGUARD.** Remove that folder before distributing a build, or document its licenses first.

## Suggested credits line

> Art and sound effects by Kenney (kenney.nl), CC0. Music by Juhani Junkala, CC0. Orbitron font by The League of Moveable Type, SIL OFL 1.1.

## Web version (`web/`)
The RUN.world web build reuses the same assets listed above. The licenses are unchanged; only the file formats differ:
- **Sprites:** repacked into texture atlases (`web/public/assets/atlas/`).
- **Sounds and music:** sound effects converted from OGG to MP3 (`web/public/assets/audio/`). The web build's music (`web/public/assets/audio/music/`) is no longer the Juhani Junkala pack: it is an original soundtrack generated for this game with the RUN CLI (`rundot generate music`, ElevenLabs), trimmed, faded and loudness-matched; sources in `web/art/music/`.
- **Painted art:** ships, enemies, bosses, liveries, effects and backgrounds in `web/public/assets/ai/` and `web/public/assets/bg/` were generated for this game with RUN AI image generation from the creator's own HELIX ZERO concept sheet (prompts in `web/art/roster.json`).
- **Fonts:** copied unchanged (`web/public/assets/fonts/`). Orbitron remains under the SIL OFL 1.1; see `assets/licenses/`.
- **Generated in code:**
  - the portrait nebula backgrounds (`web/public/assets/bg/`)
  - the winter textures: gift boxes, snowball, snow caps and snowflakes
  - the glow and bullet textures
  - the store thumbnail (`web/public/thumbnail.jpg`), composed from the CC0 sprites above
- **Extra player ships.** `assets/sprites/player/playerShip{1,2,3}_{green,orange,red}.png` come from Kenney *Space Shooter Remastered* (CC0). They were fetched from the same `series-ai/jam-ready-assets` mirror (commit `88e1f81…`), each verified against its Git LFS SHA-256.
- **HELIX ZERO and the mythology/yuletide boss art** (`web/src/game/mythart.ts`) are original drawings generated in code.
