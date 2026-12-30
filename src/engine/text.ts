export function norm(s: string): string {
  return s.toLowerCase().replace(/[’‘`']/g, '').replace(/[.,!?;:"“”()\-–—_/]/g, ' ').replace(/\b(a|an|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

export function lev(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Typed term: case and punctuation are ignored; long words tolerate a small typo, acronyms must be exact. */
export function gradeTerm(input: string, accepted: string[]): { ok: boolean; note?: string } {
  const n = norm(input);
  if (!n) return { ok: false };
  if (accepted.some((a) => norm(a) === n || norm(a).replace(/ /g, '') === n.replace(/ /g, ''))) return { ok: true };
  for (const a of accepted) {
    const na = norm(a);
    const tol = /\d/.test(na) ? 0 : na.length >= 12 ? 2 : na.length >= 7 ? 1 : 0;
    if (tol && lev(na, n) <= tol) return { ok: true, note: `Small typo: it’s “${a}”` };
  }
  return { ok: false };
}

/** Typed command: spacing is ignored, everything else must match, because shells are case-sensitive. */
export function gradeCmd(input: string, accepted: string[]): boolean {
  const clean = (s: string) => s.trim().replace(/^[$#>]\s+/, '').replace(/^sudo\s+/, '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');
  return accepted.some((a) => clean(a) === clean(input));
}

export function shuffle<T>(arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const sample = <T>(arr: readonly T[], n: number): T[] => shuffle(arr).slice(0, n);
export const rand = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const randInt = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));
