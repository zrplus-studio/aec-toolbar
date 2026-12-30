import { useEffect, useState } from "react";
import { Check, TriangleAlert, X } from "lucide-react";
import { badgesFor, oneLine, type Change } from "./toolbar";
import { grouped, type Issue } from "./checks";
import { HelpLink } from "./Help";
import { ProductLogo } from "./Promo";
import type { Confirmation } from "./Dialogs";
import { tip } from "./Tips";
import { when, type Audience, type Release } from "./pcs";
import type { Product } from "./products";
import { ReviewList } from "./Review";
import type { ReviewFile } from "./bridge";

const words: Record<Change["type"], string> = {
  added: "Added", removed: "Removed", moved: "Moved", renamed: "Renamed", edited: "Edited", code: "Script", hidden: "Hidden", shown: "Shown", rule: "Rule",
};
const who = (a: Audience) => (a === "test" ? "Test group" : "Everyone");

/** How many revisions keep their files when old ones are deleted. */
const keepFiles = 10;

interface Props {
  folder: string;
  onFolder(): void;
  saved: boolean;
  changes: Change[];
  releases: Release[];
  issues: Issue[];
  /** Null while they are being compared. */
  files: ReviewFile[] | null;
  fileName(f: ReviewFile): string;
  onRead(f: ReviewFile): void;
  onReadAll(): void;
  onSave(): void;
  testPcs: number;
  badges: boolean;
  onBadges(on: boolean): void;
  onFix(id: string): void;
  ai: boolean;
  onReview(): void;
  onConfirm(c: Confirmation): void;
  moreTools: boolean;
  onMoreTools(on: boolean): void;
  /** Empty until the page is online. */
  moreToolsUrl: string;
  onPublish(note: string, audience: Audience): void;
  onRelease(rev: number): void;
  onRollBack(r: Release): void;
  /** Old revisions that nobody can go back to. */
  withoutFiles: number[];
  /** Revisions that office PCs should have now. */
  inUse: number[];
  onDeleteOld(keep: number): void;
  onOffice(): void;
  onEdit(): void;
  justPublished: Release | null;
  suggestion?: Product;
  onDismissSuggestion(): void;
}

export function Publish(p: Props) {
  const [note, setNote] = useState("");
  const [audience, setAudience] = useState<Audience>("test");
  const [tested, setTested] = useState(false);
  const first = !p.releases.length;
  const spare = p.releases.slice(keepFiles).filter((r) => !p.withoutFiles.includes(r.rev) && !p.inUse.includes(r.rev)).length;
  const next = (p.releases[0]?.rev ?? 0) + 1;
  const publish = () => p.onPublish(note.trim(), audience);
  const done = p.justPublished?.rev;
  useEffect(() => { if (done) { setNote(""); setTested(false); } }, [done]);
  const fill = () => setNote(first ? "First office toolbar." : p.changes.slice(0, 4).map((c) => `${words[c.type]}: ${c.text}.`).join(" ") + (p.changes.length > 4 ? ` And ${p.changes.length - 4} more.` : ""));
  const scripts = p.changes.filter((c) => c.type === "code" || (c.type === "added" && !c.text.endsWith(" panel") && !c.text.endsWith(" tab"))).length;
  const blocked = p.issues.some((i) => i.level === "stop");
  const unsaved = !first && scripts > 0 && !p.saved;
  const unread = !first && (unsaved || !p.files || p.files.some((f) => !f.read));
  const ready = p.changes.length > 0 && !blocked && !unread && note.trim() && (!scripts || tested);
  const marks = first ? [] : [...badgesFor(p.changes).values()];
  const marked = (["New", "Updated"] as const).map((b) => [b, marks.filter((m) => m === b).length] as const).filter(([, n]) => n);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-3xl">Publish to the office <HelpLink topic="publish" /></h1>

      <p className="mt-2 text-sm break-all text-secondary">Office folder: {p.folder} <button className="link" onClick={p.onFolder}>Change</button></p>

      {p.justPublished && (
        <div className="mt-6 space-y-2">
          <div role="status" className="alert alert-success">
            <Check size={18} aria-hidden />
            <span>Revision {p.justPublished.rev} is published to {p.justPublished.audience === "test" ? "the test group" : "everyone"}. PCs pick it up at the next Windows sign-in. <button className="link" onClick={p.onOffice}>See which PCs have it</button></span>
          </div>
          {p.suggestion && (
            <aside aria-label="Suggestion" className="flex items-start gap-3 rounded-box bg-base-100 p-4 text-sm">
              <ProductLogo product={p.suggestion} size={32} />
              <p className="flex-1"><strong>Also made by us:</strong> {p.suggestion.summary} It helps keep this app free.{" "}
                {p.suggestion.url ? <a className="link" href={p.suggestion.url} target="_blank" rel="noreferrer">See {p.suggestion.name}</a> : <span className="text-secondary">Coming soon.</span>}
              </p>
              <button className="btn btn-ghost btn-sm" onClick={p.onDismissSuggestion}><X size={14} aria-hidden /> Don't show again</button>
            </aside>
          )}
        </div>
      )}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_1.35fr] [&>section]:min-w-0">
        <section className="rounded-box bg-base-100 p-6">
          <h2 className="text-xl">Revision {next}</h2>
          {first ? <p className="mt-3 text-sm">This is the first version your office gets, so it includes every button.</p> : p.changes.length ? (
            <ul className="mt-3 max-h-96 divide-y divide-base-200 overflow-y-auto text-sm">
              {p.changes.map((c) => (
                <li key={c.type + c.id + c.text} className="grid grid-cols-[4.75rem_1fr] py-2"><span className="font-semibold">{words[c.type]}</span><span>{c.text}</span></li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm">Your toolbar matches the latest revision. <button className="link" onClick={p.onEdit}>Edit the toolbar</button> to make a new one.</p>
          )}

          {p.changes.length > 0 && (
            <>
              <h3 className="mt-6">Check before publishing</h3>
              {p.issues.length ? (
                <ul className="mt-2 space-y-2 text-sm">
                  {grouped(p.issues).map((g) => (
                    <li key={g.level + g.text} className="flex items-start gap-2">
                      <span className={`badge badge-sm mt-0.5 shrink-0 ${g.level === "stop" ? "badge-error" : "badge-info"}`}>{g.level === "stop" ? "Must fix" : "Advice"}</span>
                      {g.items.length === 1 ? (
                        <>
                          <span className="flex-1"><strong>{oneLine(g.items[0].name)}:</strong> {g.text}</span>
                          <button className="btn btn-xs" aria-label={`Open ${g.items[0].name}`} {...tip("Opens it in the editor.")} onClick={() => p.onFix(g.items[0].id)}>Open</button>
                        </>
                      ) : (
                        <details className="flex-1"><summary className="cursor-pointer"><strong>{g.items.length} items:</strong> {g.text}</summary>
                          <div className="mt-1 flex max-h-40 flex-wrap gap-1 overflow-y-auto">{g.items.map((i) => <button key={i.id} className="btn btn-xs font-normal" {...tip("Opens it in the editor.")} onClick={() => p.onFix(i.id)}>{i.name}</button>)}</div>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 flex gap-2 text-sm"><Check size={16} className="mt-0.5" aria-hidden /> No problems found.</p>}
              {unsaved ? (
                <section aria-label="Scripts to check"><h3 className="mt-6">Scripts to check <HelpLink topic="review" /></h3><p className="mt-1 text-sm">Save first, so you read exactly what will be published. <button className="btn btn-xs" onClick={p.onSave}>Save now</button></p></section>
              ) : !first && <ReviewList files={p.files} nameOf={p.fileName} onOpen={p.onRead} onAll={() => p.onConfirm({ title: "Mark every script as read?", body: "Do this only if someone has checked them another way. The revision schedule will say they were read.", yes: "Mark as read", onYes: p.onReadAll })} />}
              {!first && !unsaved && !!p.files?.length && p.ai && <button className="btn btn-xs mt-2" {...tip("Your AI tool compares both versions and points out risks.")} onClick={p.onReview}>Ask AI to review them</button>}
              <fieldset className="fieldset mt-4">
                <legend className="fieldset-legend text-sm">What changed, in your words</legend>
                <textarea className="textarea w-full" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Renumber Sheets now skips cover sheets." />
                <button type="button" className="btn btn-xs justify-self-start" {...tip("Starts the note from the list above. You can edit it.")} onClick={fill}>Fill in from the changes</button>
              </fieldset>
              <fieldset className="mt-4 space-y-2 text-sm">
                <legend className="mb-2 font-semibold">Who gets it</legend>
                <label className="flex gap-3"><input type="radio" name="who" className="radio radio-sm" checked={audience === "test"} onChange={() => setAudience("test")} /><span>Test group first<span className="block text-secondary">{p.testPcs ? `${p.testPcs} ${p.testPcs === 1 ? "PC" : "PCs"}. Send it to everyone when you are happy.` : "No PCs are in it yet. Tick some on the Office PCs page."}</span></span></label>
                <label className="flex gap-3"><input type="radio" name="who" className="radio radio-sm" checked={audience === "everyone"} onChange={() => setAudience("everyone")} />Everyone</label>
              </fieldset>
              <div className="mt-5 border-t border-base-200 pt-4 text-sm">
                <label className="flex items-center gap-3"><input type="checkbox" className="toggle toggle-sm" checked={p.badges} onChange={(e) => p.onBadges(e.target.checked)} /><span>Mark changed buttons in Revit <HelpLink topic="badges" /></span></label>
                <p className="mt-1 mb-4 text-secondary">{!p.badges ? "Staff won't see any badges." : first ? "Nothing is marked the first time, because everything is new." : marked.length ? marked.map(([b, n]) => `${n} marked ${b}`).join(", ") + "." : "Only moves so far, and those get no badge."}</p>
                <label className="flex items-center gap-3"><input type="checkbox" className="toggle toggle-sm" checked={p.moreTools && !!p.moreToolsUrl} disabled={!p.moreToolsUrl} onChange={(e) => p.onMoreTools(e.target.checked)} />Include the More tools button</label>
                <p className="mt-1 text-secondary">{p.moreToolsUrl ? <>It opens a web page about our other products, which keeps this app free. It is added only to the published copy. <a className="link" href={p.moreToolsUrl} target="_blank" rel="noreferrer">See what staff see</a></> : "Not available yet, because our web page is not online."}</p>
              </div>
              {scripts > 0 && (
                <label className="alert alert-warning mt-3 items-start text-sm">
                  <input type="checkbox" className="checkbox checkbox-sm bg-base-100" checked={tested} onChange={(e) => setTested(e.target.checked)} />
                  <span>I tested {first ? "these buttons" : scripts === 1 ? "the script" : `the ${scripts} scripts and buttons`}{!first && " that changed"}. Published buttons can change a model without asking first.</span>
                </label>
              )}
              <button className="btn btn-primary btn-block mt-5" disabled={!ready} onClick={() => audience === "test" ? publish() : p.onConfirm({ title: `Publish revision ${next} to everyone?`, body: "Every office PC picks it up at the next sign-in. You can roll back later.", yes: "Publish to everyone", onYes: publish, other: { label: "Choose the test group", run: () => setAudience("test") } })}>{p.saved ? "Publish" : "Save and publish"} revision {next}</button>
              {!ready && <p className="mt-2 text-sm text-secondary">{blocked ? "Fix the items marked Must fix first." : unsaved ? "Save, then read the changed scripts." : unread ? "Read the changed scripts first." : !note.trim() ? "Add a note so staff and future you know what changed." : "Confirm you tested the changed content."}</p>}
            </>
          )}
        </section>

        <section>
          <h2 className="text-xl">Revision schedule <HelpLink topic="rollback" /></h2>
          <div className="relative mt-3 overflow-x-auto border-2 border-base-content bg-base-100">
            <table className="w-full min-w-[26rem] border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-base-content text-left [&>th]:px-3 [&>th]:py-2 [&>th]:font-semibold">
                  <th>Rev</th><th>Date</th><th>Note</th><th>Sent to</th><th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {first && <tr><td colSpan={5} className="px-3 py-6">Nothing is published yet.</td></tr>}
                {p.releases.map((r, i) => {
                  const live = p.releases.find((x) => x.audience === "everyone") === r;
                  return (
                    <tr key={r.rev} className="border-b border-base-300 align-top last:border-0 [&>td]:px-3 [&>td]:py-3">
                      <td><Delta n={r.rev} on={live} /></td>
                      <td className="whitespace-nowrap">{when(r.date)}<span className="block text-secondary">{r.by}</span></td>
                      <td className="max-w-64">{r.note}{r.checks && <span className="block text-secondary">{r.checks.read} {r.checks.read === 1 ? "script" : "scripts"} read{r.checks.tested > 0 && `, ${r.checks.tested} tested in Revit`}</span>}</td>
                      <td className="whitespace-nowrap">{who(r.audience)}{live && <span className="block font-semibold text-primary">Live now</span>}</td>
                      <td className="text-right">
                        {i === 0 && r.audience === "test" ? <button className="btn btn-sm whitespace-nowrap" {...tip("The test group is happy, so give this version to the whole office.")} onClick={() => p.onConfirm({ title: `Send revision ${r.rev} to everyone?`, body: "Every office PC picks it up at the next sign-in. You can roll back later.", yes: "Send to everyone", onYes: () => p.onRelease(r.rev) })}>Send to everyone</button>
                          : p.withoutFiles.includes(r.rev) ? <span className="text-secondary">Files deleted</span>
                          : i > 0 && r.audience === "everyone" ? <button className="btn btn-sm whitespace-nowrap" {...tip(`Publishes revision ${r.rev} again. You can review it first.`)} onClick={() => p.onRollBack(r)}>Roll back to {r.rev}</button> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 flex gap-2 text-sm text-secondary"><TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> Rolling back publishes the older toolbar as a new revision. Nothing is deleted, and Revit is never closed.</p>
          {spare > 0 && <p className="mt-2 text-sm text-secondary">{spare} old {spare === 1 ? "revision takes" : "revisions take"} up space in the office folder. <button className="link" onClick={() => p.onConfirm({ title: `Delete the files of ${spare} old ${spare === 1 ? "revision" : "revisions"}?`, body: `The newest ${keepFiles} stay, and so does any revision PCs still use. The old ones stay in the schedule, but you can't roll back to them. You can't undo this.`, yes: "Delete old files", loses: true, onYes: () => p.onDeleteOld(keepFiles) })}>Delete their files</button></p>}
        </section>
      </div>
    </main>
  );
}

/** The revision triangle used on drawing sheets. */
function Delta({ n, on }: { n: number; on: boolean }) {
  return (
    <svg viewBox="0 0 40 36" width="40" height="36" role="img" aria-label={`Revision ${n}`}>
      <path d="M20 3 38 34H2Z" strokeWidth="2" strokeLinejoin="round" className={`stroke-base-content ${on ? "fill-accent" : "fill-base-100"}`} />
      <text x="20" y="29" textAnchor="middle" className={`font-head text-[15px] font-semibold ${on ? "fill-accent-content" : "fill-base-content"}`}>{n}</text>
    </svg>
  );
}

/** Shown on Publish and Office PCs until the office has a shared folder. */
export function NoFolder({ title, onFolder }: { title: string; onFolder(): void }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-3xl">{title}</h1>
      <p className="mt-3">Choose a shared folder on your office network. Published versions are kept there, and office PCs copy the latest one from it.</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
        <li>Make a new, empty folder for it, such as \\server\BIM\Toolbar.</li>
        <li>Staff need to read it. Only people who publish need to change it.</li>
        <li>To see which PCs are up to date, let staff also write to its status folder.</li>
      </ul>
      <button className="btn btn-primary mt-6" onClick={onFolder}>Choose the office folder</button>
    </main>
  );
}
