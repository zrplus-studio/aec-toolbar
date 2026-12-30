import file from "../../../CHANGELOG.md?raw";
import { version } from "../package.json";

export { version };
export interface Version {
  title: string;
  intro: string;
  points: string[];
}
export function readChangelog(md: string): Version[] {
  return md.replace(/\r/g, "").split(/^## /m).slice(1).map((part) => {
    const [title, ...rest] = part.trim().split("\n");
    const lines = rest.map((l) => l.trim()).filter(Boolean);
    return { title, intro: lines.filter((l) => !l.startsWith("- ")).join(" "), points: lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)) };
  });
}
export const changelog = readChangelog(file);
