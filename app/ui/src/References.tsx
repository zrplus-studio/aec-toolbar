import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { call, type Assistant, type Reference } from "./bridge";
import { HelpLink } from "./Help";
import { amount } from "./tokens";

/** What the chosen AI tool may look things up in, with a switch for each. The choice is kept for each tool. */
export function References({ tool }: { tool: Assistant }) {
  const [list, setList] = useState<Reference[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [problem, setProblem] = useState("");
  const change = (method: string, args: object = {}) => call<Reference[]>(method, { tool: tool.id, ...args }).then((r) => { setList(r); setProblem(""); return true; }, (e: Error) => { setProblem(e.message); return false; });
  useEffect(() => { change("aiReferences"); }, [tool.id]);
  const on = list?.filter((r) => r.on && r.works) ?? [];
  const row = (r: Reference) => (
    <li key={r.id} className="flex items-start gap-3 py-2">
      <input type="checkbox" className="toggle toggle-sm toggle-primary mt-0.5 shrink-0" aria-label={r.name} checked={r.on && r.works} disabled={!r.works} onChange={(e) => change("aiReference", { id: r.id, on: e.target.checked })} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap justify-between gap-x-3"><span className="font-semibold">{r.name}</span>{r.works && <span className="text-secondary">{amount(r.tokens, !!r.address)}</span>}</p>
        <p className="text-secondary">{r.about}</p>
        {r.address && <p className="text-xs break-all text-secondary">{r.address}</p>}
      </div>
      {r.own && <button type="button" className="btn btn-ghost btn-xs btn-square" aria-label={`Remove ${r.name}`} onClick={() => change("aiRemoveLink", { address: r.address })}><X size={14} aria-hidden /></button>}
    </li>
  );
  return (
    <details className="mt-3 max-w-xl">
      <summary className="cursor-pointer font-semibold">What {tool.name} can look things up in{list && ` (${on.length} on)`} <HelpLink topic="aiReferences" /></summary>
      <p className="mt-2 text-secondary">{tool.kind === "service"
        ? "Everything switched on is added to each request and uses tokens. Explaining a script sends none of it."
        : "It opens only what it needs. Switch off what you don't want it to spend tokens on."}</p>
      {list && <>
        <ul className="divide-y divide-base-300">{list.filter((r) => !r.address).map(row)}</ul>
        <h4 className="mt-3 font-semibold">Web pages</h4>
        {tool.kind === "service" ? <p className="text-secondary">{tool.name} can't open web pages from here. Links, including your own, work with tools such as Claude Code.</p>
        : <ul className="divide-y divide-base-300">{list.filter((r) => r.address).map(row)}</ul>}
        {tool.kind === "service" ? null : adding ? (
          <form className="mt-2 space-y-1 rounded-box bg-base-200 p-4" onSubmit={async (e) => { e.preventDefault(); e.stopPropagation(); if (await change("aiAddLink", { name, address })) { setAdding(false); setName(""); setAddress(""); } }}>
            <fieldset className="fieldset"><legend className="fieldset-legend text-sm">Web address</legend>
              <input className="input w-full" aria-label="Web address" autoFocus spellCheck={false} placeholder="https://" value={address} onChange={(e) => setAddress(e.target.value)} /></fieldset>
            <fieldset className="fieldset"><legend className="fieldset-legend text-sm">Name (optional)</legend>
              <input className="input w-full" aria-label="Name" placeholder="Office scripting standards" value={name} onChange={(e) => setName(e.target.value)} />
              <p className="label whitespace-normal">The AI tool must be able to open the page without signing in.</p></fieldset>
            <div className="flex gap-2 pt-1"><button className="btn btn-sm btn-primary" disabled={!address.trim()}>Add link</button><button type="button" className="btn btn-sm" onClick={() => { setAdding(false); setProblem(""); }}>Cancel</button></div>
          </form>
        ) : <button type="button" className="btn btn-sm mt-2" onClick={() => setAdding(true)}>Add your own link</button>}
      </>}
      {problem && <p role="alert" className="alert alert-warning mt-2">{problem}</p>}
    </details>
  );
}
