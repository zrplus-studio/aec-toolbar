import { useState } from "react";
import { Archive, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Braces, CirclePlay, Eye, EyeOff, FileCode, FlaskConical, FolderOpen, Link, Moon, Redo2, Save, TriangleAlert, Undo2, Workflow, type LucideIcon } from "lucide-react";
import { addPanel, find, hide, insert, isGroup, isLightOnly, isSlideout, lists, move, movePanel, oneLine, remove, show, stackOnto, stackWithNext, targetProblem, update, updatePanel, type Badge, type ButtonKind, type RibbonButton, type RibbonItem, type Toolbar } from "./toolbar";
import { call } from "./bridge";
import { darkVersion, drawIcon, Picture } from "./icons";
import { IconPicker } from "./IconPicker";
import { HelpLink, type Topic } from "./Help";
import type { AiTask } from "./Ai";
import type { Confirmation } from "./Dialogs";
import { tip } from "./Tips";
import { Ribbon } from "./Ribbon";

interface Props {
  toolbar: Toolbar;
  path: string;
  /** Every toolbar opened before, this one included. */
  toolbars: { path: string; name: string }[];
  onToolbar(path: string): void;
  /** The name of the program that opens scripts. */
  scriptEditor: string;
  saved: boolean;
  dark: boolean;
  badges: Map<string, Badge>;
  onDark(on: boolean): void;
  onBackups(): void;
  canUndo: boolean;
  canRedo: boolean;
  selected: string;
  onSelect(id: string): void;
  onChange(next: Toolbar): void;
  onUndo(): void;
  onRedo(): void;
  onSave(): void;
  inRevit: boolean;
  onTry(): void;
  problems: { id: string; text: string }[];
  /** Runs something that can fail, and shows the reason if it does. */
  onRun(job: () => Promise<void>): void;
  ai: boolean;
  onAi(task: AiTask, item: RibbonButton): void;
  onTest(item: RibbonButton): void;
  /** What to say about a button that fails in the office. */
  failing(item: RibbonButton): string;
  onFailing(): void;
  onConfirm(c: Confirmation): void;
}

const kindText: Record<RibbonItem["kind"], string> = {
  python: "Python script", csharp: "C# script", dynamo: "Dynamo graph", link: "Web link", file: "File or folder", other: "pyRevit button", stack: "Stack", pulldown: "Pulldown",
};
const addable: { kind: ButtonKind; sign: LucideIcon; icon: string; field: string; hint?: string; help: string }[] = [
  { kind: "python", sign: FileCode, icon: "PenTool", field: "Script", help: "Runs a .py script inside Revit." },
  { kind: "csharp", sign: Braces, icon: "Braces", field: "Script", help: "Runs a .cs script inside Revit. It must be written as a Revit command." },
  { kind: "dynamo", sign: Workflow, icon: "Workflow", field: "Dynamo graph", help: "Runs a .dyn graph you already have." },
  { kind: "link", sign: Link, icon: "Link", field: "Web address", hint: "Opens in the default browser.", help: "Opens a web page, such as your intranet." },
  { kind: "file", sign: FolderOpen, icon: "FolderOpen", field: "File or folder", hint: "Opens in its usual Windows app. Staff need access to it.", help: "Opens a PDF, template folder or any other file." },
];
let count = 0;
const newId = () => `new-${Date.now()}-${++count}`;

export function Editor(p: Props) {
  const { toolbar, selected, onSelect, onChange } = p;
  const [dragging, setDragging] = useState("");
  const [lastTab, setTab] = useState("");
  const hidden = lists(toolbar).filter((l) => l.store && !l.panel.off).flatMap((l) => l.items.map((item) => ({ item: item as RibbonItem, panel: l.panel, inside: l.kind === "pulldown" ? find(toolbar, l.owner)?.item : undefined })));
  const off = toolbar.panels.filter((x) => x.off);
  const found = find(toolbar, selected);
  const panel = toolbar.panels.find((x) => x.id === selected);
  // Follow the selection, for example after opening a problem from Publish.
  const tab = [found?.panel.tab ?? panel?.tab, lastTab, toolbar.tabs[0]?.id].find((id) => toolbar.tabs.some((x) => x.id === id)) ?? "";

  const add = (kind: ButtonKind | "pulldown" | "separator") => p.onRun(async () => {
    const id = newId();
    const host = found?.panel ?? panel ?? toolbar.panels.find((x) => x.tab === tab && !x.off);
    if (!host) throw new Error("Add a panel first. Buttons live in panels.");
    const pictures = kind === "separator" ? undefined : await drawIcon(kind === "pulldown" ? "Layers" : addable.find((a) => a.kind === kind)!.icon);
    // With a button in an open pulldown selected, the new one goes below it. A pulldown can't hold another.
    const place = found?.kind === "pulldown" && !found.hidden && kind !== "pulldown" ? { parentId: found.owner, index: found.index + 1 } : { parentId: host.id, index: found && found.kind === "panel" && !found.hidden && found.panel === host ? found.index + 1 : host.items.length };
    const item =
      kind === "separator" ? { id, kind }
      : kind === "pulldown" ? { id, kind, name: "New pulldown", tip: "", ...pictures!, items: [], hidden: [] }
      : { id, kind, name: "New button", ...pictures!, tip: "", target: kind === "link" ? "https://" : "", fileVersion: "new", starter: kind === "python" || kind === "csharp" };
    onChange(insert(toolbar, item, place));
    onSelect(id);
  });
  const newPanel = () => {
    const id = newId();
    onChange(addPanel(toolbar, tab, id, "New panel"));
    onSelect(id);
  };

  return (
    <main>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <h1 className="mr-auto text-xl">{oneLine(toolbar.tabs.find((x) => x.id === tab)?.name ?? "")} <HelpLink topic="move" /></h1>
        <label className="mr-3 flex items-center gap-2 text-sm" {...tip("Preview your icons in Revit's dark theme. This does not change Revit.")}><Moon size={15} aria-hidden /> Show in dark Revit <input type="checkbox" className="toggle toggle-sm" checked={p.dark} onChange={(e) => p.onDark(e.target.checked)} /></label>
        <button className="btn btn-ghost btn-sm" {...tip(p.inRevit ? "This toolbar shows in Revit on this PC. Click to stop that." : "Shows this toolbar in Revit on this PC only, so you can test it.")} onClick={p.onTry}><CirclePlay size={15} aria-hidden /> {p.inRevit ? "Stop showing in my Revit" : "Try in my Revit"}</button><HelpLink topic="try" />
        <button className="btn btn-ghost btn-sm" {...tip("Go back to the toolbar as it was before an earlier save.")} onClick={p.onBackups}><Archive size={15} aria-hidden /> Backups</button>
        <button className="btn btn-ghost btn-square btn-sm" aria-label="Undo" {...tip("Undo your last change")} disabled={!p.canUndo} onClick={p.onUndo}><Undo2 size={16} /></button>
        <button className="btn btn-ghost btn-square btn-sm" aria-label="Redo" {...tip("Put back what you undid")} disabled={!p.canRedo} onClick={p.onRedo}><Redo2 size={16} /></button>
        <span role="status" className="px-1 text-sm">{p.saved ? "All changes saved" : "Not saved yet"}</span>
        <button className="btn btn-primary btn-sm" {...tip("Saves your own copy. Staff see nothing until you publish.")} disabled={p.saved} onClick={p.onSave}><Save size={15} aria-hidden /> Save</button>
      </div>

      <Ribbon path={p.path} toolbars={p.toolbars} onToolbar={p.onToolbar} toolbar={toolbar} tab={tab} onTab={setTab} selected={selected} dragging={dragging} dark={p.dark} badges={p.badges} onSelect={onSelect} onDrag={setDragging} onMove={(id, to) => onChange(move(toolbar, id, to))}
        onStack={(id, onto, below) => { onChange(stackOnto(toolbar, id, onto, below, newId())); onSelect(id); }} onAddPanel={newPanel} />

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-[17rem_1fr]">
        <div className="space-y-8">
          <section>
            <h2 className="text-lg">Add to the ribbon <HelpLink topic="add" /></h2>
            <div className="mt-3 grid gap-1.5">
              {addable.map(({ kind, sign: Sign, help }) => (
                <button key={kind} {...tip(help)} className="btn justify-start bg-base-100 font-normal" onClick={() => add(kind)}><Sign size={16} aria-hidden /> {kindText[kind]}</button>
              ))}
              <div className="grid grid-cols-2 gap-1.5">
                <button className="btn btn-sm bg-base-100 font-normal" {...tip("One button that opens a list of others.")} onClick={() => add("pulldown")}>Pulldown</button>
                <button className="btn btn-sm bg-base-100 font-normal" {...tip("A thin line between buttons.")} onClick={() => add("separator")}>Separator</button>
              </div>
            </div>
          </section>
          <section>
            <h2 className="flex items-center gap-2 text-lg"><EyeOff size={17} aria-hidden /> Hidden in Revit <HelpLink topic="hidden" /></h2>
            <p className="mt-1 text-sm text-secondary">pyRevit 7.2 hides buttons that are in the folder but not in the layout. Drag one onto the ribbon, or show it here.</p>
            <ul className="mt-3 space-y-1.5">
              {hidden.map(({ item, panel: from, inside }) => (
                <li key={item.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", item.id); setDragging(item.id); }} onDragEnd={() => setDragging("")} className="flex cursor-grab items-center gap-2 rounded-field bg-base-100 py-1.5 pr-1.5 pl-3 text-sm">
                  <Picture item={item} tile size={18} />
                  <button className="flex-1 text-left" onClick={() => onSelect(item.id)}>{oneLine(item.name)}<span className="block text-xs text-secondary">{oneLine(from.name)}{inside && inside.kind !== "separator" && `, ${oneLine(inside.name)}`}</span></button>
                  <button className="btn btn-sm" aria-label={`Show ${oneLine(item.name)}`} onClick={() => { onChange(show(toolbar, item.id)); onSelect(item.id); }}>Show</button>
                </li>
              ))}
              {off.map((x) => (
                <li key={x.id} className="flex items-center gap-2 rounded-field bg-base-100 py-1.5 pr-1.5 pl-3 text-sm">
                  <button className="flex-1 text-left" onClick={() => onSelect(x.id)}>{oneLine(x.name)}<span className="block text-xs text-secondary">Whole panel</span></button>
                  <button className="btn btn-sm" aria-label={`Show the ${oneLine(x.name)} panel`} onClick={() => { onChange(updatePanel(toolbar, x.id, { off: false })); onSelect(x.id); }}>Show</button>
                </li>
              ))}
            </ul>
            {!hidden.length && !off.length && <p className="mt-3 text-sm">Nothing is hidden.</p>}
          </section>
          {p.problems.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold">{p.problems.length} {p.problems.length === 1 ? "thing" : "things"} to know about this toolbar</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 break-words">{p.problems.map((x) => <li key={x.id + x.text}>{x.text}</li>)}</ul>
            </details>
          )}
        </div>

        <section aria-label="Details" className="rounded-box bg-base-100 p-6">
          <Details {...p} />
        </section>
      </div>
    </main>
  );
}

function Details({ toolbar, scriptEditor, saved, selected, onSelect, onChange, onRun, ai, onAi, onTest, failing, onFailing, onConfirm }: Props) {
  const found = find(toolbar, selected);
  const panel = toolbar.panels.find((x) => x.id === selected);
  const drop = (id: string) => { onChange(remove(toolbar, id)); onSelect(""); };
  const askToDelete = (item: RibbonItem, hidden: boolean) => {
    const inside = isGroup(item) ? item.items.filter((i) => i.kind !== "separator").length + item.hidden.length : 0;
    onConfirm({
      title: `Delete ${oneLine(item.name)}?`,
      body: `${inside ? `The ${inside} ${inside === 1 ? "button" : "buttons"} inside will be deleted too. ` : ""}Its folder${isGroup(item) ? "" : " and everything in it"} will be removed from your toolbar the next time you save. You can undo this until you save, or restore a backup later.`,
      yes: "Delete",
      loses: true,
      onYes: () => drop(item.id),
      other: hidden ? undefined : { label: "Hide instead", run: () => onChange(hide(toolbar, item.id)) },
    });
  };

  const tab = toolbar.tabs.find((x) => x.id === selected);
  if (tab)
    return (
      <>
        <h2 className="text-xl">Toolbar tab</h2>
        <Field label="Tab name" hint="Use your office name. Our name never appears here.">
          <input className="input w-full max-w-sm" value={tab.name} onChange={(e) => onChange({ ...toolbar, tabs: toolbar.tabs.map((x) => (x === tab ? { ...x, name: e.target.value } : x)) })} />
        </Field>
      </>
    );
  if (panel) {
    const full = panel.items.length + panel.hidden.length > 0;
    const beside = (by: -1 | 1) => movePanel(toolbar, panel.id, by);
    return (
      <>
        <h2 className="text-xl">Panel</h2>
        <Field label="Panel name">
          <input className="input w-full max-w-sm" value={panel.name} onChange={(e) => onChange(updatePanel(toolbar, panel.id, { name: e.target.value }))} />
        </Field>
        <div className="mt-6 flex flex-wrap gap-2">
          {!panel.off && <button className="btn btn-sm" disabled={beside(-1) === toolbar} onClick={() => onChange(beside(-1))}><ArrowLeft size={15} aria-hidden /> Left</button>}
          {!panel.off && <button className="btn btn-sm" disabled={beside(1) === toolbar} onClick={() => onChange(beside(1))}>Right <ArrowRight size={15} aria-hidden /></button>}
          <button className="btn btn-sm" onClick={() => onChange(updatePanel(toolbar, panel.id, { off: !panel.off }))}>{panel.off ? <Eye size={15} aria-hidden /> : <EyeOff size={15} aria-hidden />} {panel.off ? "Show in Revit" : "Hide in Revit"}</button>
          <button className="btn btn-sm text-error" disabled={full} onClick={() => onConfirm({ title: `Delete the ${oneLine(panel.name)} panel?`, body: "It is empty, so no buttons are lost. You can undo this until you save.", yes: "Delete panel", loses: true, onYes: () => { onChange({ ...toolbar, panels: toolbar.panels.filter((x) => x !== panel) }); onSelect(""); } })}>Delete panel</button>
        </div>
        {full && <p className="mt-2 text-sm text-secondary">To delete it, move or delete its buttons first, including hidden ones.</p>}
      </>
    );
  }
  if (!found)
    return (
      <>
        <h2 className="text-xl">Pick something on the ribbon</h2>
        <p className="mt-2 max-w-prose">Select a button, panel or tab to change it. Drag buttons to move them, or drop one onto the middle of another to stack them. <HelpLink topic="stack" /></p>
      </>
    );

  const { item, index, items, owner, store } = found;
  const parentId = owner;
  const shift = (by: -1 | 2) => onChange(move(toolbar, item.id, { parentId, index: index + by }));
  const arrows = !store && (
    <>
      <button className="btn btn-sm" disabled={index === 0} onClick={() => shift(-1)}>{found.kind === "panel" ? <><ArrowLeft size={15} aria-hidden /> Left</> : <><ArrowUp size={15} aria-hidden /> Up</>}</button>
      <button className="btn btn-sm" disabled={index === items.length - 1} onClick={() => shift(2)}>{found.kind === "panel" ? <>Right <ArrowRight size={15} aria-hidden /></> : <>Down <ArrowDown size={15} aria-hidden /></>}</button>
    </>
  );
  if (item.kind === "separator")
    return (
      <>
        <h2 className="text-xl">{isSlideout(item) ? "Slide-out" : "Separator"}</h2>
        {isSlideout(item) && <p className="mt-2 max-w-prose">Buttons after this sit in the part that slides out when staff click the panel name.</p>}
        <div className="mt-4 flex gap-2">{arrows}<button className="btn btn-sm" onClick={() => drop(item.id)}>Delete</button></div>
      </>
    );

  const parent = found.kind === "panel" ? undefined : find(toolbar, parentId);
  const about = addable.find((a) => a.kind === item.kind);
  const problem = isGroup(item) ? undefined : targetProblem(item);
  const script = item.kind === "python" || item.kind === "csharp" || item.kind === "dynamo";
  const isNew = item.id.startsWith("new-");
  const choose = () => onRun(async () => {
    const source = await call<string | undefined>("pickScript", { kind: item.kind });
    if (!source) return;
    onChange(update(toolbar, item.id, item.kind === "file" ? { target: source } : { source, target: source.split("\\").at(-1)!, starter: false, fileVersion: `chosen ${Date.now()}` }));
  });
  const stacked = stackWithNext(toolbar, item.id, newId());
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Picture item={item} tile size={34} />
        <div className="mr-auto">
          <h2 className="text-xl">{oneLine(item.name)}</h2>
          <p className="text-sm text-secondary">{kindText[item.kind]} in {parent && parent.item.kind === "pulldown" ? `${oneLine(parent.item.name)}, ` : ""}{oneLine(found.panel.name)}{found.hidden && ". Hidden"}</p>
        </div>
        {arrows}
      </div>
      {!isGroup(item) && failing(item) && <p className="alert alert-warning mt-4 text-sm"><span>{failing(item)} <button className="link" onClick={onFailing}>See the error</button></span></p>}

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Field label="Name" hint={item.kind === "stack" ? "Only you see this. Revit doesn't show stack names." : "Press Enter to put part of it on a second line."}><textarea className="textarea min-h-0 w-full resize-none" rows={Math.max(1, item.name.split("\n").length)} value={item.name} onChange={(e) => onChange(update(toolbar, item.id, { name: e.target.value }))} /></Field>
        {!isGroup(item) && about && (
          <Field label={about.field} hint={about.hint ?? (item.source ? "Copied into your toolbar when you save." : undefined)}>
            {script ? <p className="text-sm break-all">{item.target || (item.starter ? "A placeholder is added when you save." : "None chosen yet.")}</p> : <input className="input w-full" value={item.target} aria-describedby={problem ? "target-problem" : undefined} onChange={(e) => onChange(update(toolbar, item.id, { target: e.target.value }))} />}
            {item.kind !== "link" && (
              <div className="mt-1 flex flex-wrap gap-2">
                <button className="btn btn-sm" onClick={choose}>Choose file</button>
                {(item.kind === "python" || item.kind === "csharp") && !isNew && !item.source && <button className="btn btn-sm" {...tip("Opens the script in the editor you chose in Settings. Changes there count at once, with no need to save here.")} onClick={() => onRun(() => call("editScript", { id: item.id }))}>Edit in {scriptEditor}</button>}
                {item.kind === "python" && !isNew && !item.source && !item.starter && <button className="btn btn-sm" disabled={!saved} {...tip(saved ? "Runs it in your open model, then undoes the changes." : "Save first, then test.")} onClick={() => onTest(item)}><FlaskConical size={15} aria-hidden /> Test in Revit</button>}
              </div>
            )}
            {problem && <p id="target-problem" className="mt-1 flex gap-2 text-sm"><TriangleAlert size={16} className="mt-0.5 shrink-0 text-error" aria-hidden />{problem.text}</p>}
          </Field>
        )}
      </div>
      {item.kind !== "stack" && (
        <Field label="Description" hint="Staff see this when they point at the button.">
          <textarea className="textarea w-full" rows={2} value={item.tip} onChange={(e) => onChange(update(toolbar, item.id, { tip: e.target.value }))} />
        </Field>
      )}
      {item.kind !== "stack" && <Field label="Icon">
        {isLightOnly(item) && (
          <p className="mb-2 flex flex-wrap items-center gap-2 text-sm"><TriangleAlert size={16} className="shrink-0 text-error" aria-hidden /> This icon has no dark version, so it is hard to see in dark Revit.
            <button type="button" className="btn btn-sm" onClick={() => onRun(async () => onChange(update(toolbar, item.id, { iconDark: await darkVersion(item.icon) })))}>Make a dark version</button><HelpLink topic="dark" /></p>
        )}
        <IconPicker onPick={(name) => onRun(async () => onChange(update(toolbar, item.id, await drawIcon(name))))}
          onOwn={() => onRun(async () => { const icon = await call<string | undefined>("pickPicture"); if (icon) onChange(update(toolbar, item.id, { icon, iconDark: undefined })); })} />
      </Field>}
      {item.kind === "pulldown" && (
        <Field label="Buttons inside" help="pulldown">
          {item.items.length ? (
            <ul className="space-y-1">{item.items.map((c) => <li key={c.id}><button className="btn btn-sm font-normal" onClick={() => onSelect(c.id)}>{c.kind === "separator" ? "Separator" : <><Picture item={c} tile size={16} /> {oneLine(c.name)}</>}</button></li>)}</ul>
          ) : <p className="text-sm">Empty. Drag buttons into its menu on the ribbon.</p>}
        </Field>
      )}

      {ai && (item.kind === "python" || item.kind === "csharp") && (
        <Field label="Help with the script">
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-sm" {...tip("Describe what you want. Your AI tool drafts the script for you to check.")} onClick={() => onAi("write", item)}>Write with AI</button>
            <button className="btn btn-sm" disabled={isNew || item.starter} {...tip("Get a plain-English summary of what the script does.")} onClick={() => onAi("explain", item)}>Explain it</button>
            <button className="btn btn-sm" disabled={isNew || item.starter} {...tip("Paste an error or describe what goes wrong.")} onClick={() => onAi("fix", item)}>Fix a problem</button>
            <HelpLink topic="ai" />
          </div>
        </Field>
      )}
      <div className="mt-7 flex flex-wrap gap-2 border-t border-base-200 pt-5">
        {stacked !== toolbar && <button className="btn btn-sm" {...tip("Puts this button above the one to its right. You can also drag one onto the other.")} onClick={() => onChange(stacked)}>Stack with next button</button>}
        {parent && !store && <button className="btn btn-sm" onClick={() => onChange(move(toolbar, item.id, { parentId: found.panel.id, index: found.panel.items.findIndex((i) => i.id === parentId) + 1 }))}>Take out of {parent.item.kind}</button>}
        {store
          ? <button className="btn btn-sm" onClick={() => onChange(show(toolbar, item.id))}><Eye size={15} aria-hidden /> Show in Revit</button>
          : <button className="btn btn-sm" {...tip("Takes it off the ribbon but keeps it in your folder.")} onClick={() => onChange(hide(toolbar, item.id))}><EyeOff size={15} aria-hidden /> Hide in Revit</button>}
        <button className="btn btn-sm text-error" onClick={() => askToDelete(item, store)}>Delete</button>
      </div>
      {!isNew && <p className="mt-4 text-xs break-all text-secondary">Folder: {item.id.replaceAll("/", "\\")} {saved && <button className="link" onClick={() => onRun(() => call("showFolder", { id: item.id }))}>Show it</button>}</p>}
    </>
  );
}

function Field({ label, help, hint, children }: { label: string; help?: Topic; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="fieldset mt-3">
      <legend className="fieldset-legend text-sm">{label}{help && <HelpLink topic={help} />}</legend>
      {children}
      {hint && <p className="label">{hint}</p>}
    </fieldset>
  );
}
