import type { HealthPoint, ModelHistory } from "./bridge";

export type Measure = "warnings" | "size" | "cadImports" | "inPlace" | "unplacedRooms" | "looseViews";
/** More is worse for every one of these. "small" is a rise too small to matter. */
export const measures: { id: Measure; name: string; short: string; small: number; why: string }[] = [
  { id: "warnings", name: "Warnings", short: "warnings", small: 20, why: "Many warnings slow a model down and hide real problems." },
  { id: "size", name: "File size", short: "file size", small: 50 * 1024 * 1024, why: "Large files are slow to open and sync." },
  { id: "cadImports", name: "CAD imports", short: "CAD imports", small: 3, why: "Imported CAD adds line styles and weight. Link it instead." },
  { id: "inPlace", name: "In-place families", short: "in-place families", small: 3, why: "They can't be reused, and many of them slow a model." },
  { id: "unplacedRooms", name: "Unplaced rooms", short: "unplaced rooms", small: 5, why: "They still show in schedules." },
  { id: "looseViews", name: "Views not on sheets", short: "views not on sheets", small: 20, why: "Unused views make a model harder to find your way around." },
];

export interface Dot { t: number; v: number }
export const dots = (points: HealthPoint[], m: Measure): Dot[] => points.flatMap((p) => { const v = p[m]; return v == null ? [] : [{ t: Date.parse(p.at), v }]; });

/** The points in the range, plus the last one before it, so a quiet model still has a starting value. */
export function within(points: HealthPoint[], days: number, now = Date.now()): HealthPoint[] {
  if (!days) return points;
  const from = points.findIndex((p) => Date.parse(p.at) >= now - days * 86_400_000);
  return from < 0 ? points.slice(-1) : points.slice(Math.max(0, from - 1));
}

export interface Rise { measure: Measure; by: number; score: number }
/** What rose the most for its size, or null when nothing worth a look did. */
export function worst(points: HealthPoint[]): Rise | null {
  const all = measures.flatMap((m) => {
    const d = dots(points, m.id);
    const by = d.length > 1 ? d.at(-1)!.v - d[0].v : 0;
    return by >= m.small ? [{ measure: m.id, by, score: by / Math.max(d[0].v, m.small * 2) }] : [];
  });
  return all.sort((a, b) => b.score - a.score)[0] ?? null;
}
export const ranked = (models: ModelHistory[], days: number, now?: number) =>
  models.map((m) => { const points = within(m.points, days, now); return { ...m, points, rise: worst(points) }; })
    .sort((a, b) => (b.rise?.score ?? 0) - (a.rise?.score ?? 0) || a.name.localeCompare(b.name));

export type Sort = "rise" | "name" | "oldest" | "newest" | Measure;
export const sorts: { id: Sort; name: string }[] = [
  { id: "rise", name: "Biggest rise" }, { id: "name", name: "Name" }, { id: "newest", name: "Counted last" }, { id: "oldest", name: "Not counted for longest" },
  ...measures.map((m) => ({ id: m.id, name: m.id === "size" ? "Largest file" : `Most ${m.short}` })),
];
export const latest = (m: ModelHistory, id: Measure) => dots(m.points, id).at(-1)?.v ?? null;
/** Expects a list that is already ranked, so equal models keep that order. */
export function sorted<T extends ModelHistory>(list: T[], by: Sort): T[] {
  const at = (m: T) => Date.parse(m.points.at(-1)!.at);
  if (by === "rise") return list;
  if (by === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (by === "newest") return [...list].sort((a, b) => at(b) - at(a));
  if (by === "oldest") return [...list].sort((a, b) => at(a) - at(b));
  return [...list].sort((a, b) => (latest(b, by) ?? -1) - (latest(a, by) ?? -1));
}
/** Nothing was counted in the time shown, so a change can't be worked out. */
export const isQuiet = (m: ModelHistory, days: number, now = Date.now()) => days > 0 && Date.parse(m.points.at(-1)!.at) < now - days * 86_400_000;
/** Models with no count for so many months. */
export function idle<T extends ModelHistory>(models: T[], months: number, now = new Date()): T[] {
  const limit = new Date(now);
  limit.setMonth(limit.getMonth() - months);
  return models.filter((m) => Date.parse(m.points.at(-1)!.at) < limit.getTime()).sort((a, b) => a.points.at(-1)!.at.localeCompare(b.points.at(-1)!.at));
}

/** The largest rise from one check to the next, when it stands out. */
export function jump(d: Dot[], small: number): { by: number; t: number } | null {
  let best: { by: number; t: number } | null = null;
  for (let i = 1; i < d.length; i++) if (d[i].v - d[i - 1].v >= Math.max(small, best ? best.by + 1 : 0)) best = { by: d[i].v - d[i - 1].v, t: d[i].t };
  return best;
}

export function show(m: Measure, v: number): string {
  if (m !== "size") return Math.round(v).toLocaleString("en-GB");
  const mb = v / 1024 / 1024;
  return Math.abs(mb) >= 1000 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`;
}
export const date = (t: number, year = false) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });

/** Round values around the data. A flat line sits in the middle instead of looking like a cliff. */
export function scale(values: number[], unit = 1): { min: number; max: number; ticks: number[] } {
  const [low, high] = [Math.min(...values) / unit, Math.max(...values) / unit];
  const span = Math.max(high - low, high * 0.1, 4);
  const rough = span / 2;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * ten).find((n) => n >= rough && Number.isInteger(n))!;
  const min = Math.max(0, Math.floor((low - (span - (high - low)) / 2) / step) * step);
  const max = Math.max(Math.ceil(high / step) * step, min + step);
  const ticks: number[] = [];
  for (let v = min; v <= max; v += step) ticks.push(v * unit);
  return { min: min * unit, max: max * unit, ticks };
}
