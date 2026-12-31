import { useEffect, useRef, useState } from "react";
import { call, type Assistant } from "./bridge";
import { Dialog } from "./Dialog";
import { References } from "./References";
import { Test } from "./Test";
import { fixNames, sayName, type NameProblem } from "./tokens";
import { oneLine } from "./toolbar";

export type AiTask = "write" | "explain" | "fix" | "review";
export interface AiSubject {
  id: string;
  name: string;
  panel: string;
  tip: string;
  target: string;
  language: "Python" | "C#";
}

const text: Record<AiTask, { title: string; ask: string; example: string; needs: boolean; work: string }> = {
  write: { title: "Write with AI", ask: "What should the button do?", example: "Renumber the selected sheets in order, starting from a number I type. Skip cover sheets.", needs: true, work: "Write or change this button's script." },
  explain: { title: "Explain this script", ask: "Anything you want to know? (optional)", example: "Does it change anything in the model?", needs: false, work: "Explain in plain words what this script does and what it changes. Do not edit it." },
  fix: { title: "Fix a problem", ask: "What goes wrong? Paste the error if you have one.", example: "It stops with an error when no sheets are selected.", needs: true, work: "Find the cause and fix it with the smallest change." },
  review: { title: "Review changed scripts", ask: "Anything to look out for? (optional)", example: "Check it is safe on workshared models.", needs: false, work: "Review the scripts that changed since the last revision. Point out anything risky. Do not edit them." },
};

/** What the AI tool is told. The user sees all of it before anything is sent. */
export function brief(task: AiTask, subjects: AiSubject[], request: string): string {
  return [
    text[task].work,
    ...subjects.map((s) => `Button: ${oneLine(s.name)}, in the ${oneLine(s.panel)} panel. ${s.language} script: ${s.target || "not created yet"}.${s.tip ? ` Description: ${s.tip}` : ""}`),
    request.trim() && `Request: ${request.trim()}`,
    task === "write" || task === "fix" ? "Work only on the copy of this button. Do not touch other buttons, and do not publish." : "",
  ].filter(Boolean).join("\n");
}

interface Props {
  task: AiTask;
  subjects: AiSubject[];
  tool: Assistant;
  /** What to start the request with, such as the error from a test. */
  request?: string;
  onUse(folder: string, script: string): void;
  onSettings(): void;
  onClose(): void;
}
interface Draft {
  changed: boolean;
  script: string;
  text: string;
  answer: string;
  /** Revit names in the draft that Revit on this PC does not have. Null if that could not be checked. */
  names?: { years: string[]; problems: NameProblem[] } | null;
}

export function Ai({ task, subjects, tool, request: first = "", onUse, onSettings, onClose }: Props) {
  const [folder, setFolder] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [request, setRequest] = useState(first);
  const [problem, setProblem] = useState("");
  const [paste, setPaste] = useState("");
  const [asking, setAsking] = useState(false);
  const [more, setMore] = useState("");
  const t = text[task];
  const one = subjects.length === 1 && task !== "review";
  const edits = task === "write" || task === "fix";
  const fail = (e: Error) => setProblem(e.message);
  const service = tool.kind === "service";
  const ask = async (to: string, words: string) => {
    setAsking(true);
    setProblem("");
    try { setDraft(await call<Draft>("aiAsk", { tool: tool.id, folder: to, task, brief: brief(task, subjects, words) })); setMore(""); } catch (e) { fail(e as Error); }
    setAsking(false);
  };
  // Closing the window also stops a model that is still writing.
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (!asking) return;
    setWaited(0);
    const from = Date.now();
    const timer = setInterval(() => setWaited(Math.floor((Date.now() - from) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [asking]);
  const running = useRef(false);
  running.current = asking;
  useEffect(() => () => { if (running.current) call("aiStop").catch(() => {}); }, []);
  const start = () => call<{ folder: string; paste?: string }>("ai", { tool: tool.id, task, brief: brief(task, subjects, request), kind: subjects[0]?.language === "C#" ? "csharp" : "python", ids: subjects.map((s) => s.id) }).then((d) => { setFolder(d.folder); setPaste(d.paste ?? ""); setProblem(""); if (service) return ask(d.folder, request); }, fail);
  const look = () => { if (folder && !service) call<Draft>("aiDraft", { folder }).then(setDraft, fail); };
  // Look again each time the person comes back from the other window.
  useEffect(() => {
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  });
  return (
    <Dialog help="ai" title={`${t.title}: ${task === "review" ? "since the last revision" : subjects.map((s) => oneLine(s.name)).join(", ")}`} onClose={onClose} actions={<>
      <button className="btn" onClick={onClose}>{!folder ? "Cancel" : edits ? "Discard the draft" : "Close"}</button>
      {!folder && <button className="btn btn-primary" disabled={!tool.found || (t.needs && !request.trim())} onClick={start}>{service ? "Ask" : "Open"} {tool.name}</button>}
      {folder && edits && <button className="btn btn-primary" disabled={!draft?.changed || asking} onClick={() => onUse(folder, draft!.script)}>Use this draft</button>}
    </>}>
      {problem && <p role="alert" className="alert alert-warning">{problem}</p>}
      {!folder ? (
        <>
          {!tool.found && <div role="alert" className="alert alert-warning"><p>{service ? `${tool.name} is not set up yet. Choose a model for it in Settings.` : `${tool.name} is not on this PC. Install it, sign in once, then restart this app. You can also choose another AI tool in Settings.`}</p><button className="btn btn-sm" onClick={onSettings}>Open Settings</button></div>}
          <fieldset className="fieldset">
            <legend className="fieldset-legend text-sm">{t.ask}</legend>
            <textarea className="textarea w-full" rows={3} value={request} placeholder={t.example} onChange={(e) => setRequest(e.target.value)} />
          </fieldset>
          <details><summary className="cursor-pointer font-semibold">See the request {tool.name} will get</summary><pre className="mt-2 rounded-field bg-base-200 p-3 font-sans text-xs whitespace-pre-wrap">{brief(task, subjects, request)}</pre><p className="mt-2 text-secondary">It also gets your {one ? "script" : "scripts"}, rules for writing pyRevit scripts{service && task === "explain" ? "" : ", and what is switched on below"}.</p></details>
          {!(service && task === "explain") && <References tool={tool} />}
          <p className="text-secondary">{service
            ? `This sends your ${one ? "script" : "scripts"} to ${tool.sentTo}${tool.service!.model ? `, for the model ${tool.service!.model}` : ""}.${tool.id === "openrouter" ? " OpenRouter passes it to the company that runs the model. Your account's terms and charges apply." : tool.service!.here ? "" : " Its own terms apply."}`
            : `This uses ${tool.name} on your PC and your own account. Your ${one ? "script is" : "scripts are"} sent to ${tool.sentTo} under that account's terms.`}</p>
        </>
      ) : (
        <>
          {service ? (asking
            ? <p role="status" className="alert"><span className="loading loading-spinner loading-sm" aria-hidden /><span>{tool.name} is working on it. {waited < 60 ? "A model on your own PC can take several minutes." : `${Math.floor(waited / 60)} min so far. Some models think for a long time first. If this one often does, choose another in Settings.`}</span><button className="btn btn-sm" onClick={() => call("aiStop")}>Stop</button></p>
            : !draft?.answer && !draft?.changed && <button className="btn btn-sm" onClick={() => ask(folder, request)}>Try again</button>)
          : tool.kind === "hand" ? <ByHand name={tool.name} folder={folder} paste={paste} edits={edits} /> : <>
          <p role="status">{tool.name} opened in its own window, where you can answer its questions. {edits ? "It works on a copy, so your button has not changed." : "It reads a copy, so nothing changes. When it asks to create ANSWER.md, allow it, and the answer shows here."}</p>
          <p className="text-secondary">Nothing happening there? Paste this into it: <span className="font-semibold select-all">Read TASK.md in this folder and do what it says.</span></p>
          </>}
          {service && edits && draft?.answer && <p className="whitespace-pre-wrap">{draft.answer}</p>}
          {!edits && (draft?.answer ? <pre className="max-h-[50vh] overflow-auto rounded-field bg-base-200 p-3 font-sans text-sm whitespace-pre-wrap">{draft.answer}</pre> : !service && <p>Come back here when it finishes. <button className="link" onClick={look}>Check for the answer now</button>{draft && ". Nothing yet."}</p>)}
          {edits && (draft?.changed ? <p className="alert alert-success">The draft has changes.</p> : !service && <p>Come back here when it finishes. <button className="link" onClick={look}>Check the draft now</button>{draft && ". No changes yet."}</p>)}
          {edits && draft?.changed && draft.names && <NameCheck names={draft.names} busy={asking} onFix={service ? () => ask(folder, `${request.trim()}\n\nThe script below is your earlier draft for that. ${fixNames(draft.names!.problems, draft.names!.years)}`) : undefined} />}
          {edits && draft?.changed && <details><summary className="mb-2 cursor-pointer font-semibold">Test the draft in Revit</summary><Test key={draft.text} id={subjects[0].id} draft={folder} /></details>}
          {edits && draft?.text && <pre className="max-h-72 overflow-auto rounded-field bg-base-200 p-3 text-xs">{draft.text}</pre>}
          {service && !asking && (draft?.changed || draft?.answer) && (
            <fieldset className="fieldset"><legend className="fieldset-legend text-sm">{edits ? "Want something changed?" : "Another question?"}</legend>
              <textarea className="textarea w-full" rows={2} aria-label={edits ? "What to change" : "Your question"} value={more} onChange={(e) => setMore(e.target.value)} />
              <button className="btn btn-sm w-fit" disabled={!more.trim()} onClick={() => ask(folder, edits ? `${request.trim()}\n\nThe script below is your earlier draft for that. Now change this: ${more.trim()}` : more)}>Ask again</button>
            </fieldset>
          )}
          <p>{edits ? "AI can make mistakes. Use the draft, save, then test the button on a copy of a model before you publish." : "AI can miss things. Still test the button on a copy of a model before you publish."}</p>
        </>
      )}
    </Dialog>
  );
}

/** Revit names in the draft that look made up. A clean check says nothing about whether the script does the right thing. */
function NameCheck({ names: { years, problems }, busy, onFix }: { names: { years: string[]; problems: NameProblem[] }; busy: boolean; onFix?(): void }) {
  const [copied, setCopied] = useState(false);
  const revit = `Revit ${years.join(", ")}`;
  if (!problems.length) return <p className="text-secondary">No made-up Revit names found, checked against {revit} on this PC. This doesn't show that the script works.</p>;
  const sure = problems.some((p) => p.sure);
  return (
    <section className={`alert ${sure ? "alert-warning" : ""} block`} aria-label="Revit names to check">
      <p className="font-semibold">{sure ? "Some Revit names in this draft don't exist" : "Some names in this draft are worth checking"}</p>
      <ul className="mt-1 list-disc pl-5">{problems.slice(0, 12).map((p) => <li key={p.name + p.sure}>{sayName(p, years)}</li>)}</ul>
      {problems.length > 12 && <p>And {problems.length - 12} more.</p>}
      <p className="mt-1">{sure ? "The button would stop with an error there, unless the script skips that line in your Revit version." : "These can be fine."}</p>
      {onFix ? <button className="btn btn-sm mt-2" disabled={busy} onClick={onFix}>Ask it to fix these</button>
        : <button className="btn btn-sm mt-2" onClick={() => navigator.clipboard.writeText(fixNames(problems, years)).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied. Paste it into the AI tool" : "Copy these for the AI tool"}</button>}
    </section>
  );
}

/** For a tool that no other program can point at a folder. */
function ByHand({ name, folder, paste, edits }: { name: string; folder: string; paste: string; edits: boolean }) {
  const [copied, setCopied] = useState("");
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setCopied(text), () => setCopied(""));
  const row = (text: string) => (
    <span className="mt-1 flex items-center gap-2"><code className="min-w-0 flex-1 rounded-field bg-base-200 px-3 py-2 text-xs break-all select-all">{text}</code><button className="btn btn-sm" onClick={() => copy(text)}>{copied === text ? "Copied" : "Copy"}</button></span>
  );
  return (
    <>
      <p role="status">{name} is opening. {edits ? "It works on a copy, so your button does not change." : "It reads a copy, so nothing changes."}</p>
      <ol className="list-decimal space-y-3 pl-5">
        <li>In {name}, open <strong>Code</strong> and start a new session on this PC, not in the cloud.</li>
        <li>Choose this folder for the session. In the folder window, paste it into the Folder box and click Select Folder.{row(folder)}</li>
        <li>Paste this as your message and send it.{row(paste)}</li>
        <li>{edits ? "Allow the changes it asks to make, then come back here." : "When it asks to create ANSWER.md, allow it. Then come back here to read the answer."}</li>
      </ol>
    </>
  );
}
