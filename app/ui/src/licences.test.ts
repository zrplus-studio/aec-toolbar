import { describe, expect, it } from "vitest";
import core from "../../core/Core.csproj?raw";
import desktop from "../../desktop/Desktop.csproj?raw";
import updater from "../../updater/Updater.csproj?raw";
import daisyui from "../node_modules/daisyui/LICENSE?raw";
import lucide from "../node_modules/lucide-react/LICENSE?raw";
import react from "../node_modules/react/LICENSE?raw";
import tailwindcss from "../node_modules/tailwindcss/LICENSE?raw";
import pkg from "../package.json?raw";
import { licenceFiles, licenceText, parts } from "./licences";

describe("open source licences", () => {
  it("has a text for every part and a part for every text", () => {
    expect(parts.map((p) => p.file).sort()).toEqual([...licenceFiles].sort());
    for (const p of parts) expect(licenceText(p.file), p.name).toMatch(/copyright/i);
  });
  it("covers every package that ships", () => {
    // PrivateAssets packages and the other dev packages only help to build the app.
    const nuget = [core, desktop, updater].flatMap((x) => [...x.matchAll(/<PackageReference Include="([^"]+)"([^>]*)>/g)]).filter((m) => !m[2].includes("PrivateAssets")).map((m) => m[1]);
    const shipped = [...nuget, ...Object.keys(JSON.parse(pkg).dependencies), "daisyui", "tailwindcss"];
    expect(nuget.length).toBeGreaterThan(1);
    expect(shipped.filter((name) => !parts.some((p) => p.packages.includes(name)))).toEqual([]);
  });
  it("matches the versions in use", () => {
    for (const [file, text] of Object.entries({ react, lucide, daisyui, tailwindcss })) expect(licenceText(file), file).toBe(text.replace(/\r/g, "").trim());
  });
});
