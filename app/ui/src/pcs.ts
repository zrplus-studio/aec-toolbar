import rules from "../../../rules/pyrevit-7.2.json";
import type { OfficeView } from "./bridge";

export type Audience = "test" | "everyone";
export interface Release {
  rev: number;
  date: string;
  by: string;
  note: string;
  audience: Audience;
  /** Script files read, and scripts that passed a test in Revit, before it went out. */
  checks?: { read: number; tested: number };
}

/** One small file per PC, written by the updater to a status folder the office owns. No user names. */
export interface Pc {
  name: string;
  test: boolean;
  rev: number;
  seen: string;
  /** The same moment, for sorting. */
  seenAt: string;
  daysAgo: number;
  revit: string;
  /** Empty when pyRevit is not installed. */
  pyrevit: string;
  allUsers?: boolean;
  error?: string;
}
export type PcState = "no-pyrevit" | "failed" | "old-pyrevit" | "quiet" | "waiting" | "ok";

const older = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => (v.match(/\d+/g) ?? []).map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  return false;
};
export const isOlder = older;
/** "7.2.0.26357+1709" is too long to read. */
export const shortVersion = (v: string) => (v.match(/^\d+\.\d+(\.\d+)?/) ?? [v])[0];

export const neededPyrevit = rules.pyrevit;
export const pyrevitState = (installed: string): "missing" | "old" | "ok" => (!installed ? "missing" : older(installed, neededPyrevit) ? "old" : "ok");

export const wantedRev = (pc: Pc, releases: Release[]) => releases.find((r) => pc.test || r.audience === "everyone")?.rev ?? 0;

export function pcState(pc: Pc, releases: Release[]): PcState {
  if (pyrevitState(pc.pyrevit) === "missing") return "no-pyrevit";
  if (pc.error) return "failed";
  if (pyrevitState(pc.pyrevit) === "old") return "old-pyrevit";
  if (pc.daysAgo > 14) return "quiet";
  return pc.rev === wantedRev(pc, releases) ? "ok" : "waiting";
}

export type PcSort = "status" | "name" | "rev" | "seen" | "revit" | "pyrevit" | "test";
const order: PcState[] = ["no-pyrevit", "failed", "old-pyrevit", "quiet", "waiting", "ok"];
export function sortPcs<T extends { pc: Pc; state: PcState }>(rows: T[], by: PcSort, down: boolean): T[] {
  const name = (a: T, b: T) => a.pc.name.localeCompare(b.pc.name, undefined, { numeric: true });
  const how: Record<PcSort, (a: T, b: T) => number> = {
    status: (a, b) => order.indexOf(a.state) - order.indexOf(b.state), name, rev: (a, b) => a.pc.rev - b.pc.rev, seen: (a, b) => a.pc.seenAt.localeCompare(b.pc.seenAt),
    revit: (a, b) => a.pc.revit.localeCompare(b.pc.revit), pyrevit: (a, b) => (older(a.pc.pyrevit, b.pc.pyrevit) ? -1 : older(b.pc.pyrevit, a.pc.pyrevit) ? 1 : 0), test: (a, b) => +b.pc.test - +a.pc.test,
  };
  return [...rows].sort((a, b) => (down ? -1 : 1) * how[by](a, b) || name(a, b));
}

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const daysAgo = (iso: string, now = new Date()) => Math.round((day(now) - day(new Date(iso))) / 86_400_000);
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const n = daysAgo(iso, now);
  return n === 0 ? `Today, ${time}` : n === 1 ? `Yesterday, ${time}` : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export const readPcs = (o: OfficeView): Pc[] =>
  o.pcs.map((p) => ({ name: p.pc, test: o.state.testPcs.some((t) => t.toLowerCase() === p.pc.toLowerCase()), rev: p.rev, seen: when(p.seen), seenAt: p.seen, daysAgo: daysAgo(p.seen), revit: p.revit.join(", "), pyrevit: p.pyrevit, allUsers: p.allUsers, error: p.error }));
