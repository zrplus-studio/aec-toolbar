import type { Pc, Release } from "./pcs";
import { hide, move, remove, update, type RibbonButton, type Toolbar } from "./toolbar";

/** Used by the tests only. The app always works on real toolbars. */

const b = (id: string, name: string, icon: string, tip: string, kind: RibbonButton["kind"] = "python", target?: string): RibbonButton => ({
  id, name, icon, iconDark: icon, tip, kind, fileVersion: "1",
  target: target ?? (kind === "dynamo" ? `${name}.dyn` : "script.py"),
});

const base: Toolbar = {
  shared: "1",
  rules: [],
  ownRules: [],
  health: false,
  ownHealth: false,
  tabs: [{ id: "tab", name: "HVA Tools" }],
  panels: [
    {
      id: "sheets", name: "Sheets", tab: "tab", hidden: [],
      items: [
        b("renumber", "Renumber Sheets", "ListOrdered", "Renumbers the selected sheets in order."),
        { ...b("issue", "Issue Set", "PackageCheck", "Exports the current issue set to PDF and DWG."), iconDark: undefined },
        { id: "s1", kind: "separator" },
        {
          id: "st1", kind: "stack", name: "Sheet helpers", icon: "", tip: "", hidden: [],
          items: [
            b("revs", "Add Revision", "Triangle", "Adds a revision to the selected sheets."),
            b("align", "Align Views", "AlignCenterVertical", "Lines up viewports across sheets."),
            b("index", "Sheet Index", "TableOfContents", "Opens the sheet index schedule."),
          ],
        },
      ],
    },
    {
      id: "model", name: "Model checks", tab: "tab", hidden: [],
      items: [
        b("health", "Model Health", "HeartPulse", "Checks warnings, file size and unplaced rooms."),
        b("doors", "Door Data", "DoorOpen", "Fills door parameters from the office standard.", "dynamo"),
        {
          id: "pd1", kind: "pulldown", name: "Clean Up", icon: "Eraser", iconDark: "Eraser", tip: "", hidden: [],
          items: [
            b("purge", "Purge Unused", "Trash2", "Removes unused families and types."),
            b("cad", "Find CAD Imports", "FileSearch", "Lists imported CAD files and where they are."),
          ],
        },
      ],
    },
    {
      id: "help", name: "Standards", tab: "tab", hidden: [],
      items: [
        b("bim", "BIM Manual", "BookOpen", "Opens the office BIM manual.", "link", "https://intranet.example/bim-manual"),
        b("templates", "Templates", "FolderOpen", "Opens the office template folder.", "file", "\\\\hva-files\\BIM\\Templates"),
        b("rooms", "Room Tags", "Tag", "Tags every untagged room in the view."),
      ],
    },
  ],
};

const rev3 = hide(base, "rooms");
const rev2 = move(rev3, "doors", { parentId: "help", index: 1 });
const rev1 = remove(update(rev2, "health", { name: "Model Check" }), "cad");

export const releases: (Release & { toolbar: Toolbar })[] = [
  { rev: 3, date: "9 Dec 2026", by: "Priya N.", note: "Door Data moved beside the other model checks.", audience: "everyone", toolbar: rev3 },
  { rev: 2, date: "18 Nov 2026", by: "Priya N.", note: "Added Find CAD Imports. Model Check is now Model Health.", audience: "everyone", toolbar: rev2 },
  { rev: 1, date: "2 Nov 2026", by: "Tom W.", note: "First office toolbar.", audience: "everyone", toolbar: rev1 },
];

/** The admin's working copy: one script has been edited since revision 3 was published. */
export const draft: Toolbar = (() => {
  const t = structuredClone(rev3);
  const renumber = t.panels[0].items[0] as RibbonButton;
  renumber.fileVersion = "2";
  return t;
})();

const pc = (name: string, revit: string, daysAgo: number, more: Partial<Pc> = {}): Pc => ({ name, revit, seen: "", seenAt: new Date(Date.UTC(2026, 11, 30 - daysAgo)).toISOString(), daysAgo, test: false, rev: 3, pyrevit: "7.2.0", ...more });
export const samplePcs: Pc[] = [
  pc("HVA-WS-01", "2026", 0, { test: true }),
  pc("HVA-WS-02", "2026", 0, { test: true }),
  pc("HVA-WS-05", "2026", 0),
  pc("HVA-WS-07", "2026", 0, { rev: 2, error: "The network folder could not be reached." }),
  pc("HVA-WS-09", "2024", 0, { rev: 2, pyrevit: "7.1.0" }),
  pc("HVA-LT-11", "2026", 21, { rev: 2 }),
  pc("HVA-LT-12", "2025", 2, { rev: 0, pyrevit: "" }),
];
