/** Roughly what a reference adds to a request. Four letters are about one token. */
export function amount(tokens: number, web: boolean): string {
  if (web) return "Only when opened";
  if (!tokens) return "Only what it reads";
  return `Up to ${(tokens < 1000 ? Math.ceil(tokens / 100) * 100 : Math.ceil(tokens / 500) * 500).toLocaleString("en-GB")} tokens`;
}
export interface NameProblem {
  name: string;
  line: number;
  sure: boolean;
  missing: string[];
  like?: string | null;
}
/** One Revit name to look at, in plain words. */
export function sayName(p: NameProblem, years: string[]): string {
  const where = p.missing.length === years.length ? years : p.missing;
  const revit = where.length > 1 ? `${where.slice(0, -1).join(", ")} or ${where.at(-1)}` : where[0];
  return `Line ${p.line}: ${p.name} ${p.sure ? `isn't in Revit ${revit}.` : `isn't a name Revit ${revit} uses. It may belong to another library.`}${p.like ? ` Did it mean ${p.like}?` : ""}`;
}
/** Asks the AI tool to put the names right. */
export const fixNames = (problems: NameProblem[], years: string[]) => `Check these names. Replace each one that is not real, and keep the rest of the script the same.\n${problems.map((p) => sayName(p, years)).join("\n")}`;
