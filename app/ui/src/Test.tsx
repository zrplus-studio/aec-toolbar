import { useEffect, useState } from "react";
import { call, type TestResult } from "./bridge";
import { when } from "./pcs";

type Ready = "off" | "closed" | "ready";
const count = (n: number, word: string) => `${n} ${word}`;

export const testWords: Record<TestResult["state"], string> = {
  passed: "Ran without errors", failed: "Stopped with an error", window: "Needs a person to click it", undo: "Changes may remain", session: "Waiting for you in Revit", closed: "Revit is not ready", unknown: "The test did not run",
};

interface Props {
  id: string;
  /** A draft folder to test instead of the saved button. */
  draft?: string;
  last?: TestResult;
  onResult?(r: TestResult): void;
  onFix?(problem: string): void;
}

/** Runs one script in the open model through pyRevit, which then undoes what it changed. */
export function Test({ id, draft = "", last, onResult, onFix }: Props) {
  const [ready, setReady] = useState<Ready>();
  const [result, setResult] = useState(last);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const work = async (words: string, job: () => Promise<void>) => {
    setBusy(words);
    setProblem("");
    try { await job(); } catch (e) { setProblem((e as Error).message); }
    setBusy("");
  };
  const look = () => work("Looking for Revit.", async () => setReady(await call<Ready>("canTest")));
  useEffect(() => { look(); }, []);
  const run = () => work("Testing in Revit. This can take up to two minutes.", async () => {
    const r = await call<TestResult>("test", { id, draft });
    setResult(r);
    if (r.state === "closed") setReady("closed");
    onResult?.(r);
  });
  const allow = (on: boolean) => work("Changing pyRevit's setting.", async () => setReady(await call<Ready>("allowTests", { on })));
  return (
    <section aria-label="Test in Revit" className="space-y-3">
      {problem && <p role="alert" className="alert alert-warning">{problem}</p>}
      {result && <Result r={result} onFix={onFix} />}
      {ready === "off" && (
        <>
          <p>Tests use pyRevit's agent feature, which is off on this PC. It is new, and pyRevit still calls it beta.</p>
          <p>Turning it on lets programs on this PC ask pyRevit to run scripts in Revit. Nothing runs until you click Start in Revit. Restart Revit afterwards.</p>
          <button className="btn btn-sm" disabled={!!busy} onClick={() => allow(true)}>Turn on tests</button>
        </>
      )}
      {ready === "closed" && (
        <>
          <p>Open Revit with a copy of a model. If Revit was open when you turned tests on, restart it.</p>
          <button className="btn btn-sm" disabled={!!busy} onClick={look}>Look again</button>
        </>
      )}
      {ready === "ready" && (
        <>
          <p>The script runs in the model you have open, then pyRevit undoes its changes to the model. Files it writes and emails it sends are not undone. In a shared model, elements it touched can stay borrowed, so use a copy.</p>
          <button className="btn btn-sm" disabled={!!busy} onClick={run}>{result ? "Test again" : "Run the test"}</button>
        </>
      )}
      {busy && <p role="status" className="flex items-center gap-2"><span className="loading loading-spinner loading-sm" aria-hidden /> {busy}</p>}
      {(ready === "closed" || ready === "ready") && !busy && <p><button className="link text-secondary" onClick={() => allow(false)}>Turn off tests on this PC</button></p>}
    </section>
  );
}

function Result({ r, onFix }: { r: TestResult; onFix?(problem: string): void }) {
  const changed = [r.added && count(r.added, "added"), r.modified && count(r.modified, "changed"), r.deleted && count(r.deleted, "deleted")].filter(Boolean).join(", ");
  return (
    <div role="status" className="space-y-2">
      <p className={`alert ${r.state === "passed" ? "alert-success" : r.state === "failed" || r.state === "undo" ? "alert-error" : "alert-warning"}`}><span><strong>{testWords[r.state]}.</strong>{" "}
        {r.state === "passed" && (changed ? `In the model: ${changed}. All undone.` : "It changed nothing in the model.")}
        {r.state === "window" && "It opens a window or starts another command, and a test can't answer those. Try the button yourself in Revit."}
        {r.state === "undo" && `Revit could not undo everything. Close the model without saving. ${r.text}`}
        {r.state === "session" && "On the pyRevit tab, open Agent Panel, choose the model and click Start. Then test again here."}
        {r.state === "closed" && "Open Revit with a copy of a model, then test again."}
        {r.state === "unknown" && r.text}
      </span></p>
      {r.state === "failed" && <pre className="max-h-48 overflow-auto rounded-field bg-base-200 p-3 text-xs whitespace-pre-wrap">{r.text}</pre>}
      {r.output && <details><summary className="cursor-pointer font-semibold">What it printed</summary><pre className="mt-1 max-h-48 overflow-auto rounded-field bg-base-200 p-3 text-xs whitespace-pre-wrap">{r.output}</pre></details>}
      {r.notes.length > 0 && <ul className="list-disc space-y-1 pl-5">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      {r.document && <p className="text-secondary">Tested in {r.document}. {when(r.when)}.</p>}
      {r.state === "failed" && onFix && <button className="btn btn-sm" onClick={() => onFix(r.text)}>Ask AI to fix it</button>}
    </div>
  );
}
