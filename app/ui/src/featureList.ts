import readme from "../../../README.md?raw";

export interface FeatureGroup {
  title: string;
  points: string[];
}
/** The list in the README is the only one, so the app and GitHub always say the same. */
export function readFeatures(md: string): FeatureGroup[] {
  const section = md.replace(/\r/g, "").split(/^## Features$/m)[1]?.split(/^## /m)[0] ?? "";
  return section.split(/^### /m).slice(1).map((part) => {
    const [title, ...rest] = part.trim().split("\n");
    return { title, points: rest.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)) };
  });
}
export const features = readFeatures(readme);
