import type { ButtonError } from "./bridge";
import type { Confirmation } from "./Dialogs";
import { HelpLink } from "./Help";
import { find, isButton, isGroup, oneLine, type PanelItem, type RibbonButton, type Toolbar } from "./toolbar";

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const day = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const folderName = (id: string) => id.split("/").at(-1)!;

/** The button as it is in the editor now, even if it has moved since it was published. */
export function buttonFor(t: Toolbar, e: ButtonError): RibbonButton | undefined {
  const at = find(t, e.button)?.item;
  if (at) return isButton(at) ? at : undefined;
  const found: RibbonButton[] = [];
  const look = (items: readonly PanelItem[]): void => items.forEach((x) => {
    if (x.kind === "separator") return;
    if (isGroup(x)) look([...x.items, ...x.hidden]);
    else if (folderName(x.id).toLowerCase() === folderName(e.button).toLowerCase()) found.push(x);
  });
  t.panels.forEach((p) => look([...p.items, ...p.hidden]));
  return found.length === 1 ? found[0] : undefined;
}
export const howOften = (e: ButtonError) => `Failed ${many(e.count, "time")}${e.runs ? ` in ${many(e.runs, "run")}` : ""} on ${many(e.pcs, "PC")}.`;

interface Props {
  on: boolean;
  pcs: number;
  errors: ButtonError[];
  toolbar: Toolbar;
  /** The newest revision everyone has. */
  live: number;
  ai: boolean;
  onToggle(on: boolean): void;
  onOpen(id: string): void;
  onFix(b: RibbonButton, e: ButtonError): void;
  onConfirm(c: Confirmation): void;
}
export function ButtonErrors({ on, pcs, errors, toolbar, live, ai, onToggle, onOpen, onFix, onConfirm }: Props) {
  const toggle = () => onConfirm(on
    ? { title: "Turn off button errors?", body: "What PCs have shared is deleted from the office folder now. Each PC stops noting errors at its next sign-in.", yes: "Turn off and delete", loses: true, onYes: () => onToggle(false) }
    : { title: "Find out which buttons fail?", body: "pyRevit will note each button run on office PCs. Your office folder gets only the button, the error, the day, the revision and Revit version, and how often it ran. Staff, PC and model names and file paths are taken out first, but an error can still quote other text from a model. The full notes stay on each PC for up to 30 days. Nothing is sent to us. Tell staff before you turn it on.", yes: "Turn on", onYes: () => onToggle(true) });
  return (
    <section aria-label="Button errors" className="mt-8 rounded-box bg-base-100 p-5 text-sm">
      <div className="flex flex-wrap items-center gap-3"><h2 className="mr-auto text-lg">Button errors <HelpLink topic="errors" /></h2><button className="btn btn-sm" onClick={toggle}>{on ? "Turn off" : "Turn on"}</button></div>
      {!on ? <p className="mt-1 max-w-prose">See which buttons fail in the office, and why. This is off.</p>
        : !pcs ? <p className="mt-1 max-w-prose">On. The first results take two sign-ins per PC: one to start noting errors, and one to share them.</p>
          : !errors.length ? <p className="mt-1">No button has failed in the last 30 days on {many(pcs, "PC")}.</p> : (
            <>
              <p className="mt-1">The last 30 days, from {many(pcs, "PC")}. PCs share at sign-in.</p>
              <ul className="mt-3 divide-y divide-base-200">
                {errors.map((e) => {
                  const b = buttonFor(toolbar, e);
                  const name = b ? oneLine(b.name) : folderName(e.button).replace(/\.\w+$/, "");
                  return (
                    <li key={e.button + e.what} className="flex flex-wrap items-start gap-3 py-3">
                      <div className="min-w-0 flex-1 basis-80">
                        <p><strong>{name}</strong> <span className="text-secondary">{howOften(e)}</span></p>
                        <p className="mt-1 break-words">{e.what}</p>
                        <p className="mt-1 text-xs text-secondary">Last seen {day(e.last)} in revision {e.rev}{e.revit.length > 0 && `, Revit ${e.revit.join(", ")}`}.{live > e.rev && ` Not seen in revision ${live}, which is live now.`}{!b && " This button is no longer in your toolbar."}</p>
                        {e.text && <details className="mt-1"><summary className="cursor-pointer text-xs">Full error</summary><pre className="mt-1 max-h-48 overflow-auto rounded-field bg-base-200 p-3 text-xs whitespace-pre-wrap">{e.text}</pre></details>}
                      </div>
                      {b && <div className="flex gap-2"><button className="btn btn-sm" aria-label={`Open ${name}`} onClick={() => onOpen(b.id)}>Open</button>{ai && (b.kind === "python" || b.kind === "csharp") && <button className="btn btn-sm" aria-label={`Ask AI to fix ${name}`} onClick={() => onFix(b, e)}>Ask AI to fix it</button>}</div>}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
    </section>
  );
}
