import list from "../../../rules/pyrevit-7.2.json";
import type { ListedCommand } from "./bridge";
import type { Issue } from "./checks";
import type { OfficeRule, Toolbar } from "./toolbar";

export const commands = list.officeRules.commands;
export const isCommon = (id: string) => commands.some((c) => c.id === id);
export const commandName = (id: string, name = "") => commands.find((c) => c.id === id)?.name ?? (name || id);

/** Commands whose name or place holds every word. Names that start with the search come first. */
export function search(all: ListedCommand[], query: string): ListedCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const rank = (c: ListedCommand) => { const n = c.name.toLowerCase(); return (isCommon(c.id) ? 0 : 1) + (n.startsWith(q) ? 0 : words.every((w) => n.includes(w)) ? 2 : 4); };
  return all.filter((c) => { const text = `${c.name} ${c.where}`.toLowerCase(); return words.every((w) => text.includes(w)); }).sort((a, b) => rank(a) - rank(b));
}
export const ruleId = (command: string) => `rule:${command}`;

/** A starting point the office can reword. */
const ideas: Record<string, string> = {
  ID_FILE_IMPORT: "Please link CAD files instead of importing them. Imported CAD slows the model down.",
  ID_INPLACE_COMPONENT: "Please use a loadable family instead. In-place families can't be reused in other projects.",
  ID_PURGE_UNUSED: "Purging can remove families the project still needs. Ask the BIM manager first.",
  ID_EDIT_PAINT: "Please set the finish in the wall or floor type instead, so schedules stay right.",
};
export const newRule = (command: string, name = ""): OfficeRule => ({ command, name: isCommon(command) ? "" : name, message: ideas[command] ?? "", link: "", stop: false, once: false });

const byCommand = (a: OfficeRule, b: OfficeRule) => (a.command < b.command ? -1 : 1);
/** Kept in one order, so putting a rule back the way it was counts as no change. */
export const setRule = (t: Toolbar, rule: OfficeRule): Toolbar => ({ ...t, rules: [...t.rules.filter((r) => r.command !== rule.command), rule].sort(byCommand) });
export const dropRule = (t: Toolbar, command: string): Toolbar => ({ ...t, rules: t.rules.filter((r) => r.command !== command) });

export const linkProblem = (link: string) => (!link || /^(https?:\/\/|\\\\|[a-z]:\\)\S/i.test(link) ? "" : "Start with https:// or \\\\server.");

export function checkRules(t: Toolbar): Issue[] {
  return t.rules.flatMap((r) => {
    const add = (level: Issue["level"], text: string): Issue => ({ id: ruleId(r.command), name: `${commandName(r.command, r.name)} rule`, level, text });
    return [
      ...(r.stop && /SAVE|SYNC|CLOSE|EXIT|RELINQUISH|UNDO/.test(r.command) ? [add("warn", "Stopping this command could cost staff their work. Let them carry on instead.")] : []),
      ...(r.message.trim() ? [] : [add("stop", "Write the message staff will see.")]),
      ...(linkProblem(r.link) ? [add("stop", "The guide must be a web address or a file path.")] : []),
      ...(/^[a-z]:\\/i.test(r.link) ? [add("warn", "The guide is on a drive letter. Other PCs may not have the same one, so use the \\\\server path.")] : []),
    ];
  });
}
