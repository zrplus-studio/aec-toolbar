import { describe, expect, it } from "vitest";
import { badgesFor, canPlace, canStack, diff, find, stackOnto, hide, insert, isGroup, menuFor, move, movePanel, remove, renameIds, same, show, stackWithNext, targetProblem, update, updatePanel, updateScripts, type RibbonButton, type Toolbar } from "./toolbar";
import { readProducts } from "./products";

const b = (id: string): RibbonButton => ({ id, name: id.toUpperCase(), kind: "python", tip: "", icon: "X", target: "script.py", fileVersion: "1" });
const bar = (): Toolbar => ({
  shared: "",
  rules: [],
  ownRules: [],
  health: false,
  ownHealth: false,
  tabs: [{ id: "t", name: "T" }],
  panels: [
    { id: "p1", tab: "t", name: "One", hidden: [b("h")], items: [b("a"), b("b"), b("c"), { id: "st", kind: "stack", name: "st", tip: "", icon: "", hidden: [], items: [b("d"), b("e")] }] },
    { id: "p2", tab: "t", name: "Two", hidden: [], items: [{ id: "pd", kind: "pulldown", name: "PD", tip: "", icon: "X", hidden: [], items: [b("f")] }] },
  ],
});
const ids = (t: Toolbar, p = 0) => t.panels[p].items.map((i) => i.id);
const kinds = (x: ReturnType<typeof diff>) => x.map((c) => `${c.type}:${c.id}`);

describe("editing", () => {
  it("moves right and left within a panel", () => {
    expect(ids(move(bar(), "a", { parentId: "p1", index: 2 }))).toEqual(["b", "a", "c", "st"]);
    expect(ids(move(bar(), "c", { parentId: "p1", index: 0 }))).toEqual(["c", "a", "b", "st"]);
  });
  it("never changes the toolbar it was given", () => {
    const t = bar();
    move(t, "a", { parentId: "p2", index: 0 });
    expect(t).toEqual(bar());
  });
  it("limits a stack to three and allows reordering a full one", () => {
    const full = move(bar(), "a", { parentId: "st", index: 0 });
    expect(canPlace(full, b("z"), "st")).toBe(false);
    expect(move(full, "b", { parentId: "st", index: 0 })).toBe(full);
    expect(find(move(full, "a", { parentId: "st", index: 3 }), "a")!.index).toBe(2);
  });
  it("turns a stack of one back into a button", () => {
    expect(ids(remove(bar(), "d"))).toEqual(["a", "b", "c", "e"]);
  });
  it("moves buttons into, within and out of a pulldown", () => {
    const inside = (t: Toolbar) => { const i = find(t, "pd")!.item; return isGroup(i) ? i.items.map((x) => x.id) : []; };
    const two = move(bar(), "a", { parentId: "pd", index: 0 });
    expect(inside(two)).toEqual(["a", "f"]);
    expect(inside(move(two, "a", { parentId: "pd", index: 2 }))).toEqual(["f", "a"]);
    const out = move(two, "f", { parentId: "p1", index: 0 });
    expect([inside(out), ids(out)[0]]).toEqual([["a"], "f"]);
  });
  it("finds the menu that shows a button", () => {
    expect(["pd", "f", "a", "d", "h", "nope"].map((id) => menuFor(bar(), id))).toEqual(["pd", "pd", "", "", "", ""]);
  });
  it("refuses a pulldown inside itself or a stack inside a pulldown", () => {
    expect(canPlace(bar(), find(bar(), "pd")!.item, "pd")).toBe(false);
    expect(canPlace(bar(), find(bar(), "st")!.item, "pd")).toBe(false);
  });
  it("stacks neighbours", () => {
    const t = stackWithNext(bar(), "a", "new");
    expect(ids(t)).toEqual(["new", "c", "st"]);
    expect(find(t, "b")!.parentId).toBe("new");
    expect(find(stackWithNext(bar(), "c", "x"), "c")!.parentId).toBe("st");
  });
  it("stacks a button dropped onto another, above or below", () => {
    const above = stackOnto(bar(), "a", "c", false, "new");
    expect(ids(above)).toEqual(["b", "new", "st"]);
    expect([find(above, "a")!.index, find(above, "c")!.index]).toEqual([0, 1]);
    expect(find(stackOnto(bar(), "a", "c", true, "new"), "a")!.index).toBe(1);
  });
  it("stacks across panels and from hidden, and tidies the stack left behind", () => {
    expect(ids(stackOnto(bar(), "d", "a", true, "new"))).toEqual(["new", "b", "c", "e"]);
    expect(find(stackOnto(bar(), "h", "a", true, "new"), "h")!.parentId).toBe("new");
  });
  it("will not stack onto itself or a stack", () => {
    expect(canStack(bar(), "a", "a")).toBe(false);
    expect(canStack(bar(), "a", "st")).toBe(false);
  });
  it("hides and shows without losing the item", () => {
    const hidden = hide(bar(), "a");
    expect(find(hidden, "a")!.hidden).toBe(true);
    expect(ids(show(hidden, "a"))).toEqual(["b", "c", "st", "a"]);
  });
});

describe("real toolbars", () => {
  const pd = (t: Toolbar) => { const i = find(t, "pd")!.item; if (!isGroup(i)) throw new Error(); return i; };
  it("keeps a button hidden in its own pulldown, and shows it there again", () => {
    const t = hide(insert(bar(), b("g"), { parentId: "pd", index: 1 }), "f");
    expect([pd(t).items.map((i) => i.id), pd(t).hidden.map((i) => i.id)]).toEqual([["g"], ["f"]]);
    expect(pd(show(t, "f")).items.map((i) => i.id)).toEqual(["g", "f"]);
  });
  it("leaves other stacks alone and keeps what was hidden in a dissolved one", () => {
    const t = bar();
    t.panels[0].items.push({ id: "odd", kind: "stack", name: "", tip: "", icon: "", hidden: [], items: [b("x")] });
    const st = find(t, "st")!.item;
    if (isGroup(st)) st.hidden.push(b("y"));
    const next = remove(t, "d");
    expect(ids(next)).toEqual(["a", "b", "c", "e", "odd"]);
    expect(find(next, "y")!.parentId).toBe("p1:hidden");
  });
  it("allows separators in a pulldown but not in a stack", () => {
    expect([canPlace(bar(), { id: "s", kind: "separator" }, "pd"), canPlace(bar(), { id: "s", kind: "separator" }, "st")]).toEqual([true, false]);
  });
  it("reports separators, panels, shared files and renamed tabs", () => {
    expect(diff(bar(), insert(bar(), { id: "s", kind: "separator" }, { parentId: "p1", index: 1 })).map((c) => c.type)).toEqual(["edited"]);
    expect(diff(bar(), movePanel(bar(), "p2", -1))).toHaveLength(1);
    expect(kinds(diff(bar(), updatePanel(bar(), "p1", { off: true })))).toEqual(["hidden:p1"]);
    expect(kinds(diff(bar(), { ...bar(), shared: "2", tabs: [{ id: "t", name: "U" }] }))).toEqual(["renamed:t", "code:shared"]);
  });
  it("takes in script changes made elsewhere, but keeps a chosen file", () => {
    const now = { shared: "2", items: { a: { fileVersion: "9", starter: false }, b: { fileVersion: "9", starter: false } } };
    const t = updateScripts(update(bar(), "b", { source: "C:\\x.py", fileVersion: "chosen" }), now);
    expect(["a", "b", "c"].map((id) => (find(t, id)!.item as RibbonButton).fileVersion)).toEqual(["9", "chosen", "1"]);
  });
  it("still compares after a save gives items new ids", () => {
    const moved = move(bar(), "a", { parentId: "p2", index: 0 });
    const ids = { a: "p2/a" };
    expect(kinds(diff(renameIds(bar(), ids), renameIds(moved, ids)))).toEqual(["moved:p2/a"]);
    expect([same(bar(), bar()), same(bar(), moved)]).toEqual([true, false]);
  });
});

describe("change list", () => {
  it("is empty when nothing changed", () => expect(diff(bar(), bar())).toEqual([]));
  it("reports only the item that moved", () => {
    expect(kinds(diff(bar(), move(bar(), "a", { parentId: "p1", index: 3 })))).toEqual(["moved:a"]);
    expect(kinds(diff(bar(), move(bar(), "a", { parentId: "p2", index: 0 })))).toEqual(["moved:a"]);
  });
  it("reports adds, removals, renames, hides and shows", () => {
    expect(kinds(diff(bar(), insert(bar(), b("n"), { parentId: "p2", index: 0 })))).toEqual(["added:n"]);
    expect(kinds(diff(bar(), remove(bar(), "b")))).toEqual(["removed:b"]);
    expect(kinds(diff(bar(), update(bar(), "b", { name: "Z" })))).toEqual(["renamed:b"]);
    expect(kinds(diff(bar(), hide(bar(), "b")))).toEqual(["hidden:b"]);
    expect(kinds(diff(bar(), show(bar(), "h")))).toEqual(["shown:h"]);
  });
  it("flags changed scripts", () => {
    const t = bar();
    (t.panels[0].items[0] as RibbonButton).fileVersion = "2";
    expect(kinds(diff(bar(), t))).toEqual(["code:a"]);
  });
});

describe("what a button opens", () => {
  const p = (kind: RibbonButton["kind"], target: string) => targetProblem({ ...b("x"), kind, target })?.text;
  it("accepts scripts, graphs, links, files and folders", () => {
    expect([p("python", "script.py"), p("csharp", "script.cs"), p("dynamo", "Doors.dyn"), p("link", "https://a.example/x"), p("file", "\\\\srv\\BIM\\Manual.pdf"), p("file", "\\\\srv\\BIM")]).toEqual(Array(6).fill(undefined));
  });
  it("flags programs, local drives and wrong file types", () => {
    expect(p("file", "\\\\srv\\BIM\\setup.exe")).toMatch(/program/);
    expect(p("file", "C:\\BIM\\Manual.pdf")).toMatch(/drive letter/);
    expect(p("link", "javascript:alert(1)")).toMatch(/https/);
    expect(p("csharp", "script.py")).toMatch(/\.cs/);
  });
  it("does not ask for a script test when only a link changed", () => {
    const t = bar();
    Object.assign(t.panels[0].items[0], { kind: "link" });
    expect(kinds(diff(t, update(t, "a", { target: "https://b.example" })))).toEqual(["edited:a"]);
  });
});

describe("online product list", () => {
  it("drops unsafe links and unknown fields", () => {
    const [p] = readProducts({ products: [{ id: "x", name: "X", summary: "S", url: "javascript:alert(1)", image: "http://a.b/c.png", script: "bad" }] });
    expect(p).toEqual({ id: "x", name: "X", summary: "S", url: undefined, image: undefined });
  });
  it("survives a broken list", () => {
    expect(readProducts(null)).toEqual([]);
    expect(readProducts({ products: [null, { id: "x" }] })).toEqual([]);
  });
});

describe("badges", () => {
  it("marks new and updated buttons but not moved ones", () => {
    const t = update(insert(move(bar(), "a", { parentId: "p2", index: 0 }), b("n"), { parentId: "p2", index: 0 }), "b", { tip: "x" });
    expect([...badgesFor(diff(bar(), t))]).toEqual(expect.arrayContaining([["n", "New"], ["b", "Updated"]]));
    expect(badgesFor(diff(bar(), t)).has("a")).toBe(false);
  });
});
