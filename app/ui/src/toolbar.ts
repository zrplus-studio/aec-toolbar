import rules from "../../../rules/pyrevit-7.2.json";

/** pyRevit stores "link" and "file" the same way: a .urlbutton whose hyperlink is opened by Windows. */
export type ButtonKind = "python" | "csharp" | "dynamo" | "link" | "file";
export type GroupKind = "stack" | "pulldown";

/** Matches ItemModel in app/core. Ids of saved items are their folder paths inside the toolbar. */
export interface RibbonButton {
  id: string;
  /** "other" is a pyRevit button this app shows and moves, but whose content it does not edit. */
  kind: ButtonKind | "other";
  name: string;
  tip: string;
  /** The picture itself as a data address, or empty. */
  icon: string;
  iconDark?: string;
  /** The script's file name, or the address a link opens. */
  target: string;
  /** A file, or a folder with a draft, to bring in at the next save. */
  source?: string;
  /** Changes whenever anything the button runs changes. */
  fileVersion: string;
  /** Its script is still the placeholder a new button gets. */
  starter?: boolean;
  suffix?: string;
}
export interface RibbonGroup {
  id: string;
  kind: GroupKind;
  name: string;
  tip: string;
  icon: string;
  iconDark?: string;
  suffix?: string;
  items: PanelItem[];
  hidden: RibbonItem[];
}
export interface Separator {
  id: string;
  kind: "separator";
  /** The layout line behind it: a separator, a slide-out, or a line pyRevit ignores. */
  entry?: string;
}
export type RibbonItem = RibbonButton | RibbonGroup;
export type PanelItem = RibbonItem | Separator;

export interface Tab {
  id: string;
  name: string;
}
export interface Panel {
  id: string;
  tab: string;
  name: string;
  /** The whole panel is hidden. */
  off?: boolean;
  items: PanelItem[];
  /** In the folder but missing from the panel's layout list, so pyRevit 7.2 does not show them. */
  hidden: RibbonItem[];
}
/** Matches OfficeRule in app/core. */
export interface OfficeRule {
  command: string;
  /** What Revit calls it. Empty for the common commands, which this app names. */
  name: string;
  message: string;
  link: string;
  /** The command can't go ahead. */
  stop: boolean;
  /** Quiet after they carry on, until Revit restarts. */
  once: boolean;
}
export interface Toolbar {
  tabs: Tab[];
  panels: Panel[];
  /** Changes when a file outside the buttons changes, such as a shared library. */
  shared: string;
  rules: OfficeRule[];
  /** Commands that already run a script somebody wrote by hand. */
  ownRules: string[];
  /** Models are counted after a sync or save. */
  health: boolean;
  /** Somebody's own script is where model health would go. */
  ownHealth: boolean;
}
export interface Place {
  parentId: string;
  index: number;
}
export interface Change {
  id: string;
  type: "added" | "removed" | "moved" | "renamed" | "edited" | "code" | "hidden" | "shown" | "rule";
  text: string;
}

export const isGroup = (i: PanelItem): i is RibbonGroup => i.kind === "stack" || i.kind === "pulldown";
export const isButton = (i: PanelItem): i is RibbonButton => i.kind !== "separator" && !isGroup(i);
const suffixes: Record<string, string> = rules.suffixes;
const folders: Record<string, string[]> = rules.folders;
export const suffixOf = (i: RibbonItem): string => i.suffix || suffixes[i.kind] || "";
export const isLightOnly = (i: RibbonItem) => !!i.icon && !i.iconDark;
export const isSlideout = (i: PanelItem) => i.kind === "separator" && !!i.entry?.includes(rules.markers.slideout);
/** Names can have line breaks, which read badly in a sentence. */
export const oneLine = (name: string) => name.replace(/\s+/g, " ").trim() || "Untitled";

const opensOnly = (b: RibbonButton) => b.kind === "link" || b.kind === "file";

const programs = /\.(exe|com|bat|cmd|ps1|msi|msix|vbs|js|wsf|hta|scr|lnk|reg)$/i;

/** "stop" must be fixed before publishing. "warn" is worth a look. */
export interface Problem {
  level: "stop" | "warn";
  text: string;
}
const stop = (text: string): Problem => ({ level: "stop", text });

/** Why a button's target will not work for staff, or undefined if it looks fine. */
export function targetProblem(b: RibbonButton): Problem | undefined {
  const t = b.target.trim();
  if (b.kind === "other") return undefined;
  if (b.kind === "link") return /^https?:\/\/[^\s/]+/i.test(t) ? undefined : stop("Enter a full web address, starting with https://.");
  if (b.kind === "file") {
    if (programs.test(t)) return stop("This would start a program. Choose a document or folder instead.");
    if (/^[a-z]:[\\/]/i.test(t)) return { level: "warn", text: "Check this drive letter is the same on every PC. A network path starting with \\\\ is safer." };
    return /^\\\\[^\\]+\\[^\\]+/.test(t) ? undefined : stop("Enter the full path, such as \\\\server\\BIM\\Manual.pdf.");
  }
  if (b.starter) return stop("Its script is still a placeholder. Write one, or choose a file.");
  const ending = { python: ".py", csharp: ".cs", dynamo: ".dyn" }[b.kind];
  return t.toLowerCase().endsWith(ending) ? undefined : stop(`Choose a ${ending} file.`);
}

/** Copies the lists and items but shares the pictures, so undo stays cheap. */
const cloneItem = <T extends PanelItem>(i: T): T => (isGroup(i) ? { ...i, items: i.items.map(cloneItem), hidden: i.hidden.map(cloneItem) } : { ...i });
const clone = (t: Toolbar): Toolbar => ({ ...t, tabs: t.tabs.map((x) => ({ ...x })), panels: t.panels.map((p) => ({ ...p, items: p.items.map(cloneItem), hidden: p.hidden.map(cloneItem) })) });

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
}

interface List {
  parentId: string;
  /** The panel or group these items belong to. */
  owner: string;
  kind: "panel" | GroupKind;
  suffix: string;
  panel: Panel;
  items: PanelItem[];
  /** Staff can't see these, because they or something around them is hidden. */
  hidden: boolean;
  /** This is itself a list of hidden items. */
  store: boolean;
}
const panelSuffix = folders[folders[rules.root][0]][0];

export function lists(t: Toolbar): List[] {
  const out: List[] = [];
  const walk = (at: Omit<List, "parentId" | "items" | "store">, items: PanelItem[], kept: RibbonItem[]) => {
    out.push({ ...at, parentId: at.owner, items, store: false });
    for (const i of items) if (isGroup(i)) walk({ ...at, owner: i.id, kind: i.kind, suffix: suffixOf(i) }, i.items, i.hidden);
    out.push({ ...at, parentId: `${at.owner}:hidden`, items: kept, hidden: true, store: true });
    for (const i of kept) if (isGroup(i)) walk({ ...at, owner: i.id, kind: i.kind, suffix: suffixOf(i), hidden: true }, i.items, i.hidden);
  };
  for (const p of t.panels) walk({ owner: p.id, kind: "panel", suffix: panelSuffix, panel: p, hidden: !!p.off }, p.items, p.hidden);
  return out;
}

export function find(t: Toolbar, id: string) {
  for (const l of lists(t)) {
    const index = l.items.findIndex((i) => i.id === id);
    if (index >= 0) return { ...l, index, item: l.items[index] };
  }
  return undefined;
}

/** The pulldown whose menu shows this item: the item itself, or the one it is in. Empty if staff can't see it. */
export function menuFor(t: Toolbar, id: string): string {
  const f = find(t, id);
  if (!f || f.hidden) return "";
  return f.item.kind === "pulldown" ? id : f.kind === "pulldown" ? f.owner : "";
}

/** pyRevit stacks need two or three items: a stack of one becomes a normal button, an empty one goes. */
function tidyStack(t: Toolbar, from: List) {
  if (from.kind !== "stack" || from.store) return;
  const f = find(t, from.owner);
  if (!f || !isGroup(f.item) || f.item.items.length >= rules.stack.min) return;
  f.items.splice(f.index, 1, ...f.item.items);
  f.panel.hidden.push(...f.item.hidden);
}

export function canPlace(t: Toolbar, item: PanelItem, parentId: string): boolean {
  const target = lists(t).find((l) => l.parentId === parentId && !l.store);
  if (!target) return false;
  if (item.kind === "separator") return target.kind !== "stack";
  if (!folders[target.suffix]?.includes(suffixOf(item))) return false;
  if (isGroup(item) && (item.id === parentId || contains(item, parentId))) return false;
  return target.kind !== "stack" || target.items.some((i) => i.id === item.id) || target.items.length < rules.stack.max;
}
const contains = (g: RibbonGroup, id: string): boolean => [...g.items, ...g.hidden].some((i) => i.id === id || (isGroup(i) && contains(i, id)));

/** Index counts positions in the list as it was before the move. */
export function move(t: Toolbar, id: string, to: Place): Toolbar {
  const next = clone(t);
  const from = find(next, id);
  if (!from || !canPlace(next, from.item, to.parentId)) return t;
  const target = lists(next).find((l) => l.parentId === to.parentId)!;
  from.items.splice(from.index, 1);
  const shift = from.items === target.items && from.index < to.index ? 1 : 0;
  target.items.splice(to.index - shift, 0, from.item);
  tidyStack(next, from);
  return next;
}

export function insert(t: Toolbar, item: PanelItem, to: Place): Toolbar {
  const next = clone(t);
  if (!canPlace(next, item, to.parentId)) return t;
  lists(next).find((l) => l.parentId === to.parentId)!.items.splice(to.index, 0, item);
  return next;
}

export function hide(t: Toolbar, id: string): Toolbar {
  const next = clone(t);
  const f = find(next, id);
  if (!f || f.store || f.item.kind === "separator") return t;
  f.items.splice(f.index, 1);
  const group = f.kind === "pulldown" ? find(next, f.owner)?.item : undefined;
  (group && isGroup(group) ? group.hidden : f.panel.hidden).push(f.item);
  tidyStack(next, f);
  return next;
}

export function show(t: Toolbar, id: string): Toolbar {
  const f = find(t, id);
  if (!f?.store) return t;
  // A stack may be full, so its hidden buttons come back to the panel.
  const home = lists(t).find((l) => l.parentId === (f.kind === "stack" ? f.panel.id : f.owner))!;
  return move(t, id, { parentId: home.parentId, index: home.items.length });
}

export function remove(t: Toolbar, id: string): Toolbar {
  const next = clone(t);
  const f = find(next, id);
  if (!f) return t;
  f.items.splice(f.index, 1);
  tidyStack(next, f);
  return next;
}

export function update(t: Toolbar, id: string, patch: Partial<Pick<RibbonButton, "name" | "tip" | "icon" | "iconDark" | "target" | "source" | "starter" | "fileVersion">>): Toolbar {
  const next = clone(t);
  const f = find(next, id);
  if (!f || f.item.kind === "separator") return t;
  Object.assign(f.item, patch);
  return next;
}

/** Joins a button with its right-hand neighbour, so small tools share one column. */
export function stackWithNext(t: Toolbar, id: string, stackId: string): Toolbar {
  const next = clone(t);
  const f = find(next, id);
  const right = f?.items[f.index + 1];
  if (!f || f.store || f.kind !== "panel" || !isStackable(f.item) || !right) return t;
  if (right.kind === "stack") {
    if (right.items.length >= rules.stack.max) return t;
    right.items.unshift(f.item);
    f.items.splice(f.index, 1);
    return next;
  }
  if (!isStackable(right)) return t;
  f.items.splice(f.index, 2, newStack(stackId, f.item, [f.item, right]));
  return next;
}
const isStackable = (i: PanelItem): i is RibbonItem =>
  i.kind !== "separator" && folders[suffixes.stack].includes(suffixOf(i));
const newStack = (id: string, base: RibbonItem, items: RibbonItem[]): RibbonGroup => ({ id, kind: "stack", name: `${oneLine(base.name)} stack`, tip: "", icon: "", items, hidden: [] });

export function canStack(t: Toolbar, id: string, ontoId: string): boolean {
  const from = find(t, id);
  const onto = find(t, ontoId);
  return !!from && !!onto && id !== ontoId && !onto.store && onto.kind === "panel" && isStackable(from.item) && isStackable(onto.item);
}

/** Makes a new stack from two items, in the place of the one dropped onto. */
export function stackOnto(t: Toolbar, id: string, ontoId: string, below: boolean, stackId: string): Toolbar {
  if (!canStack(t, id, ontoId)) return t;
  const next = clone(t);
  const from = find(next, id)!;
  const onto = find(next, ontoId)!;
  const item = from.item as RibbonItem;
  const base = onto.item as RibbonItem;
  from.items.splice(from.index, 1);
  onto.items.splice(onto.items.indexOf(base), 1, newStack(stackId, base, below ? [base, item] : [item, base]));
  tidyStack(next, from);
  return next;
}

export const addPanel = (t: Toolbar, tab: string, id: string, name: string): Toolbar => ({ ...t, panels: [...t.panels, { id, tab, name, items: [], hidden: [] }] });
export const updatePanel = (t: Toolbar, id: string, patch: Partial<Pick<Panel, "name" | "off">>): Toolbar => ({ ...t, panels: t.panels.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

/** Swaps a panel with the one beside it on the same tab. */
export function movePanel(t: Toolbar, id: string, by: -1 | 1): Toolbar {
  const p = t.panels.find((x) => x.id === id);
  const row = t.panels.filter((x) => x.tab === p?.tab && !x.off);
  const other = p && row[row.indexOf(p) + by];
  if (!p || p.off || !other) return t;
  return { ...t, panels: t.panels.map((x) => (x === p ? other : x === other ? p : x)) };
}

/** Takes in script changes made in other programs. Items waiting for a new file keep it. */
export function updateScripts(t: Toolbar, now: { shared: string; items: Record<string, { fileVersion: string; starter: boolean }> }): Toolbar {
  const next = { ...clone(t), shared: now.shared };
  for (const l of lists(next)) for (const i of l.items) if (isButton(i) && !i.source && now.items[i.id]) Object.assign(i, now.items[i.id]);
  return next;
}

/** After a save, items have new ids. This gives the published copy the same ones, so the two still compare. */
export function renameIds(t: Toolbar, ids: Record<string, string>): Toolbar {
  const to = (id: string) => ids[id] ?? id;
  const item = <T extends PanelItem>(i: T): T => (isGroup(i) ? { ...i, id: to(i.id), items: i.items.map(item), hidden: i.hidden.map(item) } : { ...i, id: to(i.id) });
  return { ...t, tabs: t.tabs.map((x) => ({ ...x, id: to(x.id) })), panels: t.panels.map((p) => ({ ...p, id: to(p.id), tab: to(p.tab), items: p.items.map(item), hidden: p.hidden.map(item) })) };
}

interface Flat {
  item: RibbonItem;
  parentId: string;
  panel: string;
  panelId: string;
  hidden: boolean;
}
function flatten(t: Toolbar): Map<string, Flat> {
  const out = new Map<string, Flat>();
  for (const l of lists(t))
    for (const item of l.items)
      if (item.kind !== "separator") out.set(item.id, { item, parentId: l.parentId, panel: oneLine(l.panel.name), panelId: l.panel.id, hidden: l.hidden });
  return out;
}

/** Fewest items that explain a new order: everything outside the longest run still in the old order. */
function reordered(before: string[], after: string[]): string[] {
  const common = after.filter((id) => before.includes(id));
  const pos = common.map((id) => before.indexOf(id));
  const best = pos.map(() => 1);
  const prev = pos.map(() => -1);
  let end = -1;
  pos.forEach((p, i) => {
    for (let j = 0; j < i; j++) if (pos[j] < p && best[j] + 1 > best[i]) [best[i], prev[i]] = [best[j] + 1, j];
    if (end < 0 || best[i] > best[end]) end = i;
  });
  const keep = new Set<string>();
  for (let i = end; i >= 0; i = prev[i]) keep.add(common[i]);
  return common.filter((id) => !keep.has(id));
}

/** What staff would notice between two versions of a toolbar. */
export function diff(before: Toolbar, after: Toolbar): Change[] {
  const a = flatten(before);
  const b = flatten(after);
  const out: Change[] = [];
  const add = (id: string, type: Change["type"], text: string) => out.push({ id, type, text });

  for (const x of after.tabs) {
    const old = before.tabs.find((y) => y.id === x.id);
    if (!old) add(x.id, "added", `${x.name} tab`);
    else if (old.name !== x.name) add(x.id, "renamed", `Tab ${old.name} is now ${x.name}`);
  }
  for (const x of before.tabs) if (!after.tabs.some((y) => y.id === x.id)) add(x.id, "removed", `${x.name} tab`);
  if (before.shared !== after.shared) add("shared", "code", "Files shared by several buttons changed");
  for (const p of after.panels) {
    const old = before.panels.find((q) => q.id === p.id);
    const name = oneLine(p.name);
    if (!old) { if (!p.off) add(p.id, "added", `${name} panel`); continue; }
    if (old.name !== p.name) add(p.id, "renamed", `Panel ${oneLine(old.name)} is now ${name}`);
    if (!!old.off !== !!p.off) add(p.id, p.off ? "hidden" : "shown", `${name} panel`);
  }
  for (const x of after.tabs) {
    const row = (t: Toolbar) => t.panels.filter((p) => p.tab === x.id && !p.off).map((p) => p.id);
    for (const id of reordered(row(before), row(after))) add(id, "moved", `${oneLine(after.panels.find((p) => p.id === id)!.name)} panel`);
  }
  const movedInPlace = new Set<string>();
  const oldLists = lists(before);
  for (const l of lists(after)) {
    const old = oldLists.find((o) => o.parentId === l.parentId);
    if (!old || l.hidden) continue;
    const plain = (items: PanelItem[]) => items.filter((i) => i.kind !== "separator").map((i) => i.id).join("\n");
    const lined = (items: PanelItem[]) => items.map((i) => (i.kind === "separator" ? `|${i.entry && i.entry !== `${rules.markers.separator}--` ? i.entry : ""}` : i.id)).join("\n");
    if (plain(old.items) === plain(l.items) && lined(old.items) !== lined(l.items)) add(`${l.owner}:lines`, "edited", `Separators in ${oneLine(l.panel.name)}`);
    reordered(old.items.filter((i) => i.kind !== "separator").map((i) => i.id), l.items.map((i) => i.id)).forEach((id) => movedInPlace.add(id));
  }
  for (const [id, now] of b) {
    if (now.item.kind === "stack") continue;
    const was = a.get(id);
    const name = oneLine(now.item.name);
    if (!was) {
      if (!now.hidden) add(id, "added", `${name} in ${now.panel}`);
      continue;
    }
    const panelToggled = was.panelId === now.panelId && !!before.panels.find((p) => p.id === was.panelId)?.off !== !!after.panels.find((p) => p.id === now.panelId)?.off;
    if (was.hidden !== now.hidden) { if (!panelToggled) add(id, now.hidden ? "hidden" : "shown", `${name} in ${now.panel}`); }
    else if (now.hidden) continue;
    else if (was.panelId !== now.panelId) add(id, "moved", `${name} from ${was.panel} to ${now.panel}`);
    else if (was.parentId !== now.parentId || movedInPlace.has(id)) add(id, "moved", `${name} within ${now.panel}`);
    if (now.hidden) continue;
    if (was.item.name !== now.item.name) add(id, "renamed", `${oneLine(was.item.name)} is now ${name}`);
    if (was.item.icon !== now.item.icon || (was.item.iconDark ?? "") !== (now.item.iconDark ?? "")) add(id, "edited", `${name} has a new icon`);
    if (was.item.tip !== now.item.tip) add(id, "edited", `${name} has a new description`);
    if (isButton(was.item) && isButton(now.item)) {
      const retargeted = was.item.target !== now.item.target;
      if (opensOnly(now.item)) retargeted && add(id, "edited", `${name} opens something different`);
      else if (retargeted || was.item.fileVersion !== now.item.fileVersion) add(id, "code", `${name} runs different content`);
    }
  }
  for (const [id, was] of a) if (!b.has(id) && was.item.kind !== "stack" && !was.hidden) add(id, "removed", `${oneLine(was.item.name)} from ${was.panel}`);
  const command = (r: OfficeRule) => rules.officeRules.commands.find((c) => c.id === r.command)?.name ?? (r.name || r.command);
  for (const r of after.rules) {
    const old = before.rules.find((x) => x.command === r.command);
    if (!old || !same(old, r)) add(`rule:${r.command}`, "rule", `${command(r)} ${r.stop ? "is stopped with a message" : "shows a message"}${old ? ", reworded or changed" : ""}`);
  }
  if (before.health !== after.health) add("health", "rule", `Model health is turned ${after.health ? "on" : "off"}`);
  for (const r of before.rules) if (!after.rules.some((x) => x.command === r.command)) add(`rule:${r.command}`, "rule", `${command(r)} no longer shows a message`);
  for (const p of before.panels) if (!p.off && !after.panels.some((q) => q.id === p.id)) add(p.id, "removed", `${oneLine(p.name)} panel`);
  return out;
}

export type Badge = "New" | "Updated";
/** pyRevit shows these from "highlight: new" and "highlight: updated" in bundle.yaml. */
export function badgesFor(changes: Change[]): Map<string, Badge> {
  const out = new Map<string, Badge>();
  for (const c of changes) {
    if (c.type === "added" || c.type === "shown") out.set(c.id, "New");
    else if ((c.type === "code" || c.type === "edited" || c.type === "renamed") && !out.has(c.id)) out.set(c.id, "Updated");
  }
  return out;
}
