import { useEffect, useState } from "react";
import { call, type Assistant } from "./bridge";
import { Dialog } from "./Dialog";
import { Test } from "./Test";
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
  onClose(): void;
}
interface Draft {
  changed: boolean;
  script: string;
  text: string;
  answer: string;
}

export function Ai({ task, subjects, tool, request: first = "", onUse, onClose }: Props) {
  const [folder, setFolder] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [request, setRequest] = useState(first);
  const [problem, setProblem] = useState("");
  const t = text[task];
  const edits = task === "write" || task === "fix";
  const fail = (e: Error) => setProblem(e.message);
  const start = () => call<{ folder: string }>("ai", { tool: tool.id, task, brief: brief(task, subjects, request), kind: subjects[0]?.language === "C#" ? "csharp" : "python", ids: subjects.map((s) => s.id) }).then((d) => { setFolder(d.folder); setProblem(""); }, fail);
  const look = () => { if (folder) call<Draft>("aiDraft", { folder }).then(setDraft, fail); };
  // Look again each time the person comes back from the other window.
  useEffect(() => {
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  });
  return (
    <Dialog title={`${t.title}: ${task === "review" ? "since the last revision" : subjects.map((s) => oneLine(s.name)).join(", ")}`} onClose={onClose} actions={<>
      <button className="btn" onClick={onClose}>{!folder ? "Cancel" : edits ? "Discard the draft" : "Close"}</button>
      {!folder && <button className="btn btn-primary" disabled={!tool.found || (t.needs && !request.trim())} onClick={start}>Open {tool.name}</button>}
      {folder && edits && <button className="btn btn-primary" disabled={!draft?.changed} onClick={() => onUse(folder, draft!.script)}>Use this draft</button>}
    </>}>
      {problem && <p role="alert" className="alert alert-warning">{problem}</p>}
      {!folder ? (
        <>
          {!tool.found && <p role="alert" className="alert alert-warning">{tool.name} is not on this PC. Install it, sign in once, then restart this app. You can also choose another AI tool in Settings.</p>}
          <fieldset className="fieldset">
            <legend className="fieldset-legend text-sm">{t.ask}</legend>
            <textarea className="textarea w-full" rows={3} value={request} placeholder={t.example} onChange={(e) => setRequest(e.target.value)} />
          </fieldset>
          <details><summary className="cursor-pointer font-semibold">See everything {tool.name} will be told</summary><pre className="mt-2 rounded-field bg-base-200 p-3 font-sans text-xs whitespace-pre-wrap">{brief(task, subjects, request)}</pre></details>
          <p className="text-secondary">This uses {tool.name} on your PC and your own account. Your {subjects.length === 1 && task !== "review" ? "script is" : "scripts are"} sent to {tool.sentTo} under that account's terms.</p>
        </>
      ) : (
        <>
          <p role="status">{tool.name} opened in its own window, where you can answer its questions. {edits ? "It works on a copy, so your button has not changed." : "It reads a copy, so nothing changes. When it asks to create ANSWER.md, allow it, and the answer shows here."}</p>
          <p className="text-secondary">Nothing happening there? Paste this into it: <span className="font-semibold select-all">Read TASK.md in this folder and do what it says.</span></p>
          {!edits && (draft?.answer ? <pre className="max-h-[50vh] overflow-auto rounded-field bg-base-200 p-3 font-sans text-sm whitespace-pre-wrap">{draft.answer}</pre> : <p>Come back here when it finishes. <button className="link" onClick={look}>Check for the answer now</button>{draft && ". Nothing yet."}</p>)}
          {edits && (draft?.changed ? <p className="alert alert-success">The draft has changes.</p> : <p>Come back here when it finishes. <button className="link" onClick={look}>Check the draft now</button>{draft && ". No changes yet."}</p>)}
          {edits && draft?.changed && <details><summary className="mb-2 cursor-pointer font-semibold">Test the draft in Revit</summary><Test key={draft.text} id={subjects[0].id} draft={folder} /></details>}
          {edits && draft?.text && <pre className="max-h-72 overflow-auto rounded-field bg-base-200 p-3 text-xs">{draft.text}</pre>}
          <p>{edits ? "AI can make mistakes. Use the draft, save, then test the button on a copy of a model before you publish." : "AI can miss things. Still test the button on a copy of a model before you publish."}</p>
        </>
      )}
    </Dialog>
  );
}
