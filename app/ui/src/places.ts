/** What each place in app/desktop/Stored.cs is for. */
export interface Place {
  id: string;
  path: string;
  bytes: number;
  files: number;
}
export interface Meaning {
  name: string;
  what: string;
  /** The button that clears it, and the question it asks first. */
  clear?: { button: string; title: string; yes: string; body: string };
}
export const groups: { title: string; places: Record<string, Meaning> }[] = [
  {
    title: "This app, on this PC",
    places: {
      app: { name: "The app itself", what: "The program. It keeps none of your work here." },
      settings: { name: "Settings", what: "Your choices, the AI models you chose, where the window was, and the toolbars you opened. Small files beside it note the newest versions found online." },
      log: { name: "Log", what: "The last 500 things you did in the app.", clear: { button: "Clear", title: "Clear the log?", yes: "Clear the log", body: "The list on the Log screen from this app is deleted. You can't undo this." } },
      review: { name: "Scripts you read and tested", what: "Marks only, not the scripts." },
      aiKeys: { name: "Keys for AI services", what: "Locked by Windows, so only your account on this PC can read them. Remove one in Settings." },
      backups: { name: "Backups", what: "Your toolbar before each save. The newest 30 of each toolbar are kept.", clear: { button: "Keep only the newest", title: "Delete older backups?", yes: "Delete older backups", body: "Only the newest backup of each toolbar stays. The older ones are deleted, and you can't undo this." } },
      drafts: { name: "AI drafts", what: "Copies of scripts an AI tool worked on. They go after 30 days.", clear: { button: "Delete", title: "Delete the AI drafts?", yes: "Delete drafts", body: "Close your AI tool first. Drafts you have not used yet are lost, and you can't undo this." } },
      downloads: { name: "pyRevit installers", what: "Downloaded when you installed or updated pyRevit.", clear: { button: "Delete", title: "Delete the pyRevit installers?", yes: "Delete installers", body: "The installers are deleted. They are downloaded again if you need them. pyRevit itself stays." } },
      browser: { name: "Screen files", what: "Temporary files Windows needs to show this app." },
      launcher: { name: "Button in your Revit", what: "The button that opens this app. Turn it off in Settings." },
      pyrevit: { name: "pyRevit's settings", what: "This file belongs to pyRevit. The app added a folder to it so your toolbar or the app's button shows in Revit." },
    },
  },
  {
    title: "The office updater, on this PC",
    places: {
      updater: { name: "Updater for everyone", what: "Checks for a new revision when someone signs in. The set-up script put it here." },
      updaterMine: { name: "Updater for you", what: "Checks for a new revision when you sign in. The set-up script put it here." },
      installed: { name: "Published toolbar", what: "The copy that shows in Revit." },
      updaterLog: { name: "Updater log", what: "What the updater did." },
      modelCounts: { name: "Model counts", what: "Counts that wait for the next sign-in, and when each model was last counted." },
      errorNotes: { name: "Button runs", what: "pyRevit's notes for Button errors. They go after 30 days." },
    },
  },
  {
    title: "Your office folder",
    places: {
      releases: { name: "Revisions", what: "Every version you published. Delete old ones on Publish." },
      pcs: { name: "PC status", what: "One small file for each office PC. Remove PCs on Office PCs." },
      models: { name: "Model history", what: "Names, dates and counts. Remove models on Models." },
      errors: { name: "Button errors", what: "Turning Button errors off deletes them." },
      installer: { name: "pyRevit for office PCs", what: "Installers for the versions you approved." },
      editing: { name: "Who has the toolbar open", what: "The name and PC of each person who has it open in this app. Deleted when they close it." },
    },
  },
];

export function size(bytes: number): string {
  if (bytes < 1024) return "Under 1 KB";
  const units = ["KB", "MB", "GB"];
  let n = bytes / 1024, u = 0;
  while (n >= 1000 && u < 2) { n /= 1024; u++; }
  return `${n < 10 && u ? n.toFixed(1) : Math.round(n)} ${units[u]}`;
}

export const asText = (places: Place[]) =>
  groups.map((g) => ({ g, found: places.filter((p) => g.places[p.id]) })).filter((x) => x.found.length)
    .map(({ g, found }) => [g.title, ...found.map((p) => `${g.places[p.id].name}: ${p.path} (${size(p.bytes)})`)].join("\n")).join("\n\n");
