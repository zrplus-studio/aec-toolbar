import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, MonitorDown, RefreshCw, Trash2 } from "lucide-react";
import type { OfficeState } from "./bridge";
import type { Confirmation } from "./Dialogs";
import { isOlder, neededPyrevit, pcState, shortVersion, sortPcs, wantedRev, type Audience, type Pc, type PcSort, type PcState, type Release } from "./pcs";
import { HelpLink } from "./Help";
import { tip } from "./Tips";

const states: Record<PcState, { label: string; badge: string; help: string }> = {
  "no-pyrevit": { label: "pyRevit not installed", badge: "badge-error", help: "The toolbar can't show in Revit until pyRevit is installed on this PC." },
  failed: { label: "Update failed", badge: "badge-error", help: "The updater could not install the new version. The old one still works." },
  "old-pyrevit": { label: `Needs pyRevit ${neededPyrevit}`, badge: "badge-warning", help: "Update pyRevit on this PC. It keeps its current toolbar until then." },
  quiet: { label: "Not seen lately", badge: "badge-warning", help: "No check for more than 14 days. The PC may be off, away or replaced." },
  waiting: { label: "Waiting for sign-in", badge: "badge-info", help: "It will update when someone next signs in to Windows." },
  ok: { label: "Up to date", badge: "badge-success", help: "It has the version it should have." },
};
const order = Object.keys(states) as PcState[];
const columns: [PcSort, string][] = [["name", "PC"], ["status", "Status"], ["rev", "Toolbar"], ["seen", "Last check"], ["revit", "Revit"], ["pyrevit", "pyRevit"], ["test", "Test group"]];
/** Days without a check before a PC is offered for removal. */
const gone = 90;

interface Props {
  pcs: Pc[];
  releases: Release[];
  on: boolean;
  onToggle(on: boolean): void;
  state: OfficeState;
  thisPc: string;
  newest: string;
  onSetUp(): void;
  onRefresh(): void;
  onTest(pc: string, on: boolean): void;
  onApprove(audience: Audience): void;
  onStop(): void;
  onRemove(pcs: string[]): void;
  onConfirm(c: Confirmation): void;
  /** The list of failing buttons. */
  children: ReactNode;
}

export function Office({ pcs, releases, on, state: office, thisPc, newest, onToggle, onSetUp, onRefresh, onTest, onApprove, onStop, onRemove, onConfirm, children }: Props) {
  const [extra, setExtra] = useState("");
  const [only, setOnly] = useState<PcState | "">("");
  const [sort, setSort] = useState<{ by: PcSort; down: boolean }>({ by: "status", down: false });
  const rows = sortPcs(pcs.map((pc) => ({ pc, state: pcState(pc, releases) })), sort.by, sort.down);
  const old = pcs.filter((p) => p.daysAgo > gone).map((p) => p.name);
  const remove = (names: string[]) => onConfirm({ title: names.length === 1 ? `Remove ${names[0]} from the list?` : `Remove ${names.length} PCs from the list?`, body: `${names.length === 1 ? "Its" : "Their"} status is deleted from the office folder. Nothing on the ${names.length === 1 ? "PC" : "PCs"} changes. A PC that is still in use comes back at its next sign-in, but not in the test group.`, yes: "Remove", loses: true, onYes: () => onRemove(names) });
  const count = (s: PcState) => rows.filter((r) => r.state === s).length;
  const shown = rows.filter((r) => !only || r.state === only);
  const unseen = office.testPcs.filter((t) => !pcs.some((p) => p.name.toLowerCase() === t.toLowerCase()));
  const approved = office.pyrevit;
  const locked = pcs.filter((p) => p.allUsers && p.pyrevit && approved && isOlder(p.pyrevit, approved.version)).length;
  const approve = (audience: Audience) => onConfirm({
    title: `Update pyRevit to ${shortVersion(newest)} on ${audience === "test" ? "the test group" : "every office PC"}?`,
    body: "The official installer is downloaded to your office folder and its signature is checked. PCs install it at the next sign-in, when Revit is closed. PCs where IT installed pyRevit for all users are left for IT.",
    yes: audience === "test" ? "Update the test group" : "Update everyone", onYes: () => onApprove(audience),
  });
  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Office PCs <HelpLink topic="office" /></h1>
        <div className="flex gap-2"><button className="btn bg-base-100" onClick={onRefresh}><RefreshCw size={16} aria-hidden /> Refresh</button><button className="btn bg-base-100" {...tip("Makes the script that installs the updater on each PC.")} onClick={onSetUp}><MonitorDown size={16} aria-hidden /> Set up office PCs</button></div>
      </div>
      {on ? (
        <>
          <p className="mt-2 text-lg">{pcs.length ? `${count("ok")} of ${pcs.length} ${pcs.length === 1 ? "PC is" : "PCs are"} up to date.` : "No PC has reported yet. Set up your office PCs, then sign in to Windows on one."}</p>
          {pcs.length > 0 && <><div role="group" aria-label="Filter PCs" className="mt-4 flex flex-wrap gap-2">
            <button className={`btn btn-sm ${only ? "bg-base-100" : "btn-neutral"}`} aria-pressed={!only} onClick={() => setOnly("")}>All {pcs.length}</button>
            {order.filter((s) => count(s) || only === s).map((s) => <button key={s} className={`btn btn-sm ${only === s ? "btn-neutral" : "bg-base-100"}`} aria-pressed={only === s} {...tip(states[s].help)} onClick={() => setOnly(s)}>{states[s].label} {count(s)}</button>)}
          </div>
          <div className="relative mt-4 overflow-x-auto rounded-box bg-base-100">
            <table className="w-full min-w-[44rem] text-sm">
              <thead><tr className="border-b border-base-300 text-left [&>th]:px-4 [&>th]:py-3 [&>th]:font-semibold">{columns.map(([by, text]) => (
                <th key={by} aria-sort={sort.by !== by ? undefined : sort.down ? "descending" : "ascending"}><button className="-mx-1 flex cursor-pointer items-center gap-1 rounded-field px-1 whitespace-nowrap hover:bg-base-200" onClick={() => setSort({ by, down: sort.by === by && !sort.down })}>{text}{sort.by === by && (sort.down ? <ArrowDown size={14} aria-hidden /> : <ArrowUp size={14} aria-hidden />)}</button></th>
              ))}<th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {shown.map(({ pc, state }) => (
                  <tr key={pc.name} className="border-b border-base-200 align-top last:border-0 [&>td]:px-4 [&>td]:py-2.5">
                    <td className="whitespace-nowrap">{pc.name}{pc.name.toLowerCase() === thisPc.toLowerCase() && <span className="block text-xs text-secondary">This PC</span>}</td>
                    <td><span className={`badge badge-sm ${states[state].badge}`} {...tip(states[state].help)}>{states[state].label}</span>{pc.error && <span className="mt-1 block text-xs">{pc.error}</span>}</td>
                    <td className="whitespace-nowrap">{pc.rev ? `Revision ${pc.rev}` : "None"}{pc.rev !== wantedRev(pc, releases) && <span className="block text-xs text-secondary">Should be {wantedRev(pc, releases)}</span>}</td>
                    <td className="whitespace-nowrap">{pc.seen}</td><td>{pc.revit || "None"}</td><td>{pc.pyrevit ? shortVersion(pc.pyrevit) : "None"}</td><td><input type="checkbox" className="checkbox checkbox-sm" aria-label={`${pc.name} is in the test group`} {...tip("Test PCs get new versions first.")} checked={pc.test} onChange={(e) => onTest(pc.name, e.target.checked)} /></td>
                    <td className="text-right"><button className="btn btn-ghost btn-square btn-xs" aria-label={`Remove ${pc.name} from the list`} {...tip("For a PC that is gone or renamed.")} onClick={() => remove([pc.name])}><Trash2 size={15} aria-hidden /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <p className="p-4 text-sm">No PCs have this status now.</p>}
          </div>
          {old.length > 0 && <p className="mt-3 text-sm text-secondary">{old.length} {old.length === 1 ? "PC has" : "PCs have"} not checked in for {gone} days. <button className="link" onClick={() => remove(old)}>Remove {old.length === 1 ? "it" : "them"} from the list</button></p>}
          </>}
        </>
      ) : <p className="mt-6 rounded-box bg-base-100 p-5">Status is off. PCs still update, but you can't see which ones did.</p>}
      {children}
      <section className="mt-4 rounded-box bg-base-100 p-5 text-sm">
        <h2 className="text-lg">Test group <HelpLink topic="testGroup" /></h2>
        <p className="mt-1 max-w-prose">These PCs get new versions first. {pcs.length ? "Tick them in the list, or add one by name." : "Add a PC by its Windows name."}</p>
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); onTest(extra, true); setExtra(""); }}>
          <input className="input input-sm" aria-label="PC name" placeholder={thisPc} value={extra} onChange={(e) => setExtra(e.target.value)} /><button className="btn btn-sm" disabled={!extra.trim()}>Add PC</button>
        </form>
        {unseen.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{unseen.map((t) => <li key={t} className="flex items-center gap-2">{t}<span className="text-secondary">has not reported</span><button className="btn btn-xs" aria-label={`Remove ${t} from the test group`} onClick={() => onTest(t, false)}>Remove</button></li>)}</ul>}
      </section>
      <section className="mt-4 rounded-box bg-base-100 p-5 text-sm">
        <h2 className="text-lg">pyRevit on office PCs <HelpLink topic="pyrevit" /></h2>
        <p className="mt-1 max-w-prose">{approved ? `${approved.audience === "test" ? "The test group" : "Every PC"} updates to pyRevit ${shortVersion(approved.version)} at sign-in.` : "Office PCs keep the pyRevit they have. You can update them from here."}{locked > 0 && ` ${locked} ${locked === 1 ? "PC has" : "PCs have"} it installed for all users, so IT needs to update ${locked === 1 ? "it" : "them"}.`}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {!newest && <p className="text-secondary">The newest version could not be checked. You may be offline.</p>}
          {newest && (!approved || isOlder(approved.version, newest)) && <button className="btn btn-sm" onClick={() => approve("test")}>Update the test group to {shortVersion(newest)}</button>}
          {newest && !(approved?.audience === "everyone" && !isOlder(approved.version, newest)) && <button className="btn btn-sm" onClick={() => approve("everyone")}>Update everyone to {shortVersion(newest)}</button>}
          {approved && <button className="btn btn-sm" onClick={onStop}>Stop pyRevit updates</button>}
        </div>
      </section>
      <section className="mt-4 rounded-box bg-base-100 p-5 text-sm">
        <label className="flex items-center gap-3 font-semibold"><input type="checkbox" className="toggle toggle-sm" checked={on} onChange={(e) => onToggle(e.target.checked)} />Office PCs report their status</label>
        <p className="mt-2 max-w-prose">They save it in your office's own folder. It shows the PC, not who used it, and nothing is sent to us. Tell staff it is on. <HelpLink topic="privacy" /></p>
      </section>
    </main>
  );
}
