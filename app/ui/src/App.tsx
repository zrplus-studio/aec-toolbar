import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CircleQuestionMark, Settings as SettingsIcon } from "lucide-react";
import { badgesFor, diff, find, isButton, oneLine, renameIds, same, update, updateScripts, type RibbonButton, type Toolbar } from "./toolbar";
import { call, connected, tellUnsaved, type Colleague, type Editors, type OfficeView, type PyRevit, type ReviewFile, type Session, type Settings as Prefs, type Started } from "./bridge";
import { readProducts } from "./products";
import productList from "./products.json";
import { Home, type Update } from "./Home";
import { Editor } from "./Editor";
import { NoFolder, Publish } from "./Publish";
import { Dialog } from "./Dialog";
import { ManagePyrevit } from "./ManagePyrevit";
import { Office } from "./Office";
import { Log } from "./Log";
import { HelpContext, HelpPanel, type Topic } from "./Help";
import { Tips, tip } from "./Tips";
import { check } from "./checks";
import { drawIcon } from "./icons";
import { readPcs, when, type Audience, type Release, pyrevitState } from "./pcs";
import { report, type LogEntry } from "./activity";
import { Ai, type AiSubject, type AiTask } from "./Ai";
import { Confirm, Feedback, Settings, WhatsNew, type Confirmation } from "./Dialogs";
import { ButtonErrors, buttonFor, howOften } from "./ButtonErrors";
import { Models } from "./Models";
import { Rules } from "./Rules";
import { ReviewDialog } from "./Review";
import { About, canDonate, Donate, Features, Licences } from "./About";
import { Others } from "./Others";
import { Stored } from "./Stored";
import { Test } from "./Test";
import logo from "./assets/logo.svg";

type Screen = "home" | "editor" | "rules" | "publish" | "office" | "models" | "log";
type Open = { kind: "new" | "setup" | "backups" | "stored" | "about" | "donate" | "features" | "licences" | "settings" | "news" | "feedback" | "pyrevit" } | { kind: "ai"; task: AiTask; subjects: AiSubject[]; request?: string } | { kind: "review"; path: string } | { kind: "test"; item: RibbonButton } | { kind: "confirm"; ask: Confirmation } | { kind: "rollback"; release: Release; toolbar: Toolbar } | { kind: "problem"; text: string } | null;

const shipped = readProducts(productList);
const empty: Toolbar = { tabs: [], panels: [], shared: "", rules: [], ownRules: [], health: false, ownHealth: false };
/** Enough to go back a long way without filling memory. */
const undoSteps = 200;
const toTop = () => document.getElementById("page")?.scrollTo(0, 0);

export function App() {
  const [started, setStarted] = useState<Started | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => { if (connected) call<Started>("start").then(setStarted, (e: Error) => setProblem(e.message)); }, []);
  if (started) return <Main started={started} />;
  if (connected && !problem) return null;
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl">AEC Toolbar</h1>
      <p className="mt-3">{problem || "This page is part of the AEC Toolbar app for Windows. Open the app to use it."}</p>
    </main>
  );
}

function Main({ started }: { started: Started }) {
  const [screen, setScreen] = useState<Screen>("home");
  const [settings, setSettings] = useState(started.settings);
  const [launcher, setLauncher] = useState(started.launcher);
  const [session, setSession] = useState<Session | null>(null);
  const [history, setHistory] = useState({ past: [] as Toolbar[], now: empty, future: [] as Toolbar[] });
  const [office, setOffice] = useState<OfficeView | null>(null);
  const [selected, setSelected] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState("");
  const [published, setPublished] = useState<Release | null>(null);
  const [pyrevit, setPyrevit] = useState<PyRevit | null>(null);
  const [newest, setNewest] = useState("");
  const [updateFound, setUpdateFound] = useState<Update>();
  const [products, setProducts] = useState(shipped);
  const [darkRevit, setDarkRevit] = useState(false);
  const [appLog, setAppLog] = useState<{ when: string; text: string; bad: boolean }[]>([]);
  const [files, setFiles] = useState<ReviewFile[] | null>(null);
  const [others, setOthers] = useState<Colleague[]>([]);
  const savedNow = useRef(true);
  const askWho = useRef(() => {});
  const [help, setHelp] = useState<{ topic?: Topic; inside?: HTMLElement | null } | null>(null);
  const helpFrom = useMemo(() => ({
    show: (topic: Topic, inside: HTMLElement | null) => setHelp({ topic, inside }),
    leave: (dialog: HTMLElement) => setHelp((h) => (h?.inside === dialog ? null : h)),
  }), []);
  const [editors, setEditors] = useState(started.editors);
  const [assistants, setAssistants] = useState(started.assistants);

  useEffect(() => {
    call<PyRevit>("pyrevit").then(setPyrevit, (e: Error) => setOpen({ kind: "problem", text: e.message }));
    call<{ version: string }>("pyrevitNewest", { again: false }).then((n) => setNewest(n.version), () => {});
    call<Update | undefined>("update").then(setUpdateFound, () => {});
    call<unknown>("products").then((p) => { const list = readProducts(p); if (list.length) setProducts(list); }, () => {});
    const f1 = (e: KeyboardEvent) => {
      if (e.key !== "F1") return;
      e.preventDefault();
      setHelp({ inside: [...document.querySelectorAll<HTMLElement>("dialog[open]")].at(-1) });
    };
    document.addEventListener("keydown", f1);
    return () => document.removeEventListener("keydown", f1);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "system") delete root.dataset.theme;
    else root.dataset.theme = settings.theme === "dark" ? "folio-dark" : "folio";
  }, [settings.theme]);

  const path = session?.path;
  useEffect(() => {
    if (!path) return;
    // Scripts are often edited in another program, so look at them again on coming back.
    const look = () => call<Parameters<typeof updateScripts>[1] | undefined>("scripts").then((now) => {
      if (!now) return;
      setSession((s) => s && { ...s, toolbar: updateScripts(s.toolbar, now) });
      setHistory((h) => ({ past: h.past.map((t) => updateScripts(t, now)), now: updateScripts(h.now, now), future: h.future.map((t) => updateScripts(t, now)) }));
    }, () => {});
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [path]);

  const toolbar = history.now;
  const saved = useMemo(() => !session || same(session.toolbar, toolbar), [session, toolbar]);
  useEffect(() => { tellUnsaved(!saved); }, [saved]);
  const officeFolder = session?.office;
  useEffect(() => {
    setOthers([]);
    if (!path) return;
    let current = true, asking = false;
    // The office folder can be slow, so never ask again before the last answer.
    const ask = () => {
      if (asking) return;
      asking = true;
      call<Colleague[]>("editing", { unsaved: !savedNow.current }).then((o) => { if (current) setOthers(o); }, () => {}).finally(() => { asking = false; });
    };
    ask();
    askWho.current = ask;
    const timer = setInterval(ask, 45_000);
    return () => { current = false; clearInterval(timer); };
  }, [path, officeFolder]);
  useEffect(() => { savedNow.current = saved; askWho.current(); }, [saved]);
  const releases = office?.releases ?? [];
  const changes = useMemo(() => (office ? diff(office.latest ?? empty, toolbar) : []), [office, toolbar]);
  const issues = useMemo(() => check(toolbar), [toolbar]);
  const marks = useMemo(() => badgesFor(settings.badges && office?.latest ? changes : []), [settings.badges, office, changes]);
  const pcs = useMemo(() => (office ? readPcs(office) : []), [office]);

  // Compared again whenever the toolbar is saved, the office folder is read, or the person comes back to the app.
  const comparing = screen === "publish" && saved && !!session && !!office?.latest;
  useEffect(() => {
    if (!comparing) return;
    let current = true;
    call<ReviewFile[]>("review").then((f) => { if (current) setFiles(f); }, (e: Error) => { if (current) setOpen({ kind: "problem", text: e.message }); });
    return () => { current = false; };
  }, [comparing, session, office]);
  const fileName = (f: ReviewFile) => { const item = f.item ? find(toolbar, f.item)?.item : undefined; return item && item.kind !== "separator" ? oneLine(item.name) : f.item ? f.item.split("/").at(-1)!.split(".")[0] : ""; };
  const markRead = (which: ReviewFile[], on: boolean) => run(async () => {
    await call("markRead", { keys: which.map((f) => f.key), on });
    const next = files?.map((f) => (which.includes(f) ? { ...f, read: on } : f)) ?? null;
    setFiles(next);
    if (!on || which.length > 1) return;
    const more = next?.find((f) => !f.read);
    setOpen(more ? { kind: "review", path: more.path } : null);
  });

  const close = () => setOpen(null);
  const confirm = (ask: Confirmation) => setOpen({ kind: "confirm", ask });
  /** Runs a job, blocks other clicks while it works, and shows the reason if it fails. */
  const run = useCallback(async (job: () => Promise<void>, working = "") => {
    if (working) setBusy(working);
    try { await job(); } catch (e) { setOpen({ kind: "problem", text: (e as Error).message }); }
    if (working) setBusy("");
  }, []);
  const change = (next: Toolbar) => {
    if (next !== toolbar) setHistory({ past: [...history.past, toolbar].slice(-undoSteps), now: next, future: [] });
  };
  const step = (from: "past" | "future") => {
    const { past, now, future } = history;
    setHistory(from === "past"
      ? { past: past.slice(0, -1), now: past.at(-1)!, future: [now, ...future] }
      : { past: [...past, now], now: future[0], future: future.slice(1) });
  };
  const go = (s: Screen) => {
    setScreen(s);
    setPublished(null);
    toTop();
    if (s === "log") run(async () => setAppLog(await call("log")));
    if (s === "office" && !newest) call<{ version: string }>("pyrevitNewest", { again: false }).then((n) => setNewest(n.version), () => {});
  };

  const take = (s: Session) => {
    setSession(s);
    setHistory({ past: [], now: s.toolbar, future: [] });
  };
  /** The office folder can be slow or away, so the editor opens without waiting for it. */
  const readOffice = () => call<OfficeView | undefined>("office").then((o) => setOffice(o ?? null));
  const opened = async (s: Session | undefined) => {
    if (!s) return;
    take(s);
    setSelected("");
    setOffice(null);
    go("editor");
    setSettings((await call<Started>("start")).settings);
    const { interrupted } = s;
    if (interrupted) confirm({ title: "The last save did not finish", body: "The app or PC stopped while saving, so this toolbar may be incomplete. Restore the backup made just before that save?", yes: "Restore the backup", loses: true, onYes: () => restore(interrupted) });
    if (s.office) readOffice().catch((e: Error) => setOpen({ kind: "problem", text: e.message }));
  };
  const load = (method: string, args = {}) => {
    const go = (first?: () => Promise<unknown>) => run(async () => { await first?.(); await opened(await call<Session | undefined>(method, args)); }, "Opening the toolbar.");
    if (saved) return go();
    // Opening the same one again means its files changed, so a save would be refused.
    const again = "path" in args && args.path === session?.path;
    confirm({ title: again ? "Open this toolbar again?" : "Save this toolbar first?", body: "It has changes you have not saved. If you open without saving, they will be lost.", yes: "Open without saving", loses: true, onYes: () => go(), other: again ? undefined : { label: "Save and open", run: () => go(save) } });
  };
  const save = async (): Promise<{ toolbar: Toolbar; latest?: Toolbar }> => {
    if (saved) return { toolbar, latest: office?.latest };
    const s = await call<Session>("save", { toolbar });
    const ids = s.ids ?? {};
    const latest = office?.latest && renameIds(office.latest, ids);
    take(s);
    setSelected((x) => ids[x] ?? x);
    if (office) setOffice({ ...office, latest });
    return { toolbar: s.toolbar, latest };
  };
  const restore = (id: string) => run(async () => {
    take(await call<Session>("restore", { id }));
    setSelected("");
    if (session?.office) await readOffice();
  }, "Restoring the backup.");

  const inOffice = (method: string, args: object, working: string) => run(async () => setOffice(await call<OfficeView>(method, args)), working);
  const chooseOffice = () => run(async () => {
    const o = await call<OfficeView | undefined>("officeChoose");
    if (!o) return;
    setOffice(o);
    setSession((s) => s && { ...s, office: o.folder });
    setSettings((await call<Started>("start")).settings);
  }, "Opening the office folder.");
  const publish = (note: string, audience: Audience) => run(async () => {
    const now = await save();
    const badges = settings.badges && now.latest ? Object.fromEntries([...badgesFor(diff(now.latest, now.toolbar))].filter(([id]) => { const f = find(now.toolbar, id); return f && isButton(f.item); }).map(([id, b]) => [id, b.toLowerCase()])) : {};
    const url = started.links.moreTools;
    const moreTools = settings.moreTools && url ? { url, ...(await drawIcon("LayoutGrid")) } : null;
    const o = await call<OfficeView>("publish", { after: releases[0]?.rev ?? 0, note, audience, badges, moreTools });
    setOffice(o);
    setPublished(o.releases[0]);
    toTop();
  }, "Publishing.");
  const setPrefs = (patch: Partial<Prefs>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    run(async () => { await call("settings", next); });
  };

  const subject = (b: RibbonButton): AiSubject => ({ id: b.id, name: b.name, panel: find(toolbar, b.id)!.panel.name, tip: b.tip, target: b.target, language: b.kind === "csharp" ? "C#" : "Python" });
  const changedScripts = changes.flatMap((c) => {
    const item = c.type === "code" || c.type === "added" ? find(toolbar, c.id)?.item : undefined;
    return item && isButton(item) && (item.kind === "python" || item.kind === "csharp") ? [subject(item)] : [];
  });
  const log: LogEntry[] = [
    ...appLog.map((e) => ({ at: e.when, where: "This app", text: e.text, bad: e.bad })),
    ...(office?.pcs ?? []).flatMap((p) => p.log.map((text) => ({ at: p.seen, where: p.pc, text: text.replace(/^PROBLEM: /, ""), bad: text.startsWith("PROBLEM") }))),
  ].sort((a, b) => b.at.localeCompare(a.at)).map(({ at, ...e }) => ({ ...e, when: when(at) }));
  const names = [started.thisPc, ...pcs.map((p) => p.name), ...releases.map((r) => r.by), ...toolbar.tabs.map((t) => t.name)].filter((n) => !/^pyrevit/i.test(n));
  const tool = assistants.find((a) => a.id === settings.assistant) ?? assistants.find((a) => a.found) ?? assistants[0];
  const live = releases.find((r) => r.audience === "everyone");
  const reading = open?.kind === "review" ? files?.find((f) => f.path === open.path) : undefined;
  const isScript = (f: ReviewFile) => { const item = find(toolbar, f.item)?.item; return !!item && isButton(item) && (item.kind === "python" || item.kind === "csharp"); };

  return (
    <HelpContext.Provider value={helpFrom}>
    <div className={`flex h-screen flex-col ${help ? "min-[1400px]:pr-96" : ""}`} inert={!!busy}>
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-bar-line bg-bar px-4 py-2">
        <span className="font-head flex items-center gap-2 text-xl"><img src={logo} alt="" width={24} height={24} /> AEC Toolbar</span>
        <nav className="flex gap-1" aria-label="Main">
          {(["home", "editor", "rules", "publish", "office", "models", "log"] as const).map((s) => (
            <button key={s} disabled={!session && s !== "home" && s !== "log"} onClick={() => go(s)} aria-current={screen === s ? "page" : undefined} className={`btn btn-sm ${screen === s ? "btn-neutral" : "btn-ghost"}`}>
              {{ home: "Home", editor: "Edit", rules: "Rules", publish: "Publish", office: "Office PCs", models: "Models", log: "Log" }[s]}
              {s === "publish" && releases.length > 0 && changes.length > 0 && <span className="badge badge-warning badge-sm" aria-label={`${changes.length} unpublished`}>{changes.length}</span>}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button className="btn btn-ghost btn-sm" {...tip("Text size, dark mode, AI help and other choices.")} onClick={() => setOpen({ kind: "settings" })}><SettingsIcon size={16} aria-hidden /> Settings</button>
          <button className="btn btn-ghost btn-sm" aria-expanded={!!help} {...tip("Short guides to every task. You can also press F1.")} onClick={() => setHelp(help ? null : {})}><CircleQuestionMark size={16} aria-hidden /> Help</button>
        </div>
      </header>

      {(screen === "editor" || screen === "rules" || screen === "publish") && <Others others={others} />}
      {/* Only this part scrolls, so the bars above and below reach both edges of the window. */}
      <div id="page" className="scroll-body min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {screen === "home" && (
          <Home recent={settings.recent} current={session ? { path: session.path, revision: live?.rev ?? 0, changes: changes.length } : undefined} products={products} pyrevit={pyrevit?.installed} newest={newest} behind={pyrevit && pyrevitState(pyrevit.installed) === "ok" ? [...new Set(pyrevit.revit.filter((r) => r.version && pyrevitState(r.version) === "old").map((r) => r.year))] : []} update={updateFound}
            onManage={() => run(async () => { setPyrevit(await call<PyRevit>("pyrevit")); setOpen({ kind: "pyrevit" }); })} onOpen={() => load("open")} onOpenPath={(path) => (path === session?.path ? go("editor") : load("openPath", { path }))}
            onForget={(path) => run(async () => setSettings(await call<Prefs>("forget", { path })))} onNew={() => setOpen({ kind: "new" })} />
        )}
        {screen === "editor" && session && (
          <Editor path={session.path} toolbars={settings.recent} onToolbar={(path) => load("openPath", { path })} scriptEditor={editors.chosen.name} toolbar={toolbar} saved={saved} canUndo={history.past.length > 0} canRedo={history.future.length > 0} selected={selected} onSelect={setSelected} onChange={change}
            onUndo={() => step("past")} onRedo={() => step("future")} onSave={() => run(async () => { await save(); }, "Saving.")} dark={darkRevit} onDark={setDarkRevit} badges={marks} onBackups={() => setOpen({ kind: "backups" })} onRun={run} problems={session.problems}
            inRevit={session.inRevit} onTry={() => confirm(session.inRevit
              ? { title: "Stop showing this toolbar in your Revit?", body: "pyRevit on this PC stops looking in its folder. Nothing is deleted, and office PCs are not affected.", yes: "Stop showing it", onYes: () => tryIt(false) }
              : { title: "Show this toolbar in your Revit?", body: "pyRevit on this PC starts looking in the folder that holds this toolbar, so any other toolbars there show too. It uses your last save. Restart Revit to see it.", yes: "Show it", onYes: () => tryIt(true) })}
            ai={settings.ai} onAi={(task, item) => setOpen({ kind: "ai", task, subjects: [subject(item)] })} onTest={(item) => setOpen({ kind: "test", item })} onConfirm={confirm}
            failing={(item) => { const e = office?.errors.errors.find((e) => buttonFor(toolbar, e)?.id === item.id); return e ? howOften(e) : ""; }} onFailing={() => go("office")} />
        )}
        {screen === "rules" && session && <Rules toolbar={toolbar} saved={saved} onChange={change} onSave={() => run(async () => { await save(); }, "Saving.")} onConfirm={confirm} />}
        {screen === "publish" && session && (!session.office ? <NoFolder title="Publish to the office" onFolder={chooseOffice} /> : !office ? <Waiting onFolder={chooseOffice} onAgain={() => run(readOffice, "Opening the office folder.")} /> : (
          <Publish folder={office.folder} onFolder={chooseOffice} saved={saved} changes={changes} releases={releases} issues={issues} testPcs={office.state.testPcs.length} badges={settings.badges} onBadges={(badges) => setPrefs({ badges })} onFix={(id) => { if (id.startsWith("rule:")) return go("rules"); setSelected(id); go("editor"); }} onOffice={() => go("office")}
            ai={settings.ai} onReview={() => setOpen({ kind: "ai", task: "review", subjects: changedScripts })} files={files} fileName={fileName} onRead={(f) => setOpen({ kind: "review", path: f.path })} onReadAll={() => markRead(files ?? [], true)} onSave={() => run(async () => { await save(); }, "Saving.")} onConfirm={confirm} moreTools={settings.moreTools} onMoreTools={(moreTools) => setPrefs({ moreTools })} moreToolsUrl={started.links.moreTools}
            withoutFiles={office.withoutFiles} inUse={[office.state.test?.rev ?? 0, office.state.everyone?.rev ?? 0]} onDeleteOld={(keep) => inOffice("deleteOldFiles", { keep }, "Deleting old files.")}
            onPublish={publish} onEdit={() => go("editor")}
            onRelease={(rev) => run(async () => { const o = await call<OfficeView>("sendToEveryone", { rev }); setOffice(o); setPublished(o.releases[0]); }, "Sending it to everyone.")}
            onRollBack={(release) => run(async () => setOpen({ kind: "rollback", release, toolbar: await call<Toolbar>("readRelease", { rev: release.rev }) }), "Reading that version.")}
            justPublished={published} suggestion={settings.hideSuggestion ? undefined : products[0]} onDismissSuggestion={() => setPrefs({ hideSuggestion: true })} />
        ))}
        {screen === "office" && session && (!session.office ? <NoFolder title="Office PCs" onFolder={chooseOffice} /> : !office ? <Waiting onFolder={chooseOffice} onAgain={() => run(readOffice, "Opening the office folder.")} /> : (
          <Office pcs={pcs} releases={releases} on={office.state.report} state={office.state} thisPc={started.thisPc} newest={newest} onToggle={(on) => inOffice("report", { on }, "Saving.")} onSetUp={() => setOpen({ kind: "setup" })} onRefresh={() => run(readOffice, "Reading the office folder.")}
            onTest={(pc, on) => inOffice("testGroup", { pc, on }, "Saving.")} onApprove={(audience) => inOffice("approvePyrevit", { audience }, "Downloading pyRevit's installer. This can take a few minutes.")} onStop={() => inOffice("stopPyrevit", {}, "Saving.")} onRemove={(pcs) => inOffice("removePcs", { pcs }, "Removing.")} onConfirm={confirm}>
            <ButtonErrors on={office.state.errors} pcs={office.errors.pcs} errors={office.errors.errors} toolbar={toolbar} live={live?.rev ?? 0} ai={settings.ai} onToggle={(on) => inOffice("shareErrors", { on }, "Saving.")} onConfirm={confirm}
              onOpen={(id) => { setSelected(id); go("editor"); }} onFix={(b, e) => setOpen({ kind: "ai", task: "fix", subjects: [subject(b)], request: `This button fails in our office. ${howOften(e)}\n\n${e.text || e.what}` })} />
          </Office>
        ))}
        {screen === "models" && session && (!session.office ? <NoFolder title="Model health" onFolder={chooseOffice} /> : !office ? <Waiting onFolder={chooseOffice} onAgain={() => run(readOffice, "Opening the office folder.")} /> : (
          <Models models={office.models} on={toolbar.health} published={!!office.latest?.health} taken={toolbar.ownHealth} onToggle={(health) => change({ ...toolbar, health })} onClear={() => inOffice("clearModels", {}, "Deleting the history.")}
            onRefresh={() => run(readOffice, "Reading the office folder.")} onPublish={() => go("publish")} onConfirm={confirm} onRemove={(ids) => inOffice("removeModels", { ids }, "Removing.")} />
        ))}
        {screen === "log" && <Log log={log} names={names} />}
      </div>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-neutral px-4 py-2 text-xs text-neutral-content">
        <span className="mr-auto break-all">{session?.path}</span>
        {started.links.github && <a className="link" href={started.links.github} target="_blank" rel="noreferrer">GitHub</a>}
        <button className="link" onClick={() => setOpen({ kind: "about" })}>About</button>
        {canDonate(started.links) && <button className="link" onClick={() => setOpen({ kind: "donate" })}>Donate</button>}
        <button className="link" onClick={() => run(async () => { setAppLog(await call("log")); setOpen({ kind: "feedback" }); })}>Send feedback</button>
      </footer>

      {open?.kind === "rollback" && (
        <Dialog help="rollback" title={`Roll back to revision ${open.release.rev}?`} onClose={close} actions={<>
          <button className="btn" onClick={close}>Keep the current one</button>
          <button className="btn btn-primary" onClick={() => { const { rev } = open.release; close(); run(async () => { const o = await call<OfficeView>("rollBack", { rev, after: releases[0].rev }); setOffice(o); setPublished(o.releases[0]); toTop(); }, "Rolling back."); }}>Roll back everyone</button>
        </>}>
          <p>Revision {open.release.rev} is published again as revision {releases[0].rev + 1}. PCs pick it up at the next sign-in, and it shows in Revit the next time Revit starts.</p>
          {diff(office?.latest ?? empty, open.toolbar).length > 0 ? <><p>For staff, this means:</p>
          <ul className="max-h-60 list-disc space-y-1 overflow-y-auto pl-5">{diff(office?.latest ?? empty, open.toolbar).map((c) => <li key={c.type + c.id + c.text}>{({ added: "Back: ", removed: "Gone: ", moved: "Moved: ", hidden: "Hidden: ", shown: "Shown: " } as Record<string, string>)[c.type] ?? ""}{c.text}</li>)}</ul></> : <p>Its buttons are the same as in the newest revision.</p>}
          <p>The toolbar you are editing stays as it is. Fix the problem there before you publish again.</p>
        </Dialog>
      )}
      {open?.kind === "setup" && <SetUp folder={office?.folder ?? ""} onClose={close} />}
      {open?.kind === "new" && <NewToolbar onClose={close} onCreate={(name) => { close(); load("create", { name }); }} />}
      {open?.kind === "backups" && session && (
        <Dialog help="backups" title="Backups" onClose={close} actions={<button className="btn" onClick={close}>Close</button>}>
          <p>A copy is kept before every save. Restoring replaces your toolbar straight away. What you have now is kept as a backup too.</p>
          {!session.backups.length && <p>There are no backups yet. The first one is made when you save.</p>}
          <ul className="max-h-80 divide-y divide-base-200 overflow-y-auto">
            {session.backups.map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-2">
                <span className="flex-1">Before the change at {when(b.when)}</span>
                <button className="btn btn-sm" aria-label={`Restore the backup from ${when(b.when)}`} onClick={() => confirm({ title: "Restore this backup?", body: `Your toolbar goes back to how it was before ${when(b.when)}. ${saved ? "" : "Your unsaved changes will be lost. "}Your last save is kept as a backup.`, yes: "Restore", loses: true, onYes: () => restore(b.id) })}>Restore</button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {help && <HelpPanel topic={help.topic} inside={help.inside} page={screen} hasToolbar={!!session} onTopic={(topic) => setHelp((h) => ({ ...h, topic }))} onGo={(to) => { if (to === "settings" || to === "stored") return setOpen({ kind: to }); if (help.inside) close(); go(to); }} onClose={() => setHelp(null)} />}
      {open?.kind === "settings" && <Settings tool={tool} assistants={assistants} onAssistants={setAssistants} editors={editors} onEditor={(path) => run(async () => { const e = await (path === undefined ? call<Editors | undefined>("pickEditor") : call<Editors>("editor", { path })); if (e) setEditors(e); })} settings={settings} onChange={setPrefs} launcher={launcher} onStored={() => setOpen({ kind: "stored" })} onLauncher={(on) => run(async () => { await call("launcher", { on }); setLauncher(on); })} onClose={close} />}
      {open?.kind === "stored" && <Stored onClose={close} onCleared={() => { run(async () => { setAppLog(await call("log")); if (session) setSession({ ...session, backups: (await call<Session["backups"]>("backups")) }); }); }} />}
      {open?.kind === "pyrevit" && pyrevit && <ManagePyrevit status={pyrevit} onStatus={setPyrevit} onClose={close} />}
      {open?.kind === "about" && <About links={started.links} onDonate={() => setOpen({ kind: "donate" })} onNews={() => setOpen({ kind: "news" })} onFeatures={() => setOpen({ kind: "features" })} onStored={() => setOpen({ kind: "stored" })} onLicences={() => setOpen({ kind: "licences" })} onClose={close} />}
      {open?.kind === "donate" && <Donate links={started.links} onClose={close} />}
      {open?.kind === "licences" && <Licences onClose={close} />}
      {open?.kind === "features" && <Features onClose={close} />}
      {open?.kind === "news" && <WhatsNew onClose={close} />}
      {open?.kind === "feedback" && <Feedback report={report(log, names)} page={started.links.feedback} onClose={close} />}
      {open?.kind === "test" && (
        <Dialog help="test" title={`Test ${oneLine(open.item.name)}`} onClose={close} actions={<button className="btn" onClick={close}>Close</button>}>
          <Test id={open.item.id} onFix={settings.ai ? (request) => setOpen({ kind: "ai", task: "fix", subjects: [subject(open.item)], request }) : undefined} />
        </Dialog>
      )}
      {reading && (
        <ReviewDialog key={reading.path} file={reading} name={fileName(reading)} left={files!.filter((f) => !f.read && f !== reading).length} onClose={close} onRead={(on) => markRead([reading], on)}
          onResult={(test) => { if (["passed", "failed", "window", "undo"].includes(test.state)) setFiles((all) => all?.map((f) => (f.path === reading.path ? { ...f, test } : f)) ?? null); }}
          onFix={settings.ai && isScript(reading) ? (request) => setOpen({ kind: "ai", task: "fix", subjects: [subject(find(toolbar, reading.item)!.item as RibbonButton)], request }) : undefined} />
      )}
      {open?.kind === "ai" && <Ai request={open.request} task={open.task} subjects={open.subjects} tool={tool} onSettings={() => setOpen({ kind: "settings" })} onClose={close} onUse={(source, target) => { change(update(toolbar, open.subjects[0].id, { source, target, starter: false, fileVersion: `draft ${Date.now()}` })); close(); }} />}
      {open?.kind === "confirm" && <Confirm key={open.ask.title} {...open.ask} onClose={() => setOpen((o) => (o?.kind === "confirm" && o.ask === open.ask ? null : o))} />}
      {open?.kind === "problem" && <Dialog key={open.text} title="That didn't work" onClose={close} actions={<><button className="btn" onClick={close}>Close</button>{session && open.text.includes("Open it again") && <button className="btn btn-primary" onClick={() => { close(); load("openPath", { path: session.path }); }}>Open it again</button>}</>}><p className="break-words">{open.text}</p></Dialog>}
      <Tips />
    </div>
    {busy && <div role="status" className="toast toast-center z-50"><div className="alert shadow-lg"><span className="loading loading-spinner loading-sm" aria-hidden /> {busy}</div></div>}
    </HelpContext.Provider>
  );

  function tryIt(on: boolean) {
    run(async () => { const s = await call<Session>("tryInRevit", { on }); setSession((x) => x && { ...x, inRevit: s.inRevit }); }, "Telling pyRevit.");
  }
}

function Waiting({ onAgain, onFolder }: { onAgain(): void; onFolder(): void }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-3xl">Opening the office folder</h1>
      <p className="mt-3">If this takes long, check that you are connected to the office network. You can still edit and save your toolbar.</p>
      <div className="mt-6 flex gap-2"><button className="btn btn-primary" onClick={onAgain}>Try again</button><button className="btn bg-base-100" onClick={onFolder}>Choose another folder</button></div>
    </main>
  );
}

function NewToolbar({ onCreate, onClose }: { onCreate(name: string): void; onClose(): void }) {
  const [name, setName] = useState("");
  return (
    <Dialog help="start" title="New toolbar" onClose={onClose} actions={<>
      <button className="btn" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary" disabled={!name.trim()} onClick={() => onCreate(name)}>Choose where to keep it</button>
    </>}>
      <fieldset className="fieldset"><legend className="fieldset-legend text-sm">Tab name</legend>
        <input className="input w-full" value={name} onChange={(e) => setName(e.target.value)} /><p className="label">Staff see this at the top of Revit. Use your office name.</p>
      </fieldset>
      <p>Keep it in a normal folder, not in the office folder you publish to.</p>
    </Dialog>
  );
}

const ways: Record<string, string> = {
  Intune: "In Intune, add it under Devices, Scripts and remediations, Platform scripts. Leave \"Run this script using the logged on credentials\" set to No.",
  "Group Policy": "Add it as a PowerShell startup script under Computer Configuration, Policies, Windows Settings, Scripts.",
  "By hand": "Copy it to the PC, right-click it and choose Run with PowerShell. Run it as administrator to set it up for everyone who uses that PC.",
};
function SetUp({ folder, onClose }: { folder: string; onClose(): void }) {
  const [how, setHow] = useState("Intune");
  const [withPyrevit, setWithPyrevit] = useState(false);
  const [done, setDone] = useState("");
  const [problem, setProblem] = useState("");
  const create = () => call<string | undefined>("setUpScript", { pyrevit: withPyrevit }).then((f) => { setDone(f ?? ""); setProblem(""); }, (e: Error) => setProblem(e.message));
  return (
    <Dialog help="setup" title="Set up office PCs" onClose={onClose} actions={<>
      <button className="btn" onClick={onClose}>{done ? "Close" : "Cancel"}</button>
      <button className="btn btn-primary" onClick={create}>Create install script</button>
    </>}>
      <p>Run this once on each PC. It installs a small updater that checks for a new revision when someone signs in to Windows.</p>
      <p className="break-all">Office folder: {folder}</p>
      {!folder.startsWith("\\\\") && <p role="alert" className="alert alert-warning">This is not a network path. Other PCs may not have the same drive letter, so choose the folder through its \\server path first.</p>}
      <label className="flex gap-3"><input type="checkbox" className="checkbox checkbox-sm" checked={withPyrevit} onChange={(e) => { setWithPyrevit(e.target.checked); setDone(""); }} /><span>Install pyRevit on PCs that don't have it<span className="block text-secondary">It is downloaded from pyRevit's own page. The script must run as administrator.</span></span></label>
      <fieldset className="space-y-2"><legend className="mb-2 font-semibold">How will you install it?</legend>
        {Object.keys(ways).map((x) => <label key={x} className="flex gap-3"><input type="radio" name="how" className="radio radio-sm" checked={how === x} onChange={() => setHow(x)} />{x}</label>)}
      </fieldset>
      <p>{ways[how]}</p>
      {problem && <p role="alert" className="alert alert-warning">{problem}</p>}
      {done && <p role="status" className="alert alert-success break-all">Saved to {done}. The script is not signed, so some PCs may need your IT team to allow it.</p>}
    </Dialog>
  );
}
