import { describe, expect, it } from "vitest";
import { brief } from "./Ai";
import { changelog, version } from "./changelog";
import { features } from "./featureList";
import { whoIsHere } from "./Others";
import { search as searchHelp, topics } from "./helpTopics";
import { check } from "./checks";
import { lines, parts } from "./diff";
import { idle, sorted, jump, ranked, scale, show, within, worst } from "./health";
import { asText, groups, size } from "./places";
import { sortPcs } from "./pcs";
import storedCode from "../../desktop/Stored.cs?raw";
import { buttonFor } from "./ButtonErrors";
import { checkRules, commands, dropRule, newRule, search, setRule } from "./officeRules";
import { diff, same } from "./toolbar";
import { draft as sample } from "./sample";
import { redact } from "./activity";
import { pcState, pyrevitState, when, type Release } from "./pcs";
import { draft, releases, samplePcs } from "./sample";
import { find, type RibbonButton, type Toolbar } from "./toolbar";

const edited = (fn: (t: Toolbar) => void) => { const t = structuredClone(draft); fn(t); return check(t); };
const button = (t: Toolbar, id: string) => find(t, id)!.item as RibbonButton;

describe("check before publishing", () => {
  it("only warns about the sample's missing dark icon", () => {
    expect(check(draft).map((i) => [i.id, i.level])).toEqual([["issue", "warn"]]);
  });
  it("stops on programs, missing or placeholder scripts and empty names, and warns about repeats", () => {
    expect(edited((t) => { button(t, "templates").target = "\\\\srv\\a\\x.bat"; })[0].level).toBe("stop");
    expect(edited((t) => { button(t, "health").target = ""; })[0].level).toBe("stop");
    expect(edited((t) => { button(t, "health").name = " "; })[0].text).toMatch(/name/);
    expect(edited((t) => { button(t, "health").starter = true; })[0].text).toMatch(/placeholder/);
    expect(edited((t) => { button(t, "issue").name = "renumber\nsheets "; }).find((i) => i.text.includes("same"))!.text).toMatch(/same name/);
  });
  it("ignores hidden buttons", () => {
    expect(edited((t) => { button(t, "rooms").target = ""; }).some((i) => i.id === "rooms")).toBe(false);
  });
});

describe("office status", () => {
  const next: Release[] = [{ ...releases[0], rev: 4, audience: "test" }, ...releases];
  const states = (r: Release[]) => samplePcs.map((p) => pcState(p, r));
  it("sorts PCs by what they need", () => {
    expect(states(releases).filter((s) => s === "ok")).toHaveLength(3);
    expect(states(releases)).toEqual(expect.arrayContaining(["failed", "no-pyrevit", "old-pyrevit", "quiet"]));
  });
  it("knows when pyRevit is missing, too old or new enough", () => {
    expect(["", "6.5.3", "7.1.0.26319+1907", "7.2.0.26357+1709", "7.10", "8.0"].map(pyrevitState)).toEqual(["missing", "old", "old", "ok", "ok", "ok"]);
  });
  it("only expects a test release on test PCs", () => {
    expect(samplePcs.filter((p) => pcState(p, next) === "waiting").every((p) => p.test)).toBe(true);
    expect(samplePcs.filter((p) => pcState(p, next) === "waiting")).toHaveLength(2);
  });
  it("writes dates people can read", () => {
    const now = new Date(2026, 11, 30, 12);
    expect([when(new Date(2026, 11, 30, 9, 5).toISOString(), now), when(new Date(2026, 11, 29, 23).toISOString(), now), when(new Date(2026, 11, 9).toISOString(), now)]).toEqual(["Today, 09:05", "Yesterday, 23:00", "9 Dec 2026"]);
  });
});

describe("support report", () => {
  it("removes paths, links and names", () => {
    const out = redact('Priya N. saved "C:\\Users\\Jo Smith\\a b.py", then \\\\srv\\BIM share\\x on hva-ws-07 https://intranet.example/p', ["Priya N.", "HVA-WS-07"]);
    for (const secret of ["Priya", "Smith", "srv", "share", "07", "intranet"]) expect(out).not.toContain(secret);
  });
});

describe("who has the toolbar open", () => {
  it("says who, where and whether they have saved", () => {
    const maya = { name: "Maya", pc: "WS-02", unsaved: false, me: false };
    expect(whoIsHere([])).toBe("");
    expect(whoIsHere([maya])).toBe("Maya has this toolbar open on WS-02. Agree who is editing before you save.");
    expect(whoIsHere([{ ...maya, unsaved: true }])).toContain("Maya is changing this toolbar on WS-02 and has not saved.");
    expect(whoIsHere([{ ...maya, me: true }])).toBe("You also have this toolbar open on WS-02. Finish there first.");
  });
});

describe("help", () => {
  it("links only to topics that exist, and never to itself", () => {
    const ids = topics.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of topics) for (const r of t.related ?? []) expect([t.id, ids.includes(r), r !== t.id]).toEqual([t.id, true, true]);
    for (const t of topics) expect([t.id, !!(t.steps || t.terms || t.notes)]).toEqual([t.id, true]);
  });
  it("finds topics by everyday words, best first", () => {
    const first = (q: string) => searchHelp(q)[0]?.topic.id;
    expect(first("font size")).toBe("look");
    expect(first("purge")).toBe("tidy");
    expect(first("uninstall")).toBe("stored");
    expect(first("roll back")).toBe("rollback");
    expect(first("Stack")).toBe("stack");
    expect(searchHelp("zzz")).toEqual([]);
    expect(searchHelp("  ")).toEqual([]);
  });
});

describe("feature list", () => {
  it("comes from the README as plain text", () => {
    expect(features.length).toBeGreaterThan(8);
    expect(features.every((g) => g.title && g.points.length > 1)).toBe(true);
    expect(features.flatMap((g) => g.points).filter((p) => /[*`\[\]<>]/.test(p))).toEqual([]);
  });
});

describe("version and changelog", () => {
  it("describes the current version first", () => {
    expect(changelog[0].title.startsWith(`${version} `)).toBe(true);
    expect(changelog[0].points.length).toBeGreaterThan(0);
  });
});

describe("what Claude Code is told", () => {
  const s = { id: "x", name: "Door Tool", panel: "Doors", tip: "", target: "", language: "Python" as const };
  it("keeps edits to a copy and passes on the request", () => {
    expect(brief("write", [s], " number doors ")).toMatch(/Request: number doors\nWork only on the copy/);
    expect(brief("review", [s, s], "")).toMatch(/Do not edit/);
  });
});

describe("reading what changed", () => {
  const short = (a: string, b: string) => lines(a, b).map((l) => ({ same: " ", added: "+", removed: "-" })[l.type] + l.n + l.text);
  it("shows the smallest set of changed lines", () => {
    expect(short("a\nb\nc\nd\n", "a\nx\nc\nd\ne\n")).toEqual([" 1a", "-2b", "+2x", " 3c", " 4d", "+5e"]);
    expect(short("", "a\nb")).toEqual(["+1a", "+2b"]);
    expect(short("a", "")).toEqual(["-1a"]);
    expect(short("a\na\nb", "a\nb")).toHaveLength(3);
  });
  it("always gives back both versions", () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let k = 0; k < 300; k++) {
      const make = () => Array.from({ length: next(12) }, () => "abc"[next(3)]);
      const [a, b] = [make(), make()];
      const all = lines(a.join("\n"), b.join("\n"));
      expect(all.filter((l) => l.type !== "added").map((l) => l.text)).toEqual(a);
      expect(all.filter((l) => l.type !== "removed").map((l) => l.text)).toEqual(b);
    }
  });
  it("leaves out long unchanged stretches", () => {
    const many = Array.from({ length: 50 }, (_, i) => `l${i}`);
    const shown = parts(lines(many.join("\n"), many.map((l, i) => (i === 10 || i === 40 ? "new" : l)).join("\n")));
    expect(shown.map((p) => p.length)).toEqual([8, 8]);
    expect(parts(lines("a", "a"))).toEqual([]);
  });
});

describe("office rules", () => {
  const cad = newRule("ID_FILE_IMPORT");
  it("shows as one change, and as none when put back", () => {
    const one = setRule(setRule(sample, cad), newRule("ID_EDIT_PAINT"));
    expect(diff(sample, one).map((c) => c.type)).toEqual(["rule", "rule"]);
    const changed = setRule(one, { ...cad, stop: true });
    expect(diff(one, changed).map((c) => c.text)).toEqual(["Import CAD is stopped with a message, reworded or changed"]);
    expect(same(setRule(changed, cad), one)).toBe(true);
    expect(diff(one, dropRule(one, cad.command)).map((c) => c.text)).toEqual(["Import CAD no longer shows a message"]);
  });
  it("must have a message and a guide that opens", () => {
    const issues = (patch: object) => checkRules(setRule(sample, { ...cad, ...patch })).map((i) => i.level);
    expect(issues({})).toEqual([]);
    expect(issues({ message: " " })).toEqual(["stop"]);
    expect(issues({ link: "guide.pdf" })).toEqual(["stop"]);
    expect(issues({ link: "P:\\\\guide.pdf" })).toEqual(["warn"]);
  });
  it("finds any Revit command, the likeliest first", () => {
    const all = [["ID_A", "Edit Wall Joins", "Modify"], ["ID_B", "Wall by Face", "Architecture"], ["ID_C", "Opening", "Architecture, Wall"], ["ID_FILE_IMPORT", "Import CAD", "Insert"]].map(([id, name, where]) => ({ id, name, where }));
    expect(search(all, "wall").map((c) => c.id)).toEqual(["ID_B", "ID_A", "ID_C"]);
    expect(search(all, "cad import")[0].id).toBe("ID_FILE_IMPORT");
    expect(search(all, " ")).toEqual([]);
    expect(newRule("ID_FILE_IMPORT", "x").name).toBe("");
    expect(diff(sample, setRule(sample, newRule("ID_B", "Wall by Face")))[0].text).toBe("Wall by Face shows a message");
  });
  it("advises against stopping a save", () => expect(checkRules(setRule(sample, { ...newRule("ID_REVIT_FILE_SAVE", "Save"), message: "x", stop: true })).map((i) => i.level)).toEqual(["warn"]));
  it("lists each command once", () => expect(new Set(commands.map((c) => c.id)).size).toBe(commands.length));
});

describe("button errors", () => {
  it("finds a button that moved, and does not guess between two", () => {
    const button = sample.panels[0].items.find((i) => i.kind === "python") as { id: string };
    const error = (id: string) => ({ button: id, what: "x", text: "", count: 1, pcs: 1, last: "2026-12-30", rev: 1, revit: [], runs: 1 });
    expect(buttonFor(sample, error(button.id))?.id).toBe(button.id);
    expect(buttonFor(sample, error(`Old.tab/Old.panel/${button.id}`))?.id).toBe(button.id);
    expect(buttonFor(sample, error("Old.tab/None.pushbutton"))).toBeUndefined();
  });
});

describe("model health", () => {
  const day = 86_400_000, now = Date.parse("2026-12-30T12:00:00Z");
  const p = (ago: number, warnings: number | null, size: number | null = null) => ({ at: new Date(now - ago * day).toISOString(), revit: "2026", warnings, size, cadImports: 0, inPlace: 0, unplacedRooms: 0, looseViews: 0 });
  it("puts the biggest rise first and calls small ones steady", () => {
    const models = [{ id: "a", name: "A", points: [p(20, 500), p(1, 510)] }, { id: "b", name: "B", points: [p(20, 100), p(1, 400)] }, { id: "c", name: "C", points: [p(20, 900), p(1, 1100)] }];
    expect(ranked(models, 30, now).map((m) => [m.id, m.rise?.by])).toEqual([["b", 300], ["c", 200], ["a", undefined]]);
    expect(worst([p(3, null), p(1, 90)])).toBeNull();
  });
  it("keeps the value a range starts with", () => {
    const points = [p(200, 1), p(100, 2), p(10, 3)];
    expect(within(points, 30, now).map((x) => x.warnings)).toEqual([2, 3]);
    expect(within(points, 5, now)).toHaveLength(1);
    expect(within(points, 0, now)).toHaveLength(3);
  });
  it("sorts by name, count or age, and puts unknown sizes last", () => {
    const models = [{ id: "a", name: "Tower 10", points: [p(300, 5)] }, { id: "b", name: "Tower 2", points: [p(2, 900, 10)] }, { id: "c", name: "Annex", points: [p(190, 40, 99)] }];
    const ids = (by: Parameters<typeof sorted>[1]) => sorted(models, by).map((m) => m.id).join("");
    expect([ids("name"), ids("warnings"), ids("size"), ids("oldest"), ids("newest"), ids("rise")]).toEqual(["cba", "bca", "cba", "acb", "bca", "abc"]);
  });
  it("finds models with no counts for months, oldest first", () => {
    const models = [{ id: "new", name: "", points: [p(400, 1), p(100, 1)] }, { id: "half", name: "", points: [p(190, 1)] }, { id: "year", name: "", points: [p(370, 1)] }];
    expect(idle(models, 6, new Date(now)).map((m) => m.id)).toEqual(["year", "half"]);
    expect(idle(models, 3, new Date(now))).toHaveLength(3);
    expect(idle(models, 24, new Date(now))).toHaveLength(0);
  });
  it("finds the biggest jump", () => {
    expect(jump([{ t: 1, v: 0 }, { t: 2, v: 30 }, { t: 3, v: 90 }, { t: 4, v: 95 }], 20)).toEqual({ by: 60, t: 3 });
    expect(jump([{ t: 1, v: 0 }, { t: 2, v: 3 }], 20)).toBeNull();
  });
  it("has round scales that hold the data", () => {
    for (const v of [[0, 0], [7, 7], [412, 438], [0, 1], [3, 1900], [99999, 100001]]) {
      const s = scale(v);
      expect(s.min <= v[0] && s.max >= v[1] && s.ticks.length > 1 && s.ticks.length < 6 && s.ticks.every(Number.isInteger)).toBe(true);
    }
    expect(show("size", 438 * 1024 * 1024)).toBe("438 MB");
  });
});

describe("stored data", () => {
  it("explains every place the Windows side lists, and clears only what it can", () => {
    const code = storedCode.slice(storedCode.indexOf("places ="), storedCode.indexOf("private static Place? Look"));
    const listed = [...code.matchAll(/\("([a-zA-Z]+)", /g)].map((m) => m[1]).sort();
    const explained = groups.flatMap((g) => Object.keys(g.places)).sort();
    expect(explained).toEqual(listed);
    const clears = [...storedCode.matchAll(/case "([a-zA-Z]+)"/g)].map((m) => m[1]).sort();
    expect(groups.flatMap((g) => Object.entries(g.places)).filter(([, m]) => m.clear).map(([id]) => id).sort()).toEqual(clears);
  });
  it("writes sizes and a plain list", () => {
    expect([size(10), size(2048), size(1_500_000), size(600 * 1024 * 1024), size(3 * 1024 ** 3)]).toEqual(["Under 1 KB", "2 KB", "1.4 MB", "600 MB", "3.0 GB"]);
    expect(asText([{ id: "log", path: "C:\\x", bytes: 2048, files: 1 }])).toBe("This app, on this PC\nLog: C:\\x (2 KB)");
  });
});

describe("office PCs", () => {
  it("sorts both ways and falls back to the name", () => {
    const rows = samplePcs.map((pc) => ({ pc, state: "ok" as const }));
    expect(sortPcs(rows, "seen", false)[0].pc.name).toBe("HVA-LT-11");
    expect(sortPcs(rows, "name", true)[0].pc.name).toBe("HVA-WS-09");
    expect(sortPcs(rows, "pyrevit", false).slice(0, 2).map((r) => r.pc.pyrevit)).toEqual(["", "7.1.0"]);
    expect(sortPcs(rows, "test", false).slice(0, 3).map((r) => r.pc.name)).toEqual(["HVA-WS-01", "HVA-WS-02", "HVA-LT-11"]);
  });
});

describe("help buttons", () => {
  it("lead only to topics that exist, with related topics that exist", () => {
    const code = Object.values(import.meta.glob("./*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>).join("\n");
    const used = [...code.matchAll(/<HelpLink topic="(\w+)"|\bhelp="(\w+)"/g)].map((m) => m[1] ?? m[2]);
    expect(used.length).toBeGreaterThan(30);
    expect(used.filter((id) => !topics.some((t) => t.id === id))).toEqual([]);
    expect(topics.flatMap((t) => t.related ?? []).filter((id) => !topics.some((t) => t.id === id))).toEqual([]);
  });
});
