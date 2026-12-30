import { useEffect, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import rules from "../../../rules/pyrevit-7.2.json";
import { call, type PyRevit } from "./bridge";
import { Dialog } from "./Dialog";
import { isOlder, neededPyrevit, pyrevitState, shortVersion } from "./pcs";
import { tip } from "./Tips";

interface Job {
  title: string;
  body: string;
  yes: string;
  method: string;
  args?: object;
  done: string;
}
interface Props {
  status: PyRevit;
  onStatus(s: PyRevit): void;
  onClose(): void;
}

/** A plain front for pyRevit's own command-line tool, which its installer includes. */
export function ManagePyrevit({ status, onStatus, onClose }: Props) {
  const [ask, setAsk] = useState<Job | null>(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [newest, setNewest] = useState("");
  const [offline, setOffline] = useState("");
  const look = (again: boolean) => call<{ version: string }>("pyrevitNewest", { again }).then((n) => { setNewest(n.version); setOffline(""); }, (e: Error) => setOffline(e.message));
  useEffect(() => void look(false), []);

  const { installed } = status;
  const state = pyrevitState(installed);
  const behind = !!newest && (!installed || isOlder(installed, newest));
  const loaded = status.revit.filter((r) => r.version);
  const mixed = new Set(loaded.map((r) => r.path.toLowerCase())).size > 1;
  const twice = [...new Set(loaded.map((r) => r.year).filter((y, i, all) => all.indexOf(y) !== i))];
  const verb = installed ? "Update" : "Install";
  const run = async (method: string, args: object | undefined, working: string, said: string) => {
    setAsk(null);
    setBusy(working);
    setDone("");
    setProblem("");
    try {
      onStatus(await call<PyRevit>(method, args));
      setDone(said);
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy("");
  };
  /** Revit may have been opened or closed since the last look. */
  const askAbout = (job: Job) => call<PyRevit>("pyrevit").then(onStatus, () => {}).then(() => setAsk(job));

  if (ask)
    return (
      <Dialog key={ask.title} title={ask.title} onClose={() => setAsk(null)} actions={<>
        <button className="btn" onClick={() => setAsk(null)}>Cancel</button>
        <button className="btn btn-primary" disabled={status.revitOpen} onClick={() => run(ask.method, ask.args, "Working. This can take a few minutes.", ask.done)}>{ask.yes}</button>
      </>}>
        <p>{ask.body}</p>
        {status.revitOpen && <p role="alert" className="alert alert-warning"><TriangleAlert size={16} aria-hidden /> Revit is open. Save your work and close it, then try again. This app never closes Revit for you.</p>}
      </Dialog>
    );

  const toggles = [["usercanupdate", "Update pyRevit", status.canUpdate], ["usercanextend", "Add or remove extensions", status.canExtend], ["usercanconfig", "Change pyRevit settings", status.canConfigure]] as const;
  const row = "flex flex-wrap items-center gap-3 border-t border-base-200 pt-4";
  return (
    <Dialog key="main" help="pyrevit" title="Manage pyRevit" onClose={onClose} actions={<button className="btn" onClick={onClose}>Close</button>}>
      {busy && <p role="status" className="alert"><span className="loading loading-spinner loading-sm" aria-hidden /> {busy}</p>}
      {done && <p role="status" className="alert alert-success"><Check size={16} aria-hidden /> {done}</p>}
      {problem && <p role="alert" className="alert alert-warning"><TriangleAlert size={16} aria-hidden /> {problem}</p>}
      <fieldset disabled={!!busy} className="space-y-3">
        <section className="flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <strong>{installed ? `pyRevit ${shortVersion(installed)}` : "pyRevit is not installed"}</strong>
            <span className="block text-secondary">
              {state === "missing" ? "Revit can't show your toolbar without it." : state === "old" ? `You need ${neededPyrevit} or later.` : `${behind ? `Version ${shortVersion(newest)} is out.` : newest ? "This is the newest version." : ""}`}
            </span>
            {offline && <span className="block text-secondary">{offline}</span>}
          </div>
          {behind ? <button className="btn btn-primary btn-sm" onClick={() => askAbout({ title: `${verb} pyRevit ${shortVersion(newest)}?`, body: `This downloads the official installer from pyRevit's GitHub page and checks its signature. ${installed ? "Your settings are kept. " : ""}Windows then asks for your approval.${isOlder(newest, neededPyrevit) || newest.startsWith(neededPyrevit) ? "" : ` This app was tested with pyRevit ${neededPyrevit}, so check your toolbar in Revit afterwards.`}`, yes: verb, method: "pyrevitInstall", done: "The installer finished. Start Revit to use pyRevit." })}>{verb} to {shortVersion(newest)}</button>
            : <button className="btn btn-sm" onClick={() => look(true)}>Check again</button>}
        </section>
        {status.revit.length > 0 && (
          <section className="border-t border-base-200 pt-4">
            <h3>Revit on this PC</h3>
            <ul className="mt-1 divide-y divide-base-200">
              {status.revit.map((r) => (
                <li key={r.year + r.path} className="py-2"><span className="flex flex-wrap items-center gap-2"><span className="mr-auto">Revit {r.year}</span>{r.version ? `pyRevit ${shortVersion(r.version)}` : "No pyRevit"}{r.version && pyrevitState(r.version) === "old" && <span className="badge badge-warning badge-sm">Needs {neededPyrevit}</span>}</span>{mixed && r.path && <span className="block text-xs break-all text-secondary">{r.path}</span>}</li>
              ))}
            </ul>
            {twice.length > 0 && <p className="alert alert-warning mt-2"><TriangleAlert size={16} aria-hidden /> Revit {twice.join(", ")} is set to load pyRevit twice, once for everyone and once for you. Ask IT to remove one.</p>}
            {mixed && <p className="mt-2 text-secondary">These use different copies of pyRevit. {verb} changes only {status.updates === "mine" ? "the copy installed for you" : "the copy installed for everyone"}. Look at this list again afterwards.</p>}
          </section>
        )}
        {status.copies.filter((c) => !c.used).map((c) => (
          <section key={c.path} className={row}>
            <div className="flex-1"><strong>Unused copy: {c.name}</strong><span className="block break-all text-secondary">No version of Revit uses it. {c.path}</span></div>
            {c.canRemove ? <button className="btn btn-sm" onClick={() => askAbout({ title: `Remove the unused copy ${c.name}?`, body: "Its folder moves to the Recycle Bin, so you can restore it.", yes: "Remove it", method: "pyrevitRemove", args: { name: c.name }, done: "The unused copy is in the Recycle Bin." })}>Remove</button> : <span className="text-secondary">IT can remove it</span>}
          </section>
        ))}
        {status.hasTool && (
          <>
            <section className={row}>
              <div className="flex-1"><strong>Buttons missing or out of date?</strong><span className="block text-secondary">Clearing pyRevit's temporary files often helps.</span></div>
              <button className="btn btn-sm" onClick={() => askAbout({ title: "Clear pyRevit's temporary files?", body: "This can fix buttons that are missing or out of date. No toolbars or settings are deleted. Revit's next start will be slower.", yes: "Clear them", method: "pyrevitClear", done: "Temporary files cleared." })}>Clear</button>
            </section>
            {status.extensions.length > 0 && (
              <fieldset className="border-t border-base-200 pt-2"><legend className="pt-4 pr-3 font-semibold">Extensions on this PC</legend>
                {status.extensions.map((x) => <label key={x.name} className="mt-2 flex gap-3"><input type="checkbox" className="toggle toggle-sm" checked={x.on} onChange={(e) => run("pyrevitExtension", { name: x.name, on: e.target.checked }, "Saving.", "Saved. It takes effect the next time Revit starts.")} />{x.name}</label>)}
              </fieldset>
            )}
            <fieldset className="border-t border-base-200 pt-2"><legend className="pt-4 pr-3 font-semibold">What you can do from inside Revit on this PC</legend>
              {toggles.map(([what, label, on]) => <label key={what} className="mt-2 flex gap-3"><input type="checkbox" className="toggle toggle-sm" checked={on} onChange={(e) => run("pyrevitCan", { what, on: e.target.checked }, "Saving.", "Saved. It takes effect the next time Revit starts.")} />{label}</label>)}
            </fieldset>
          </>
        )}
      </fieldset>
      <details className="border-t border-base-200 pt-4"><summary className="cursor-pointer font-semibold" {...tip("For IT: the pyRevit commands behind each control.")}>Commands this uses</summary>
        <ul className="mt-2 space-y-1 text-xs">{Object.values(rules.cli).map((c) => <li key={c}><code className="break-all">pyrevit {c}</code></li>)}</ul>
      </details>
    </Dialog>
  );
}
