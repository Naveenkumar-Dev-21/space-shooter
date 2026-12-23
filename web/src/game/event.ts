// Limited-time Christmas event (24-26 December 2026, the player's local time): the CHRISTMAS RAID mode, an event
// medal and the CANDY CANE livery. Add ?xmas=1 to the URL to switch it on outside those dates (testing).
import { save } from "../core/save";

export const XMAS_ID = "xmas2026";
const START = new Date(2026, 11, 24, 0, 0, 0); // local midnight, 24 Dec
const END = new Date(2026, 11, 27, 0, 0, 0); // local midnight, end of 26 Dec

const forced = (): boolean => {
  try {
    return new URLSearchParams(location.search).has("xmas");
  } catch {
    return false;
  }
};

export function xmasActive(now = new Date()): boolean {
  return forced() || (now >= START && now < END);
}
/** "1D 4H", "5H 12M" or "12M" until the event ends. */
export function xmasEndsIn(now = new Date()): string {
  const end = forced() && now >= END ? new Date(now.getTime() + 86400000) : END;
  const m = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d > 0 ? `${d}D ${h}H` : h > 0 ? `${h}H ${m % 60}M` : `${m % 60}M`;
}
/** Played at least one CHRISTMAS RAID run: the CANDY CANE livery is theirs to keep. */
export function xmasPlayed(): boolean {
  return !!save.data.events[XMAS_ID];
}
export function markXmasPlayed(day: string): boolean {
  if (save.data.events[XMAS_ID]) return false;
  save.data.events[XMAS_ID] = day;
  save.touch();
  return true;
}
