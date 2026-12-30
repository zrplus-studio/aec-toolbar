import { useState } from "react";
import type { Assistant, Editors, Settings as Prefs } from "./bridge";
import { AiSettings } from "./AiSettings";
import { Dialog } from "./Dialog";
import { HelpLink } from "./Help";
import { changelog, version } from "./changelog";

export interface Confirmation {
  title: string;
  body: string;
  yes: string;
  /** Deletes, replaces or drops something, so the button is red. */
  loses?: boolean;
  onYes(): void;
  /** A gentler choice, such as hiding instead of deleting. */
  other?: { label: string; run(): void };
}
/** The safe choice comes first, so it has the focus when the question opens. */
export function Confirm({ title, body, yes, loses, onYes, other, onClose }: Confirmation & { onClose(): void }) {
  const then = (run: () => void) => () => { run(); onClose(); };
  return (
    <Dialog title={title} onClose={onClose} actions={<>
      <button className="btn" onClick={onClose}>Cancel</button>
      {other && <button className="btn" onClick={then(other.run)}>{other.label}</button>}
      <button className={`btn ${loses ? "btn-error" : "btn-primary"}`} onClick={then(onYes)}>{yes}</button>
    </>}>
      <p>{body}</p>
    </Dialog>
  );
}

export function WhatsNew({ onClose }: { onClose(): void }) {
  return (
    <Dialog title="What's new" onClose={onClose} actions={<button className="btn" onClick={onClose}>Close</button>}>
      <p>You have version {version}.</p>
      {changelog.map((v) => (
        <section key={v.title}>
          <h3 className="mt-4 text-base">{v.title}</h3>
          {v.intro && <p className="mt-1">{v.intro}</p>}
          <ul className="mt-1 list-disc space-y-1 pl-5">{v.points.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      ))}
    </Dialog>
  );
}

export type Theme = Prefs["theme"];
export function Settings({ settings: { theme, textSize, ai }, tool, assistants, onAssistants, editors, onEditor, onChange, launcher, onLauncher, onStored, onClose }: { settings: Prefs; tool: Assistant; assistants: Assistant[]; onAssistants(list: Assistant[]): void; editors: Editors; onEditor(path?: string): void; onChange(s: Partial<Prefs>): void; launcher: boolean; onLauncher(on: boolean): void; onStored(): void; onClose(): void }) {
  return (
    <Dialog title="Settings" onClose={onClose} actions={<><button className="btn mr-auto" onClick={onStored}>What this app stores</button><button className="btn" onClick={onClose}>Close</button></>}>
      <div className="grid gap-5 sm:grid-cols-2">
      <fieldset className="space-y-2"><legend className="mb-2 font-semibold">Text size <HelpLink topic="look" /></legend>
        {([["normal", "Normal"], ["large", "Large"], ["larger", "Larger"]] as const).map(([v, label]) => (
          <label key={v} className="flex gap-3"><input type="radio" name="textSize" className="radio radio-sm" checked={textSize === v} onChange={() => onChange({ textSize: v })} />{label}</label>
        ))}
        <p className="text-secondary">Makes everything on screen bigger.</p>
      </fieldset>
      <fieldset className="space-y-2"><legend className="mb-2 font-semibold">App colours</legend>
        {([["system", "Match Windows"], ["light", "Light"], ["dark", "Dark"]] as const).map(([v, label]) => (
          <label key={v} className="flex gap-3"><input type="radio" name="theme" className="radio radio-sm" checked={theme === v} onChange={() => onChange({ theme: v })} />{label}</label>
        ))}
      </fieldset>
      </div>
      <fieldset className="fieldset mt-5"><legend className="fieldset-legend text-sm">Open scripts in <HelpLink topic="editor" /></legend>
        <div className="flex flex-wrap gap-2">
          <select className="select w-full max-w-xs" aria-label="Open scripts in" value={editors.chosen.path} onChange={(e) => onEditor(e.target.value)}>{editors.all.map((e) => <option key={e.path} value={e.path}>{e.name}</option>)}</select>
          <button className="btn" onClick={() => onEditor()}>Choose another</button>
        </div>
      </fieldset>
      <label className="mt-5 flex items-start gap-3"><input type="checkbox" className="toggle toggle-sm mt-0.5" checked={ai} onChange={(e) => onChange({ ai: e.target.checked })} /><span>Offer AI help with scripts<span className="block text-secondary">Uses an AI program, a model on your PC or an online service you choose. Everything else works without it.</span></span></label>
      {ai && (
        <AiSettings tool={tool} assistants={assistants} onChoose={(assistant) => onChange({ assistant })} onAssistants={onAssistants} />
      )}
      <label className="mt-5 flex items-start gap-3"><input type="checkbox" className="toggle toggle-sm mt-0.5" checked={launcher} onChange={(e) => onLauncher(e.target.checked)} /><span>Put a button in my Revit that opens this app<span className="block text-secondary">It goes on the pyRevit tab, on this PC only. Restart Revit to see it.</span></span></label>
    </Dialog>
  );
}

const kinds = ["Something is broken", "I have an idea", "I have a question"];
/** `page` is the public issues page, or empty until there is one. */
export function Feedback({ report, page, onClose }: { report: string; page: string; onClose(): void }) {
  const [kind, setKind] = useState(kinds[0]);
  const [words, setWords] = useState("");
  const [attach, setAttach] = useState(false);
  const [done, setDone] = useState("");
  const message = [`${kind}`, words.trim(), `App version ${version}`, attach && report].filter(Boolean).join("\n\n");
  const copy = () => navigator.clipboard.writeText(message).then(() => setDone("Copied."), () => setDone("Windows blocked the copy. Select the text above and press Ctrl+C."));
  return (
    <Dialog title="Send feedback" onClose={onClose} actions={<>
      <button className="btn" onClick={onClose}>Close</button>
      <button className={`btn ${page ? "" : "btn-primary"}`} disabled={!words.trim()} onClick={copy}>Copy</button>
      {page && <a className="btn btn-primary" aria-disabled={!words.trim()} href={`${page}?title=${encodeURIComponent(kind)}&body=${encodeURIComponent(message.slice(0, 6000))}`} target="_blank" rel="noreferrer">Continue on GitHub</a>}
    </>}>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2"><legend className="mb-2 font-semibold">What is it about?</legend>
        {kinds.map((k) => <label key={k} className="flex gap-2"><input type="radio" name="kind" className="radio radio-sm" checked={kind === k} onChange={() => setKind(k)} />{k}</label>)}
      </fieldset>
      <fieldset className="fieldset"><legend className="fieldset-legend text-sm">Tell us more</legend>
        <textarea className="textarea w-full" rows={4} value={words} onChange={(e) => { setWords(e.target.value); setDone(""); }} />
      </fieldset>
      <label className="flex gap-3"><input type="checkbox" className="checkbox checkbox-sm" checked={attach} onChange={(e) => setAttach(e.target.checked)} />Add the support report, with names and paths removed</label>
      <details><summary className="cursor-pointer font-semibold">See exactly what will be shared</summary><pre className="mt-2 max-h-48 overflow-auto rounded-field bg-base-200 p-3 font-sans text-xs whitespace-pre-wrap">{message}</pre></details>
      <p className="text-secondary">{page ? "GitHub is public. Leave out project and client names. You press Submit there, so nothing is sent from here." : "There is no feedback page yet. Copy this and send it to the person who gave you the app. Leave out project and client names."}</p>
      {done && <p role="status" className="alert">{done}</p>}
    </Dialog>
  );
}
