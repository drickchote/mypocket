import type { Range } from "./types";

/** Une intervalos sobrepostos ou encostados. Ignora intervalos vazios. */
export function unionRanges(ranges: Range[]): Range[] {
  const sorted = ranges.filter((r) => r.end > r.start).sort((a, b) => a.start - b.start);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      out.push({ ...r });
    }
  }
  return out;
}

/** Retira de `ranges` tudo o que estiver em `remove`. */
export function subtractRanges(ranges: Range[], remove: Range[]): Range[] {
  let current = unionRanges(ranges);
  for (const cut of unionRanges(remove)) {
    const next: Range[] = [];
    for (const r of current) {
      if (cut.end <= r.start || cut.start >= r.end) {
        next.push(r);
        continue;
      }
      if (cut.start > r.start) next.push({ start: r.start, end: cut.start });
      if (cut.end < r.end) next.push({ start: cut.end, end: r.end });
    }
    current = next;
  }
  return current;
}

/** Interseção de duas listas de intervalos. */
export function intersectRanges(a: Range[], b: Range[]): Range[] {
  const out: Range[] = [];
  for (const x of unionRanges(a)) {
    for (const y of unionRanges(b)) {
      const start = Math.max(x.start, y.start);
      const end = Math.min(x.end, y.end);
      if (end > start) out.push({ start, end });
    }
  }
  return unionRanges(out);
}

export function measure(ranges: Range[]): number {
  return ranges.reduce((sum, r) => sum + (r.end - r.start), 0);
}

/** Quanto de `ranges` já passou até `upTo` (minutos do dia). */
export function measureUpTo(ranges: Range[], upTo: number): number {
  return ranges.reduce((sum, r) => sum + Math.max(0, Math.min(r.end, upTo) - r.start), 0);
}

export function containsPoint(ranges: Range[], point: number): boolean {
  return ranges.some((r) => point >= r.start && point < r.end);
}
