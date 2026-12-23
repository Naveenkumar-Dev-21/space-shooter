// Sound effects with per-sound rate limiting and stereo pan, music crossfades, lazily-loaded tracks,
// and a synthesized boss siren (WebAudio).
import Phaser from "phaser";
import { save } from "./save";
import { VOICE_FILES } from "./voice_list";

type Sfx = [string[], number, number]; // files, volume, min interval
export const SFX: Record<string, Sfx> = {
  shoot_pulse: [["laserSmall_000", "laserSmall_001"], 0.16, 0.07],
  shoot_plasma: [["laserLarge_000", "laserLarge_002"], 0.22, 0.1],
  shoot_scatter: [["laserRetro_002", "laserRetro_000"], 0.2, 0.1],
  enemy_shoot: [["laserSmall_002", "laserSmall_003"], 0.12, 0.08],
  enemy_heavy: [["laserRetro_004"], 0.26, 0.12],
  sniper: [["laserLarge_002"], 0.45, 0.1],
  missile: [["thrusterFire_000"], 0.3, 0.08],
  hit: [["impactMetal_light_000", "impactMetal_light_002", "impactPlate_light_001"], 0.15, 0.05],
  armor: [["impactMetal_000", "impactMetal_002"], 0.2, 0.08],
  explode_small: [["explosionCrunch_000", "explosionCrunch_001", "explosionCrunch_002"], 0.36, 0.05],
  explode_big: [["explosionCrunch_003", "explosionCrunch_004", "lowFrequency_explosion_000"], 0.55, 0.1],
  explode_huge: [["lowFrequency_explosion_001"], 0.85, 0.2],
  rock: [["impactMining_002"], 0.3, 0.06],
  player_hit: [["impactGlass_light_001", "forceField_001"], 0.5, 0.15],
  shield_down: [["forceField_002"], 0.55, 0.5],
  dash: [["thrusterFire_003"], 0.4, 0.1],
  pickup: [["confirmation_002"], 0.5, 0.05],
  powerup: [["maximize_006"], 0.55, 0.05],
  bomb: [["lowFrequency_explosion_000"], 0.95, 0.3],
  laser_charge: [["computerNoise_000"], 0.35, 0.3],
  beam: [["forceField_000"], 0.5, 0.4],
  teleport: [["glitch_004"], 0.4, 0.1],
  ui_move: [["click_002"], 0.35, 0.03],
  ui_select: [["select_002"], 0.45, 0.05],
  ui_back: [["back_002"], 0.45, 0.05],
  ui_toggle: [["toggle_002"], 0.45, 0.03],
  ui_error: [["error_004"], 0.45, 0.1],
  wave: [["confirmation_004"], 0.45, 0.3],
  spawn: [["doorOpen_000"], 0.28, 0.3],
  snow: [["impactGlass_light_001"], 0.3, 0.05],
  gift: [["maximize_006", "confirmation_004"], 0.55, 0.1],
  voice_go: [["voice/go"], 0.75, 1],
  voice_ready: [["voice/prepare_yourself"], 0.75, 1],
  voice_powerup: [["voice/power_up"], 0.55, 1.5],
  voice_upgrade: [["voice/upgrade"], 0.55, 1.5],
  voice_levelup: [["voice/level_up"], 0.55, 1.5],
  voice_gameover: [["voice/game_over"], 0.85, 2],
  voice_victory: [["voice/mission_complete"], 0.85, 2],
  voice_failed: [["voice/mission_failed"], 0.85, 2],
  voice_highscore: [["voice/new_highscore"], 0.85, 2],
  voice_fight: [["voice/fight"], 0.75, 2],
  voice_final: [["voice/final_round"], 0.75, 2],
  voice_congrats: [["voice/congratulations"], 0.75, 2],
};

export const MUSIC: Record<string, string> = {
  title: "title",
  level1: "level1",
  level2: "level2",
  boss: "level3",
  ending: "ending",
};

/** Boss name -> voice clip prefix (clips are <prefix>_in and <prefix>_rage). */
const BOSS_VOICE: Record<string, string> = {
  "DREADNOUGHT VX-9": "dreadnought", "GEMINI TWINS": "gemini", "CITADEL ARRAY": "citadel", LEVIATHAN: "leviathan",
  "MIRAGE ENGINE": "mirage", "HIVE QUEEN": "hivequeen", "ARES-7 WARFRAME": "ares", "OMEGA SINGULARITY": "omega",
  ZEUS: "zeus", POSEIDON: "poseidon", HADES: "hades", ODIN: "odin", THOR: "thor", FENRIR: "fenrir",
  "SNOW GLOBE": "snowglobe", KRAMPUS: "krampus", "GLACIER MAW": "glaciermaw", "THE RED SLEIGH": "sleigh", "YULE STORM": "yulestorm",
};
/** Queue the boss voice clips (streamed after the title screen). */
export function loadBossVoices(scene: Phaser.Scene): void {
  for (const id of VOICE_FILES) if (!scene.cache.audio.exists("bossvo_" + id)) scene.load.audio("bossvo_" + id, `assets/audio/voice_boss/${id}.mp3`);
}

export function sfxFiles(): string[] {
  const s = new Set<string>();
  for (const v of Object.values(SFX)) v[0].forEach((f) => s.add(f));
  return [...s];
}

export class Audio {
  private last = new Map<string, number>();
  private time = 0;
  private music_?: Phaser.Sound.BaseSound;
  musicKey: string | null = null;
  private pending: string | null | undefined = undefined;
  private fadeOut = 0;
  private fadeIn = 0;
  private siren: AudioBuffer | null = null;
  private filter: BiquadFilterNode | null = null;
  /** 0 = clear, 1 = deep blizzard: music is low-passed so the storm sounds muffled. */
  muffle = 0;
  private muffleNow = 0;
  private riserT = -9;
  private duckT = 0;

  constructor(private scene: Phaser.Scene) {}

  private get sm(): Phaser.Sound.BaseSoundManager {
    return this.scene.sound;
  }

  sfxVol(): number {
    return save.data.settings.sfx;
  }

  musicVol(): number {
    return save.data.settings.music * 0.6;
  }

  play(key: string, vol = 1, pan?: number): void {
    const e = SFX[key];
    if (!e || this.sfxVol() <= 0) return;
    if (this.time - (this.last.get(key) ?? -9) < e[2]) return;
    this.last.set(key, this.time);
    const file = "sfx_" + e[0][Math.floor(Math.random() * e[0].length)];
    if (!this.scene.cache.audio.exists(file)) return;
    try {
      this.sm.play(file, { volume: e[1] * vol * this.sfxVol(), pan: pan === undefined ? 0 : (pan * 2 - 1) * 0.6 });
    } catch {
      /* audio locked until first touch */
    }
  }

  playSiren(): void {
    const sm = this.sm as Phaser.Sound.WebAudioSoundManager;
    const ctx = sm.context;
    if (!ctx || this.sfxVol() <= 0) return;
    try {
      if (!this.siren) {
        const sr = ctx.sampleRate;
        const dur = 2.4;
        const buf = ctx.createBuffer(1, Math.floor(sr * dur), sr);
        const d = buf.getChannelData(0);
        let ph = 0;
        for (let i = 0; i < d.length; i++) {
          const t = i / sr;
          const f = 520 + 260 * Math.sin(t * Math.PI * 2 * 0.85);
          ph += (f / sr) * Math.PI * 2;
          const env = Math.min(1, t * 8) * Math.min(1, (dur - t) * 4);
          d[i] = (Math.sin(ph) * 0.5 + Math.sign(Math.sin(ph)) * 0.18) * env * 0.5;
        }
        this.siren = buf;
      }
      const src = ctx.createBufferSource();
      src.buffer = this.siren;
      const g = ctx.createGain();
      g.gain.value = 0.35 * this.sfxVol();
      src.connect(g);
      g.connect(sm.destination);
      src.start();
    } catch {
      /* ignore */
    }
  }

  /** Switch music track with a crossfade. Tracks not loaded yet start as soon as they arrive. */
  music(key: string | null): void {
    if (key === this.musicKey) return;
    this.musicKey = key;
    this.pending = key;
    this.fadeOut = this.music_ ? 0.35 : 0;
  }

  refreshVolume(): void {
    const m = this.music_ as Phaser.Sound.WebAudioSound | undefined;
    if (m) m.setVolume(this.musicVol());
  }

  update(dt: number): void {
    this.time += dt;
    this.muffleNow += (this.muffle - this.muffleNow) * Math.min(1, dt * 1.5);
    if (this.filter) {
      // 18 kHz (open) down to ~700 Hz in a full whiteout
      const f = 18000 * Math.pow(700 / 18000, Math.min(1, this.muffleNow));
      this.filter.frequency.setTargetAtTime(f, this.filter.context.currentTime, 0.05);
    }
    const m = this.music_ as Phaser.Sound.WebAudioSound | undefined;
    if (this.pending !== undefined) {
      if (this.fadeOut > 0 && m) {
        this.fadeOut -= dt;
        m.setVolume(Math.max(0, this.fadeOut / 0.35) * this.musicVol());
        return;
      }
      const key = this.pending;
      const file = key ? "music_" + MUSIC[key] : null;
      if (file && !this.scene.cache.audio.exists(file)) {
        // stop the old track and wait for the new one to finish loading
        if (m) {
          m.stop();
          m.destroy();
          this.music_ = undefined;
        }
        return;
      }
      if (m) {
        m.stop();
        m.destroy();
        this.music_ = undefined;
      }
      this.pending = undefined;
      if (file) {
        try {
          const s = this.sm.add(file, { loop: true, volume: 0 }) as Phaser.Sound.WebAudioSound;
          this.routeMusic(s);
          s.play();
          this.music_ = s;
          this.fadeIn = 0.8;
        } catch {
          /* ignore */
        }
      }
      return;
    }
    if (this.fadeIn > 0 && m) {
      this.fadeIn = Math.max(0, this.fadeIn - dt);
      m.setVolume((1 - this.fadeIn / 0.8) * this.musicVol());
    } else if (m && this.duckT > 0) {
      // keep the music down while a boss is talking
      this.duckT -= dt;
      m.setVolume(this.musicVol() * (this.duckT > 0 ? 0.35 : 1));
    }
  }

  /** Send a music track through the shared low-pass filter instead of straight to the output. */
  private routeMusic(s: Phaser.Sound.WebAudioSound): void {
    try {
      const sm = this.sm as Phaser.Sound.WebAudioSoundManager;
      const ctx = sm.context;
      if (!ctx) return;
      if (!this.filter) {
        this.filter = ctx.createBiquadFilter();
        this.filter.type = "lowpass";
        this.filter.frequency.value = 18000;
        this.filter.Q.value = 0.7;
        this.filter.connect(sm.destination);
      }
      const n = s as unknown as { pannerNode?: AudioNode; spatialNode?: AudioNode; volumeNode: AudioNode };
      const out = n.pannerNode ?? n.spatialNode ?? n.volumeNode;
      out.disconnect();
      out.connect(this.filter);
    } catch {
      /* keep the default routing */
    }
  }

  /** Short synthesized cue; all tones go through one envelope so they never click. */
  private synth(build: (ctx: AudioContext, out: GainNode, t0: number) => number, vol: number): void {
    const sm = this.sm as Phaser.Sound.WebAudioSoundManager;
    const ctx = sm.context;
    if (!ctx || this.sfxVol() <= 0 || ctx.state !== "running") return;
    try {
      const out = ctx.createGain();
      out.gain.value = vol * this.sfxVol();
      out.connect(sm.destination);
      const end = build(ctx, out, ctx.currentTime);
      setTimeout(() => out.disconnect(), (end + 0.2) * 1000);
    } catch {
      /* ignore */
    }
  }

  /** Transformation sting: a fast rising sweep into a bright major chord. */
  transformSting(big = false): void {
    this.synth((ctx, out, t0) => {
      const sweep = ctx.createOscillator();
      const sg = ctx.createGain();
      sweep.type = "sawtooth";
      sweep.frequency.setValueAtTime(big ? 110 : 220, t0);
      sweep.frequency.exponentialRampToValueAtTime(big ? 880 : 1100, t0 + (big ? 0.45 : 0.22));
      sg.gain.setValueAtTime(0.0001, t0);
      sg.gain.exponentialRampToValueAtTime(0.25, t0 + 0.05);
      sg.gain.exponentialRampToValueAtTime(0.0001, t0 + (big ? 0.5 : 0.26));
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 3000;
      sweep.connect(lp).connect(sg).connect(out);
      sweep.start(t0);
      sweep.stop(t0 + (big ? 0.55 : 0.3));
      const at = t0 + (big ? 0.42 : 0.2);
      const len = big ? 1.1 : 0.45;
      for (const [i, f] of (big ? [261.6, 329.6, 392, 523.3] : [523.3, 659.3, 784]).entries()) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = i % 2 ? "triangle" : "square";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.09, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        o.connect(g).connect(out);
        o.start(at);
        o.stop(at + len + 0.05);
      }
      return (big ? 0.42 : 0.2) + len;
    }, big ? 0.6 : 0.4);
  }

  /** Rising warning tone that peaks exactly when a boss attack lands. */
  riser(dur: number): void {
    if (this.time - this.riserT < 0.6) return;
    this.riserT = this.time;
    const d = Math.max(0.3, Math.min(2.5, dur));
    this.synth((ctx, out, t0) => {
      const o = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sawtooth";
      o2.type = "sine";
      o.frequency.setValueAtTime(140, t0);
      o.frequency.exponentialRampToValueAtTime(900, t0 + d);
      o2.frequency.setValueAtTime(283, t0);
      o2.frequency.exponentialRampToValueAtTime(1810, t0 + d);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.14, t0 + d * 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.08);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(500, t0);
      lp.frequency.exponentialRampToValueAtTime(4000, t0 + d);
      o.connect(lp);
      o2.connect(lp);
      lp.connect(g).connect(out);
      o.start(t0);
      o2.start(t0);
      o.stop(t0 + d + 0.1);
      o2.stop(t0 + d + 0.1);
      return d + 0.1;
    }, 0.5);
  }

  /** A boss speaks: "in" when it arrives, "rage" at its final phase. The music ducks under the line. */
  bossLine(name: string, kind: "in" | "rage"): boolean {
    const id = BOSS_VOICE[name];
    const key = `bossvo_${id}_${kind}`;
    if (!id || this.sfxVol() <= 0 || !this.scene.cache.audio.exists(key)) return false;
    try {
      const s = this.sm.add(key, { volume: Math.min(1, 1.1 * this.sfxVol()) });
      s.once("complete", () => s.destroy());
      s.play();
      const dur = (s as Phaser.Sound.WebAudioSound).duration || 2.5;
      this.duckT = dur + 0.3;
      (this.music_ as Phaser.Sound.WebAudioSound | undefined)?.setVolume(this.musicVol() * 0.35);
      return true;
    } catch {
      return false;
    }
  }

  pauseAll(p: boolean): void {
    if (p) this.sm.pauseAll();
    else this.sm.resumeAll();
  }
}
