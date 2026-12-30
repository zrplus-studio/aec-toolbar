import { useState } from "react";
import { report, type LogEntry } from "./activity";
import { Dialog } from "./Dialog";
import { HelpLink } from "./Help";
import { tip } from "./Tips";

export function Log({ log, names }: { log: LogEntry[]; names: string[] }) {
  const [problems, setProblems] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const text = report(log, names);
  const copy = () => navigator.clipboard.writeText(text).then(() => setCopied("yes"), () => setCopied("no"));
  const shown = log.filter((e) => (e.bad || !problems) && `${e.when} ${e.where} ${e.text}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <main className="mx-auto max-w-4xl px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Log <HelpLink topic="report" /></h1>
        <button className="btn bg-base-100" {...tip("Makes a copy with names, paths and links removed.")} onClick={() => { setCopied(""); setOpen(true); }}>Make support report</button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3"><input type="search" className="input input-sm w-64" placeholder="Search the log" aria-label="Search the log" value={query} onChange={(e) => setQuery(e.target.value)} />
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="toggle toggle-sm" checked={problems} onChange={(e) => setProblems(e.target.checked)} />Only show problems</label></div>
      <ul className="mt-4 rounded-box bg-base-100 text-sm">
        {shown.map((e, i) => (
          <li key={i} className="grid gap-x-4 gap-y-1 border-b border-base-200 px-4 py-3 last:border-0 sm:grid-cols-[9rem_7rem_1fr]">
            <span className="text-secondary">{e.when}</span><span>{e.where}</span>
            <span className="break-words">{e.bad && <span className="badge badge-error badge-sm mr-2">Problem</span>}{e.text}</span>
          </li>
        ))}
        {!shown.length && <li className="p-4">{query ? "Nothing matches." : problems ? "No problems recorded." : "Nothing has happened yet."}</li>}
      </ul>
      {open && (
        <Dialog help="report" title="Support report" onClose={() => setOpen(false)} actions={<><button className="btn" onClick={() => setOpen(false)}>Close</button><button className="btn btn-primary" onClick={copy}>{copied === "yes" ? "Copied" : "Copy report"}</button></>}>
          <p>Names, paths and links are removed. Read it before you share it. The app never sends it for you.</p>
          <textarea readOnly rows={10} aria-label="Report" className="textarea w-full text-xs" value={text} />
          {copied === "no" && <p role="alert">Windows blocked the copy. Select the text above and press Ctrl+C.</p>}
        </Dialog>
      )}
    </main>
  );
}
