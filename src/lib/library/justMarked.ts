const DAY = 86_400_000;
const NOON = DAY / 2;

/**
 * Marked by hand in the last day (the title page then asks "Watched it earlier?"). A day picked there, and every
 * import, sits at noon UTC plus season * 1000 + episode ms, so yesterday picked just now doesn't count as "today".
 * ponytail: a real mark landing in those 100 s after noon UTC reads as picked, add a column if that ever matters.
 */
export function isJustMarked(at: Date | null, now = Date.now()) {
  if (!at) return false;
  const ms = at.getTime();
  const sinceNoon = (((ms % DAY) + DAY) % DAY) - NOON;
  return ms > now - DAY && !(sinceNoon >= 0 && sinceNoon < 100_000);
}
