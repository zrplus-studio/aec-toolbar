import type { Toolbar } from "./toolbar";
import type { Release } from "./pcs";

/** The Windows side is app/desktop/Api.cs. The page can only call the methods named there. */
interface Host {
  postMessage(message: unknown): void;
  addEventListener(type: "message", run: (e: { data: { id: number; result?: unknown; error?: string } }) => void): void;
}
const host = (globalThis as { chrome?: { webview?: Host } }).chrome?.webview;
export const connected = !!host;

const waiting = new Map<number, { yes(v: unknown): void; no(e: Error): void }>();
let count = 0;
host?.addEventListener("message", ({ data }) => {
  const w = waiting.get(data.id);
  waiting.delete(data.id);
  if (data.error !== undefined) w?.no(new Error(data.error));
  else w?.yes(data.result);
});

/** Resolves to undefined when the person closed a file or folder window without choosing. */
export function call<T = void>(method: string, args: unknown = {}): Promise<T> {
  if (!host) return Promise.reject(new Error("Open this page in the AEC Toolbar app."));
  return new Promise((yes, no) => {
    const id = ++count;
    waiting.set(id, { yes: yes as (v: unknown) => void, no });
    host.postMessage({ id, method, args });
  });
}
/** Tells the window whether to ask before it closes. No answer comes back. */
export const tellUnsaved = (unsaved: boolean) => host?.postMessage({ id: 0, method: "unsaved", args: unsaved });

export interface Settings {
  theme: "system" | "light" | "dark";
  /** The window is drawn bigger by Program.cs. */
  textSize: "normal" | "large" | "larger";
  ai: boolean;
  /** Which AI tool to open. Empty means the first one found. */
  assistant: string;
  hideSuggestion: boolean;
  badges: boolean;
  moreTools: boolean;
  recent: { path: string; name: string; office: string }[];
}
/** Someone else with the same toolbar open. */
export interface Colleague {
  name: string;
  pc: string;
  unsaved: boolean;
  /** The same person, on another PC. */
  me: boolean;
}
export interface Assistant {
  id: string;
  name: string;
  /** Who receives the script. */
  sentTo: string;
  /** For a service, whether a model is chosen. */
  found: boolean;
  /** app: started on the task. hand: opened, then the person points it at the draft. service: this app asks it and shows the answer. */
  kind: "app" | "hand" | "service";
  service?: { address: string; model: string; fixed: boolean; usual: string; hasKey: boolean; here: boolean };
}
/** Something an AI tool may look things up in. */
export interface Reference {
  id: string;
  name: string;
  about: string;
  /** Empty when it is on this PC. */
  address: string;
  on: boolean;
  /** False when this tool can't use it, or it is not on this PC. */
  works: boolean;
  /** 0 when it depends on what the tool reads. */
  tokens: number;
  own: boolean;
}
/** Programs that can open scripts. An empty path is Notepad. */
export interface Editors {
  chosen: { name: string; path: string };
  all: { name: string; path: string }[];
}
export interface Started {
  settings: Settings;
  thisPc: string;
  assistants: Assistant[];
  editors: Editors;
  launcher: boolean;
  links: { website: string; github: string; feedback: string; moreTools: string; sponsors: string; kofi: string };
}
export interface Session {
  path: string;
  toolbar: Toolbar;
  problems: { id: string; text: string }[];
  backups: { id: string; when: string }[];
  interrupted?: string;
  office: string;
  inRevit: boolean;
  /** After a save: where each item is now. */
  ids?: Record<string, string>;
}
export interface TestResult {
  state: "passed" | "failed" | "window" | "undo" | "session" | "closed" | "unknown";
  text: string;
  document: string;
  added: number;
  modified: number;
  deleted: number;
  output: string;
  notes: string[];
  when: string;
}
/** A changed file that can run, compared with the published version. */
export interface ReviewFile {
  path: string;
  /** The button it belongs to, or empty when several share it. */
  item: string;
  change: "added" | "changed" | "removed";
  before?: string;
  after?: string;
  text: boolean;
  key: string;
  risks: { text: string; lines: number[]; new: boolean }[];
  read: boolean;
  test?: TestResult;
}
/** A command from Revit's own list. Matches ListedCommand in app/core. */
export interface ListedCommand {
  id: string;
  name: string;
  /** Where it is on the ribbon. */
  where: string;
}
/** One look at a model. Null when Revit could not give the number. Matches HealthPoint in app/core. */
export interface HealthPoint {
  at: string;
  revit: string;
  size: number | null;
  warnings: number | null;
  cadImports: number | null;
  inPlace: number | null;
  unplacedRooms: number | null;
  looseViews: number | null;
}
export interface ModelHistory {
  id: string;
  name: string;
  /** One a day at most, oldest first. */
  points: HealthPoint[];
}
/** One fault in one button, added up over the office. Matches ButtonError in app/core. */
export interface ButtonError {
  button: string;
  /** The line that says what went wrong. */
  what: string;
  text: string;
  count: number;
  pcs: number;
  last: string;
  rev: number;
  revit: string[];
  runs: number;
}
export interface OfficeState {
  test?: { rev: number };
  everyone?: { rev: number };
  testPcs: string[];
  report: boolean;
  errors: boolean;
  pyrevit?: { version: string; audience: "test" | "everyone" };
}
export interface OfficeView {
  folder: string;
  releases: Release[];
  latest?: Toolbar;
  state: OfficeState;
  errors: { pcs: number; errors: ButtonError[] };
  models: ModelHistory[];
  /** Revisions whose files were deleted to save space. */
  withoutFiles: number[];
  pcs: { pc: string; rev: number; seen: string; revit: string[]; pyrevit: string; allUsers: boolean; error: string; log: string[] }[];
}
export interface PyRevit {
  installed: string;
  /** Each Revit on this PC and the pyRevit it loads. No version means none. */
  revit: { year: string; version: string; path: string }[];
  /** Which copy an update changes. */
  updates: "mine" | "everyone";
  revitOpen: boolean;
  copies: { name: string; path: string; version: string; used: boolean; canRemove: boolean }[];
  extensions: { name: string; on: boolean }[];
  canUpdate: boolean;
  canExtend: boolean;
  canConfigure: boolean;
  hasTool: boolean;
}
