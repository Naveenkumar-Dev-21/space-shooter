// Thin, failure-proof wrapper around the RUN.world SDK. Every call is optional: if the SDK is missing or a
// call rejects (local dev, offline), the game keeps running on in-memory fallbacks.
/* eslint-disable @typescript-eslint/no-explicit-any */

let api: any = null;
let ready = false;
const memStore = new Map<string, string>();
let storageReadable = true; // false after a failed read: never overwrite an unknown save

export interface LbEntry {
  rank: number | null;
  username: string;
  score: number;
  me?: boolean;
}

export const platform = {
  get available(): boolean {
    return ready && api !== null;
  },

  async init(): Promise<void> {
    try {
      const mod: any = await import("@series-inc/rundot-game-sdk/api");
      api = mod.default ?? mod.RundotGameAPI ?? null;
      ready = !!api;
    } catch (e) {
      console.warn("[platform] RUN SDK unavailable, using local fallbacks", e);
      api = null;
      ready = false;
    }
  },

  log(msg: string): void {
    try {
      if (api?.log) api.log(msg);
      else console.log(msg);
    } catch {
      /* ignore */
    }
  },

  event(name: string, payload?: Record<string, unknown>): void {
    try {
      api?.analytics?.recordCustomEvent(name, payload)?.catch?.(() => undefined);
    } catch {
      /* ignore */
    }
  },

  funnel(step: number, name: string): void {
    try {
      api?.analytics?.trackFunnelStep?.(step, name, "boot", 1)?.catch?.(() => undefined);
    } catch {
      /* ignore */
    }
  },

  // ---- storage ------------------------------------------------------------------------
  /** Returns null for "no save yet"; throws if the stored value cannot be read. */
  async load(key: string): Promise<string | null> {
    if (!api?.appStorage) return memStore.get(key) ?? null;
    try {
      return await api.appStorage.getItem(key);
    } catch (e) {
      storageReadable = false;
      throw e;
    }
  },

  async save(key: string, value: string): Promise<boolean> {
    memStore.set(key, value);
    if (!api?.appStorage || !storageReadable) return false;
    try {
      await api.appStorage.setItem(key, value);
      return true;
    } catch (e) {
      console.warn("[platform] save failed; will retry", e);
      return false;
    }
  },

  /** Params of the share link this session was opened from (null when it wasn't opened from one). */
  async launchParams(): Promise<Record<string, string> | null> {
    try {
      if (!api?.app?.resolveLaunchIntent) return null;
      const intent = await api.app.resolveLaunchIntent({ maxWaitMs: 800 });
      return intent?.kind === "share" && intent.params ? (intent.params as Record<string, string>) : null;
    } catch {
      return null;
    }
  },

  /** Pulse RUN's Vote button for our jam entry (or open the jam page). */
  async voteForJam(slug: string, gameId: string): Promise<boolean> {
    try {
      if (!api?.navigateToRunPage) return false;
      await api.navigateToRunPage({ page: "jam", slug, gameId });
      return true;
    } catch (e) {
      console.warn("[platform] vote navigation failed", e);
      return false;
    }
  },

  /** Every entry on a board (up to `maxPages` pages of 100), for community totals. */
  async allScores(mode: string, period: string, maxPages = 5): Promise<LbEntry[] | null> {
    if (!api?.leaderboard?.getPagedScores) return null;
    try {
      const out: LbEntry[] = [];
      let cursor: string | null | undefined = undefined;
      for (let i = 0; i < maxPages; i++) {
        const r: any = await api.leaderboard.getPagedScores({ mode, period, limit: 100, cursor });
        for (const e of r?.entries ?? []) out.push({ rank: e.rank, username: e.username || "pilot", score: e.score });
        cursor = r?.nextCursor;
        if (!cursor) break;
      }
      return out;
    } catch (e) {
      console.warn("[platform] community board query failed", e);
      return null;
    }
  },

  // ---- leaderboards -------------------------------------------------------------------
  async submitScore(mode: string, score: number, duration: number, meta: Record<string, unknown>): Promise<number | null> {
    if (!api?.leaderboard) return null;
    try {
      const r = await api.leaderboard.submitScore({
        score: Math.max(0, Math.floor(score)),
        duration: Math.max(10, Math.round(duration)),
        mode,
        metadata: meta,
      });
      return r?.accepted ? (r.rank ?? null) : null;
    } catch (e) {
      console.warn("[platform] submitScore failed", e);
      return null;
    }
  },

  async topScores(mode: string, period: string, limit = 10): Promise<{ entries: LbEntry[]; myRank: number | null } | null> {
    if (!api?.leaderboard) return null;
    try {
      const r = await api.leaderboard.getPodiumScores({ mode, period, topCount: limit, contextAhead: 2, contextBehind: 1 });
      const me = r?.context?.playerEntry?.profileId;
      const seen = new Set<string>();
      const entries: LbEntry[] = [];
      const push = (e: any) => {
        if (!e || seen.has(e.profileId)) return;
        seen.add(e.profileId);
        entries.push({ rank: e.rank, username: e.username || "pilot", score: e.score, me: e.profileId === me });
      };
      (r?.context?.topEntries ?? r?.entries ?? []).forEach(push);
      (r?.context?.beforePlayer ?? []).forEach(push);
      push(r?.context?.playerEntry);
      (r?.context?.afterPlayer ?? []).forEach(push);
      entries.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
      return { entries, myRank: r?.playerRank ?? null };
    } catch (e) {
      console.warn("[platform] leaderboard query failed", e);
      return null;
    }
  },

  // ---- device feel & sharing ----------------------------------------------------------
  haptic(style: "light" | "medium" | "heavy" | "success" | "warning" | "error"): void {
    try {
      api?.triggerHapticAsync?.(style)?.catch?.(() => undefined);
    } catch {
      /* ignore */
    }
  },

  async share(title: string, description: string, params: Record<string, string>): Promise<boolean> {
    if (!api?.social?.shareLinkAsync) return false;
    try {
      await api.social.shareLinkAsync({ shareParams: params, metadata: { title, description } });
      return true;
    } catch (e) {
      console.warn("[platform] share failed", e);
      return false;
    }
  },

  /** Share a picture of the run. Uses the RUN share sheet with the file when the host supports it, otherwise
   *  a tracked share link; outside RUN (local dev) the picture is downloaded. */
  async shareImage(blob: Blob, title: string, text: string, params: Record<string, string>): Promise<"file" | "link" | "download" | null> {
    try {
      if (api?.social) {
        const can = await api.social.canShareFileAsync?.().catch(() => null);
        if (can?.supported && api.social.shareFileAsync) {
          const r = await api.social.shareFileAsync({ data: blob, filename: "helix-vanguard.jpg", mimeType: "image/jpeg", title, text });
          return r?.cancelled ? null : "file";
        }
        return (await this.share(title, text, params)) ? "link" : null;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "helix-vanguard.jpg";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return "download";
    } catch (e) {
      console.warn("[platform] image share failed", e);
      return (await this.share(title, text, params)) ? "link" : null;
    }
  },

  safeArea(): { top: number; bottom: number; left: number; right: number } {
    try {
      const s = api?.system?.getSafeArea?.();
      if (s) return s;
    } catch {
      /* ignore */
    }
    return { top: 0, bottom: 0, left: 0, right: 0 };
  },

  onPause(cb: () => void): void {
    try {
      api?.lifecycles?.onPause?.(cb);
      api?.lifecycles?.onSleep?.(cb);
    } catch {
      /* ignore */
    }
  },
};
