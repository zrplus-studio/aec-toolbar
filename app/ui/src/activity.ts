import { version } from "../package.json";

export interface LogEntry {
  when: string;
  where: string;
  bad?: boolean;
  text: string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Removes paths, links and the given names. Paths can contain spaces, so it removes to the end of the phrase. */
export function redact(text: string, names: string[]): string {
  let out = text
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/\\\\[^\n",]+/g, "[network path]")
    .replace(/\b[a-z]:\\[^\n",]*/gi, "[path]");
  for (const n of names.filter((x) => x.trim()).sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(escape(n), "gi"), "[name]");
  return out;
}

export function report(log: LogEntry[], names: string[]): string {
  return [`AEC Toolbar ${version}, support report`, ...log.map((e) => `${e.when}  ${e.where}  ${e.bad ? "PROBLEM: " : ""}${e.text}`)].map((l) => redact(l, names)).join("\n");
}
