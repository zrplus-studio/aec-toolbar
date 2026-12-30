import { useEffect, useState } from "react";
import { call } from "./bridge";
import { Dialog } from "./Dialog";
import { Confirm, type Confirmation } from "./Dialogs";
import { asText, groups, size, type Place } from "./places";

/** Lists everything the app made, so people can check it, tidy it or remove it. */
export function Stored({ onCleared, onClose }: { onCleared(): void; onClose(): void }) {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [problem, setProblem] = useState("");
  const [ask, setAsk] = useState<Confirmation | null>(null);
  const [copied, setCopied] = useState("");
  const get = (method: string, args = {}) => call<Place[]>(method, args).then((p) => { setPlaces(p); setProblem(""); }, (e: Error) => setProblem(e.message));
  useEffect(() => { get("stored"); }, []);
  const copy = () => navigator.clipboard.writeText(asText(places ?? [])).then(() => setCopied("Copied"), () => setProblem("Windows blocked the copy."));
  return (
    <>
      <Dialog wide help="stored" title="What this app stores" onClose={onClose} actions={<><button className="btn" disabled={!places} onClick={copy}>{copied || "Copy the list"}</button><button className="btn" onClick={onClose}>Close</button></>}>
        <p>Everything stays on this PC and in your office folder. Your own toolbars stay where you keep them and are not listed.</p>
        {problem && <p role="alert" className="alert alert-warning">{problem}</p>}
        {!places && !problem && <p role="status"><span className="loading loading-spinner loading-sm mr-2" aria-hidden />Looking.</p>}
        {places && groups.map((g) => {
          const found = places.filter((p) => g.places[p.id]);
          return found.length > 0 && (
            <section key={g.title}>
              <h3 className="mt-6 text-base">{g.title}</h3>
              <ul className="mt-1 divide-y divide-base-300">
                {found.map((p) => {
                  const m = g.places[p.id];
                  return (
                    <li key={p.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3">
                      <div className="min-w-0 flex-[1_1_20rem]"><p><span className="font-semibold">{m.name}</span> <span className="text-secondary">{size(p.bytes)}</span></p><p>{m.what}</p><p className="mt-0.5 text-xs break-all text-secondary">{p.path}</p></div>
                      <div className="flex gap-2">
                        {m.clear && <button className="btn btn-sm" aria-label={`${m.clear.button}: ${m.name}`} onClick={() => setAsk({ title: m.clear!.title, body: m.clear!.body, yes: m.clear!.yes, loses: true, onYes: () => { get("clearStored", { id: p.id }).then(onCleared); } })}>{m.clear.button}</button>}
                        <button className="btn btn-sm" aria-label={`Show ${m.name} in its folder`} onClick={() => call("showStored", { id: p.id }).catch((e: Error) => setProblem(e.message))}>Show</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        <details className="pt-3"><summary className="cursor-pointer font-semibold">Remove everything from this PC</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>On Edit, click Stop showing in my Revit for each toolbar you tried. In Settings, turn off the button in your Revit.</li>
            <li>If this PC has the office updater, turn off Button errors on Office PCs and sign in to Windows once. Then run the set-up script again with <code>-Uninstall</code>.</li>
            <li>Close this app. Delete its folder, and the folder <code>%LOCALAPPDATA%\AEC Toolbar</code>. That folder also holds your backups and the published toolbar.</li>
          </ol>
          <p className="mt-2">Your toolbars, the office folder and pyRevit stay. Delete the office folder only when no PC uses it any more.</p>
        </details>
      </Dialog>
      {ask && <Confirm {...ask} onClose={() => setAsk(null)} />}
    </>
  );
}
