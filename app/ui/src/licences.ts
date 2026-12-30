const texts = import.meta.glob<string>("../../../licences/*.txt", { query: "?raw", import: "default", eager: true });

export interface Part {
  name: string;
  /** What it does in this app. */
  use: string;
  licence: string;
  url: string;
  /** Its file in the licences folder, which also goes out with the app. */
  file: string;
  /** The packages it covers, so a test can tell when one is missing. */
  packages: string[];
}
export const parts: Part[] = [
  { name: ".NET", use: "Runs the app", licence: "MIT, with other notices", url: "https://github.com/dotnet/runtime", file: "dotnet", packages: [] },
  { name: "WebView2", use: "Shows the screens", licence: "BSD 3-Clause, with other notices", url: "https://developer.microsoft.com/microsoft-edge/webview2", file: "webview2", packages: ["Microsoft.Web.WebView2"] },
  { name: "YamlDotNet", use: "Reads toolbar settings", licence: "MIT", url: "https://github.com/aaubry/YamlDotNet", file: "yamldotnet", packages: ["YamlDotNet"] },
  { name: "React", use: "Builds the screens", licence: "MIT", url: "https://github.com/facebook/react", file: "react", packages: ["react", "react-dom", "scheduler"] },
  { name: "Lucide", use: "Icons in the app and for your buttons", licence: "ISC, and MIT for some icons", url: "https://github.com/lucide-icons/lucide", file: "lucide", packages: ["lucide-react"] },
  { name: "daisyUI", use: "Styles for buttons, menus and forms", licence: "MIT", url: "https://github.com/saadeghi/daisyui", file: "daisyui", packages: ["daisyui"] },
  { name: "Tailwind CSS", use: "Layout and colours", licence: "MIT", url: "https://github.com/tailwindlabs/tailwindcss", file: "tailwindcss", packages: ["tailwindcss"] },
  { name: "Instrument Sans", use: "The typeface for titles", licence: "SIL Open Font License 1.1", url: "https://github.com/Instrument/instrument-sans", file: "instrument-sans", packages: [] },
];
export const licenceFiles = Object.keys(texts).map((path) => path.split("/").at(-1)!.replace(".txt", ""));
export const licenceText = (file: string) => (texts[`../../../licences/${file}.txt`] ?? "").replace(/\r/g, "").trim();
