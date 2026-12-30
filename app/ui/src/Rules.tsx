import { useEffect, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { call, type ListedCommand } from "./bridge";
import type { Confirmation } from "./Dialogs";
import { HelpLink } from "./Help";
import { commandName, commands, dropRule, isCommon, linkProblem, newRule, ruleId, search, setRule } from "./officeRules";
import { tip } from "./Tips";
import type { OfficeRule, Toolbar } from "./toolbar";

const most = 30;
const groups = [...new Set(commands.map((c) => c.group))];

interface Props {
  toolbar: Toolbar;
  saved: boolean;
  onChange(t: Toolbar): void;
  onSave(): void;
  onConfirm(c: Confirmation): void;
}

export function Rules({ toolbar, saved, onChange, onSave, onConfirm }: Props) {
  const { rules, ownRules } = toolbar;
  const free = commands.filter((c) => !rules.some((r) => r.command === c.id) && !ownRules.includes(c.id));
  const [all, setAll] = useState<ListedCommand[]>();
  const [query, setQuery] = useState("");
  useEffect(() => { call<ListedCommand[]>("revitCommands").then(setAll, () => setAll([])); }, []);
  const found = search(all ?? [], query);
  const add = (command: string, name = "") => {
    onChange(setRule(toolbar, newRule(command, name)));
    setQuery("");
    setTimeout(() => document.getElementById(ruleId(command))?.querySelector("textarea")?.focus());
  };
  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl">Office rules <HelpLink topic="rules" /></h1>
        <span role="status" className="text-sm">{saved ? "All changes saved" : "Not saved yet"}</span>
        <button className="btn btn-primary btn-sm" disabled={saved} onClick={onSave}><Save size={15} aria-hidden /> Save</button>
      </div>
      <p className="mt-2 max-w-prose">Show staff a message when they start a Revit command. Rules go out with your toolbar when you publish.</p>
      <label className="mt-5 flex flex-wrap items-center gap-3 text-sm font-semibold">Add a rule for
        <select className="select w-72" value="" onChange={(e) => add(e.target.value)}>
          <option value="" disabled>Choose a common command</option>
          {groups.map((g) => <optgroup key={g} label={g}>{free.filter((c) => c.group === g).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
        </select>
      </label>
      {all && all.length > 0 && (
        <div className="mt-3">
          <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">or find another
            <input type="search" className="input w-72" placeholder="Search all Revit commands" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {query.trim() && (
            <div className="mt-3 rounded-box bg-base-100 p-2 text-sm">
              <p role="status" className="px-3 py-1 text-secondary">{!found.length ? "No command matches. Try the name Revit shows on the ribbon." : found.length > most ? `Showing ${most} of ${found.length}. Type more to narrow it down.` : `${found.length} found.`}</p>
              <ul className="max-h-80 overflow-y-auto">
                {found.slice(0, most).map((c) => {
                  const used = rules.some((r) => r.command === c.id) ? "Has a rule" : ownRules.includes(c.id) ? "Has its own script" : "";
                  return (
                    <li key={c.id}><button className="btn btn-ghost h-auto w-full justify-start gap-3 py-2 text-left font-normal" disabled={!!used} onClick={() => add(c.id, c.name)}>
                      <span className="min-w-0 flex-1"><span className="block font-semibold">{c.name}</span>{c.where && <span className="block text-xs text-secondary">{c.where}</span>}</span>
                      {used ? <span className="text-xs">{used}</span> : !isCommon(c.id) && <span className="badge badge-info badge-sm">Not tested</span>}
                    </button></li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
      {all && !all.length && <p className="mt-3 text-sm text-secondary">Revit's full command list was not found on this PC, so only the common commands are here.</p>}
      {!rules.length && <p className="mt-6 rounded-box bg-base-100 p-5">There are no rules yet. Start with one or two. Staff stop reading messages they see all day.</p>}
      <ul className="mt-6 space-y-4">
        {rules.map((r) => <li key={r.command} id={ruleId(r.command)}><Rule rule={r} onChange={(next) => onChange(setRule(toolbar, next))} onRemove={() => onConfirm({ title: `Remove the ${commandName(r.command, r.name)} rule?`, body: "Staff stop seeing it after you publish. You can undo this on the Edit screen until you close the app.", yes: "Remove", loses: true, onYes: () => onChange(dropRule(toolbar, r.command)) })} /></li>)}
      </ul>
      {ownRules.length > 0 && <p className="mt-5 text-sm text-secondary">Your toolbar has its own scripts for {ownRules.map((id) => commandName(id, all?.find((c) => c.id === id)?.name)).join(", ")}. This app leaves them alone.</p>}
    </main>
  );
}

function Rule({ rule: r, onChange, onRemove }: { rule: OfficeRule; onChange(r: OfficeRule): void; onRemove(): void }) {
  const name = commandName(r.command, r.name);
  const problem = linkProblem(r.link);
  const set = (patch: Partial<OfficeRule>) => onChange({ ...r, ...patch });
  return (
    <section aria-label={`${name} rule`} className="grid gap-6 rounded-box bg-base-100 p-5 lg:grid-cols-[1.2fr_1fr]">
      <div className="min-w-0">
        <div className="flex items-center gap-2"><h2 className="mr-auto text-xl">{name}</h2><button className="btn btn-ghost btn-sm" aria-label={`Remove the ${name} rule`} onClick={onRemove}><Trash2 size={15} aria-hidden /> Remove</button></div>
        {!isCommon(r.command) && <p className="mt-1 text-sm"><span className="badge badge-info badge-sm mr-2">Not tested</span>Revit doesn't allow a rule on every command. Try this one with the test group first.</p>}
        <fieldset className="fieldset"><legend className="fieldset-legend text-sm">Message</legend>
          <textarea className="textarea w-full" rows={3} aria-label={`Message for ${name}`} placeholder="Say what to do instead, and who to ask." value={r.message} onChange={(e) => set({ message: e.target.value })} />
        </fieldset>
        <fieldset className="fieldset"><legend className="fieldset-legend text-sm">Link to your guide (optional)</legend>
          <input className="input w-full" aria-label={`Guide for ${name}`} aria-invalid={!!problem} placeholder="https://" value={r.link} onChange={(e) => set({ link: e.target.value.trim() })} />{problem && <p className="label text-error">{problem}</p>}
        </fieldset>
        <fieldset className="mt-3 space-y-2 text-sm"><legend className="mb-2 font-semibold">Then</legend>
          <label className="flex gap-3"><input type="radio" name={r.command} className="radio radio-sm" checked={!r.stop} onChange={() => set({ stop: false })} />Let them carry on</label>
          {!r.stop && <label className="ml-8 flex gap-3" {...tip("They see it again after Revit is restarted.")}><input type="checkbox" className="checkbox checkbox-sm" checked={r.once} onChange={(e) => set({ once: e.target.checked })} />Stay quiet after they carry on once</label>}
          <label className="flex gap-3"><input type="radio" name={r.command} className="radio radio-sm" checked={r.stop} onChange={() => set({ stop: true, once: false })} />Stop the command</label>
        </fieldset>
      </div>
      <figure className="min-w-0 self-start">
        <figcaption className="mb-2 text-sm text-secondary">Roughly what staff see</figcaption>
        <div className="rounded-field border border-base-300 text-sm">
          <p className="border-b border-base-300 bg-base-200 px-4 py-2">{name}</p>
          <div className="space-y-3 p-4">
            <p className="text-base font-semibold">{name}</p>
            <p className="break-words whitespace-pre-wrap">{r.message || "Your message"}</p>
            {r.link && <p className="font-semibold text-primary">Open the office guide</p>}
            {!r.stop && <p className="font-semibold text-primary">Carry on</p>}
            <p className="text-right"><span className="inline-block rounded-field border border-base-300 px-4 py-1">{r.stop ? "Close" : "Cancel"}</span></p>
          </div>
        </div>
      </figure>
    </section>
  );
}
