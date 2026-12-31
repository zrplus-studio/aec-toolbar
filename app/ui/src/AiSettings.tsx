import { useEffect, useRef, useState } from "react";
import { call, type Assistant } from "./bridge";
import { HelpLink } from "./Help";
import { References } from "./References";

const keyHelp: Record<string, string> = {
  lmstudio: "Only needed if you turned on keys in LM Studio.",
  unsloth: "In Unsloth Studio, open Settings, API & Deploy, Access tokens.",
  ollama: "Not needed for Ollama on your PC.",
  openrouter: "Make one on OpenRouter's website, under Keys.",
  other: "Only if the service gave you one.",
};

/** The AI tool in Settings, with a form below it for services that need an address, key or model. */
export function AiSettings({ tool, assistants, onChoose, onAssistants }: { tool: Assistant; assistants: Assistant[]; onChoose(id: string): void; onAssistants(list: Assistant[]): void }) {
  // Bring the form for a service into view, but not each time Settings opens.
  const box = useRef<HTMLDivElement>(null);
  const chose = useRef(false);
  useEffect(() => { if (chose.current) box.current?.scrollIntoView({ block: "start" }); }, [tool.id]);
  const programs = assistants.filter((a) => a.kind !== "service");
  const services = assistants.filter((a) => a.kind === "service");
  return (
    <div ref={box} className="ml-11">
      <fieldset className="fieldset"><legend className="fieldset-legend text-sm">AI tool <HelpLink topic="aiTool" /></legend>
        <select className="select w-full max-w-xs" aria-label="AI tool" value={tool.id} onChange={(e) => { chose.current = true; onChoose(e.target.value); }}>
          <optgroup label="Programs on this PC">{programs.map((a) => <option key={a.id} value={a.id}>{a.name}{a.found ? "" : " (not on this PC)"}</option>)}</optgroup>
          <optgroup label="Local and online models">{services.map((a) => <option key={a.id} value={a.id}>{a.name}{a.found ? "" : " (not set up)"}</option>)}</optgroup>
        </select>
      </fieldset>
      {tool.kind === "service" && <ServiceForm key={tool.id} tool={tool} onAssistants={onAssistants} />}
      <References tool={tool} />
    </div>
  );
}

function ServiceForm({ tool, onAssistants }: { tool: Assistant; onAssistants(list: Assistant[]): void }) {
  const s = tool.service!;
  const [address, setAddress] = useState(s.address);
  const [key, setKey] = useState("");
  const [models, setModels] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState("");
  const save = (model: string, newKey?: string) => call<Assistant[]>("aiService", { id: tool.id, address, model, ...(newKey === undefined ? {} : { key: newKey }) }).then(onAssistants);
  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem("");
    try { await work(); } catch (e) { setProblem((e as Error).message); }
    setBusy(false);
    setLooking(false);
  };
  const find = () => attempt(async () => {
    setModels(null);
    setLooking(true);
    await save(address.trim() === s.address ? s.model : "", key.trim() || undefined);
    setKey("");
    setModels(await call<string[]>("aiModels", { id: tool.id }));
  });
  const shown = models ?? (s.model ? [s.model] : []);
  return (
    <form className="mt-2 max-w-md space-y-1 rounded-box bg-base-200 p-4" aria-label={`Connect to ${tool.name}`} onSubmit={(e) => { e.preventDefault(); find(); }}>
      <p className="font-semibold">Connect to {tool.id === "other" ? "a service" : tool.name} <HelpLink topic="aiModel" /></p>
      <fieldset disabled={busy}>
        {!s.fixed && (
          <fieldset className="fieldset"><legend className="fieldset-legend text-sm">Address</legend>
            <input className="input w-full" aria-label="Address" spellCheck={false} value={address} placeholder="https://example.com/v1" onChange={(e) => setAddress(e.target.value)} />
            {s.usual && address !== s.usual && <button type="button" className="link w-fit" onClick={() => setAddress(s.usual)}>Use the usual address</button>}
          </fieldset>
        )}
        <fieldset className="fieldset"><legend className="fieldset-legend text-sm">{tool.id === "openrouter" || tool.id === "unsloth" ? "Key" : "Key (optional)"}</legend>
          <input type="password" className="input w-full" aria-label="Key" autoComplete="off" value={key} placeholder={s.hasKey ? "Saved. Type a new one to replace it." : ""} onChange={(e) => setKey(e.target.value)} />
          <p className="label whitespace-normal">{keyHelp[tool.id]} Windows locks it to your account on this PC.</p>
          {s.hasKey && <button type="button" className="link w-fit" onClick={() => attempt(() => save(s.model, ""))}>Remove the saved key</button>}
        </fieldset>
        <button className="btn btn-sm mt-2" disabled={!address.trim()}>{looking ? "Looking for models" : "Find models"}</button>
        {shown.length > 0 && (
          <fieldset className="fieldset"><legend className="fieldset-legend text-sm">Model</legend>
            {shown.length > 30
              ? <><input className="input w-full" aria-label="Model" list="ai-models" defaultValue={s.model} placeholder="Type part of a name" onChange={(e) => { const m = e.target.value; if (shown.includes(m)) attempt(() => save(m)); }} /><datalist id="ai-models">{shown.map((m) => <option key={m} value={m} />)}</datalist><p className="label whitespace-normal">{shown.length} models. Type part of a name, then pick one.</p></>
              : <select className="select w-full" aria-label="Model" value={s.model} onChange={(e) => { const m = e.target.value; attempt(() => save(m)); }}><option value="" disabled>Choose a model</option>{[...new Set(s.model ? [s.model, ...shown] : shown)].map((m) => <option key={m}>{m}</option>)}</select>}
          </fieldset>
        )}
      </fieldset>
      {models && !models.length && <p role="status">{tool.name} has no models yet. Download or load one there, then try again.</p>}
      {problem && <p role="alert" className="alert alert-warning">{problem}</p>}
      {s.model && !problem && <p role="status">Ready to use {s.model}.</p>}
    </form>
  );
}
