import { useMemo } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { Dialog } from "./Dialog";
import { HelpLink } from "./Help";
import { lines, parts } from "./diff";
import { Test, testWords } from "./Test";
import { tip } from "./Tips";
import type { ReviewFile, TestResult } from "./bridge";

const words = { added: "New", changed: "Changed", removed: "Removed" };
export const canTest = (f: ReviewFile) => f.change !== "removed" && !!f.item && /(^|[/_])script\.py$/i.test(f.path);

interface ListProps {
  files: ReviewFile[] | null;
  /** The button's name, or empty for a shared file. */
  nameOf(f: ReviewFile): string;
  onOpen(f: ReviewFile): void;
  onAll(): void;
}

/** Every changed file that can run, and whether it was read. */
export function ReviewList({ files, nameOf, onOpen, onAll }: ListProps) {
  if (!files) return <p role="status" className="mt-6 flex items-center gap-2 text-sm"><span className="loading loading-spinner loading-sm" aria-hidden /> Comparing scripts with the published version.</p>;
  if (!files.length) return null;
  const left = files.filter((f) => !f.read).length;
  return (
    <section aria-label="Scripts to check">
      <h3 className="mt-6">Scripts to check <HelpLink topic="review" /></h3>
      <p className="mt-1 text-sm text-secondary">{left ? `${left} of ${files.length} still to read.` : "All read."} Buttons run without asking first, so read what changed.</p>
      <ul className="mt-2 max-h-80 divide-y divide-base-200 overflow-y-auto text-sm">
        {files.map((f) => {
          const risks = f.risks.filter((r) => r.new).length;
          return (
            <li key={f.path} className="flex items-center gap-2 py-2">
              {f.read ? <Check size={16} className="shrink-0 text-primary" aria-label="Read" /> : <span className="w-4 shrink-0" />}
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{nameOf(f) || "Shared code"}</span>
                <span className="block text-xs break-words text-secondary">{f.path.split("/").at(-1)}. {words[f.change]}.{risks > 0 && ` ${risks} ${risks === 1 ? "thing" : "things"} to look at.`}{f.test && ` Test: ${testWords[f.test.state].toLowerCase()}.`}</span>
              </span>
              <button className="btn btn-xs" aria-label={`${f.read ? "Read again" : "Read"}: ${nameOf(f) || f.path}`} onClick={() => onOpen(f)}>{f.read ? "Read again" : "Read"}</button>
            </li>
          );
        })}
      </ul>
      {left > 10 && <button className="btn btn-xs mt-2" {...tip("For when someone already checked these elsewhere, such as in Git.")} onClick={onAll}>Mark all {files.length} as read</button>}
    </section>
  );
}

interface FileProps {
  file: ReviewFile;
  name: string;
  /** How many others are still unread. */
  left: number;
  onRead(on: boolean): void;
  onResult(r: TestResult): void;
  onFix?(problem: string): void;
  onClose(): void;
}
export function ReviewDialog({ file: f, name, left, onRead, onResult, onFix, onClose }: FileProps) {
  const shown = useMemo(() => parts(lines(f.before ?? "", f.after ?? "")), [f]);
  return (
    <Dialog wide help="review" title={`${name || "Shared code"}: ${f.path.split("/").at(-1)}`} onClose={onClose} actions={<>
      <button className="btn" onClick={onClose}>Close</button>
      {f.read ? <button className="btn" onClick={() => onRead(false)}>Mark as not read</button> : <button className="btn btn-primary" onClick={() => onRead(true)}>{left ? "Mark as read, next" : "Mark as read"}</button>}
    </>}>
      <p className="text-xs break-all text-secondary">{f.path}</p>
      {f.risks.length > 0 && (
        <ul className="space-y-1" aria-label="Things to look at">
          {f.risks.map((r) => <li key={r.text} className="flex gap-2"><TriangleAlert size={16} className={`mt-0.5 shrink-0 ${r.new ? "text-error" : "text-secondary"}`} aria-hidden /><span>{r.text} <span className="text-secondary">{r.lines.length === 1 ? "Line" : "Lines"} {r.lines.slice(0, 8).join(", ")}{r.lines.length > 8 && " and more"}.{!r.new && " Already in the published version."}</span></span></li>)}
        </ul>
      )}
      {!f.text ? <p className="alert alert-warning">This file can't be shown as text. Only publish it if you know where it came from.</p>
        : !shown.length ? <p>Only the line endings changed.</p> : (
          <div role="region" aria-label="Changes" tabIndex={0} className="max-h-[50vh] overflow-auto rounded-field border border-base-300 font-mono text-xs">
            {shown.map((part, i) => (
              <div key={i} className={`min-w-max ${i ? "border-t border-base-300" : ""}`}>
                {part.map((l, k) => (
                  <div key={k} className={`flex whitespace-pre ${l.type === "added" ? "bg-success text-success-content" : l.type === "removed" ? "bg-error/15" : ""}`}>
                    <span className="w-12 shrink-0 pr-2 text-right opacity-80 select-none">{l.n}</span>
                    <span className="w-5 shrink-0" aria-label={l.type === "same" ? undefined : l.type}>{l.type === "added" ? "+" : l.type === "removed" ? "−" : ""}</span>
                    <span className="pr-4">{l.text || " "}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      {canTest(f) && <details open={!!f.test}><summary className="mb-2 cursor-pointer font-semibold">Test in Revit</summary><Test id={f.item} last={f.test} onResult={onResult} onFix={onFix} /></details>}
    </Dialog>
  );
}
