import { checkRules } from "./officeRules";
import { isButton, isGroup, isLightOnly, lists, oneLine, targetProblem, type Problem, type Toolbar } from "./toolbar";

export interface Issue extends Problem {
  id: string;
  name: string;
}

/** Looks for things staff would trip over. Hidden buttons are skipped because staff never see them. */
export function check(t: Toolbar): Issue[] {
  const out: Issue[] = [];
  const add = (id: string, name: string, level: Problem["level"], text: string) => out.push({ id, name: oneLine(name), level, text });
  const needsName = (id: string, name: string) => !name.trim() && add(id, name, "stop", "Give it a name.");

  for (const x of t.tabs) needsName(x.id, x.name);
  for (const l of lists(t)) {
    if (l.hidden) continue;
    if (l.kind === "panel") {
      needsName(l.panel.id, l.panel.name);
      if (!l.items.length) add(l.panel.id, l.panel.name, "warn", "This panel is empty, so Revit won't show it.");
    }
    const seen = new Set<string>();
    for (const item of l.items) {
      if (item.kind === "separator" || item.kind === "stack") continue;
      needsName(item.id, item.name);
      const key = oneLine(item.name).toLowerCase();
      if (item.name.trim() && seen.has(key)) add(item.id, item.name, "warn", "Another button here has the same name, so staff can't tell them apart.");
      seen.add(key);
      if (isGroup(item) && !item.items.length) add(item.id, item.name, "warn", "This pulldown is empty.");
      if (isLightOnly(item)) add(item.id, item.name, "warn", "Its icon has no dark version, so it is hard to see in dark Revit.");
      if (!isButton(item)) continue;
      const problem = targetProblem(item);
      if (problem) add(item.id, item.name, problem.level, problem.text);
      if (!item.tip.trim()) add(item.id, item.name, "warn", "Add a description so staff know what it does.");
    }
  }
  out.push(...checkRules(t));
  return out.sort((a, b) => Number(b.level === "stop") - Number(a.level === "stop"));
}

/** The same advice often applies to many buttons, so show it once with their names. */
export function grouped(issues: Issue[]): { level: Problem["level"]; text: string; items: Issue[] }[] {
  const out = new Map<string, { level: Problem["level"]; text: string; items: Issue[] }>();
  for (const i of issues) {
    const g = out.get(i.level + i.text) ?? { level: i.level, text: i.text, items: [] };
    g.items.push(i);
    out.set(i.level + i.text, g);
  }
  return [...out.values()];
}
