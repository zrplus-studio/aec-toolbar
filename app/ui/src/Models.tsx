import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { ModelHistory } from "./bridge";
import { Chart, Spark } from "./Chart";
import { Dialog } from "./Dialog";
import type { Confirmation } from "./Dialogs";
import { date, dots, idle, isQuiet, jump, latest, measures, ranked, show, sorted, sorts, type Sort } from "./health";
import { HelpLink } from "./Help";
import { shortVersion, when } from "./pcs";

const ranges = [[30, "30 days"], [90, "90 days"], [365, "1 year"], [0, "All"]] as const;

interface Props {
  models: ModelHistory[];
  /** In the toolbar being edited. */
  on: boolean;
  /** In the newest published toolbar. */
  published: boolean;
  /** The toolbar has its own script in the same place. */
  taken: boolean;
  onToggle(on: boolean): void;
  onClear(): void;
  onRemove(ids: string[]): void;
  onRefresh(): void;
  onPublish(): void;
  onConfirm(c: Confirmation): void;
}

export function Models(p: Props) {
  const { models, on } = p;
  const [days, setDays] = useState(90);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState("");
  const [sort, setSort] = useState<Sort>("rise");
  const [cleaning, setCleaning] = useState(false);
  const list = useMemo(() => sorted(ranked(models, days), sort), [models, days, sort]);
  const old = useMemo(() => idle(models, 6), [models]);
  const shown = list.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase()));
  const model = shown.find((m) => m.id === picked) ?? shown[0];
  const toggle = () => p.onConfirm(on
    ? { title: "Turn off model health?", body: "Save and publish your toolbar afterwards, and models stop being counted. The history you have stays until you delete it.", yes: "Turn off", onYes: () => p.onToggle(false) }
    : { title: "Turn on model health?", body: "After someone syncs or saves a model, a script in your toolbar counts six things in it, at most once a day. It never changes the model. Your office folder gets the model's name, the date, the Revit version and the counts, not who had it open. Anyone who can open that folder can read them. Nothing is sent to us. Tell staff first, then save and publish your toolbar. Try it with the test group.", yes: "Turn on", onYes: () => p.onToggle(true) });
  return (
    <main className="mx-auto max-w-7xl px-6 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl">Model health <HelpLink topic="models" /></h1>
        {models.length > 0 && <button className="btn btn-ghost btn-sm" onClick={p.onRefresh}>Refresh</button>}
        {(models.length > 0 || on) && <button className="btn btn-sm bg-base-100" disabled={!on && p.taken} onClick={toggle}>{on ? "Turn off" : "Turn on"}</button>}
      </div>
      {on !== p.published && (on || models.length > 0) && <p className="alert alert-warning mt-4 text-sm"><span>{on ? "Model health starts" : "Model health stops"} after you save and publish your toolbar. <button className="link" onClick={p.onPublish}>Go to Publish</button></span></p>}
      {p.taken && <p className="mt-4 text-sm">Your toolbar already has its own script that runs when a model is saved or synced, so model health can't be turned on.</p>}

      {!models.length ? (
        <section className="mt-6 max-w-2xl rounded-box bg-base-100 p-6">
          {on ? <><h2 className="text-xl">Waiting for the first numbers</h2><p className="mt-2">Models are counted after a sync or save. Each PC passes its numbers on at the next Windows sign-in.</p><button className="btn btn-sm mt-4" onClick={p.onRefresh}>Look again</button></>
            : <><h2 className="text-xl">See which models are getting worse</h2><p className="mt-2">Follow warnings, file size, CAD imports, in-place families, unplaced rooms and unused views in every project. You don't need to open a model.</p><button className="btn btn-primary mt-4" disabled={p.taken} onClick={toggle}>Turn on model health</button></>}
        </section>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="join" role="group" aria-label="Time shown">{ranges.map(([n, text]) => <button key={n} className={`btn join-item btn-sm ${days === n ? "btn-neutral" : "bg-base-100"}`} aria-pressed={days === n} onClick={() => setDays(n)}>{text}</button>)}</div>
            <input type="search" className="input input-sm w-56" placeholder="Find a model" aria-label="Find a model" value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="flex items-center gap-2 text-sm">Sort by<select className="select select-sm w-52" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{sorts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          </div>
          <div className="mt-4 grid items-start gap-4 lg:grid-cols-[19rem_1fr]">
            <nav aria-label="Models" className="rounded-box bg-base-100 p-2">
              <p className="px-3 pt-1 pb-2 text-xs text-secondary">{shown.length === models.length ? "" : `${shown.length} of `}{models.length} {models.length === 1 ? "model" : "models"}</p>
              <ul className="max-h-[42rem] space-y-0.5 overflow-y-auto">
                {shown.map((m) => {
                  const rise = m.rise && measures.find((x) => x.id === m.rise!.measure)!;
                  const by = measures.find((x) => x.id === sort);
                  const value = by && latest(m, by.id);
                  const line = by ? (value == null ? "Not known" : by.id === "size" ? show("size", value) : `${show(by.id, value)} ${by.short}`)
                    : sort === "newest" || sort === "oldest" ? `Counted ${when(m.points.at(-1)!.at)}`
                    : rise ? `${show(rise.id, m.rise!.by)} more ${rise.short}`.replace("more file size", "larger") : isQuiet(m, days) ? "Not counted lately" : "Steady";
                  return (
                    <li key={m.id}>
                      <button aria-current={m === model ? "true" : undefined} onClick={() => setPicked(m.id)} className={`flex w-full cursor-pointer items-center gap-3 rounded-field px-3 py-2.5 text-left ${m === model ? "bg-info text-info-content" : "hover:bg-base-200"}`}>
                        <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold break-words" title={m.name}>{m.name}</span><span className="block truncate text-xs">{line}</span></span>
                        <Spark dots={dots(m.points, by?.id ?? rise?.id ?? "warnings")} />
                      </button>
                    </li>
                  );
                })}
                {!shown.length && <li className="px-3 pb-2 text-sm">No model matches.</li>}
              </ul>
            </nav>
            {model && <Detail key={model.id} model={model} days={days} onRemove={() => p.onConfirm({ title: `Remove ${model.name}?`, body: "Its history is deleted from the office folder, and you can't undo this. The model itself is not touched. If someone still works in it, it comes back at the next count with a new history.", yes: "Remove", loses: true, onYes: () => p.onRemove([model.id]) })} />}
          </div>
          <p className="mt-6 text-sm text-secondary">Numbers arrive when staff sign in to Windows. {old.length > 0 && `${old.length} ${old.length === 1 ? "model has" : "models have"} no new counts for 6 months. `}<button className="link" onClick={() => setCleaning(true)}>Remove old models</button> or <button className="link" onClick={() => p.onConfirm({ title: "Delete the model history?", body: `The history of ${models.length === 1 ? "1 model" : `${models.length} models`} is deleted from the office folder. You can't undo this. Models are still counted while model health is on.`, yes: "Delete history", loses: true, onYes: p.onClear })}>delete the whole history</button>.</p>
          {cleaning && <OldModels models={models} onRemove={p.onRemove} onClose={() => setCleaning(false)} />}
        </>
      )}
    </main>
  );
}

function OldModels({ models, onRemove, onClose }: { models: ModelHistory[]; onRemove(ids: string[]): void; onClose(): void }) {
  const [months, setMonths] = useState(6);
  const [keep, setKeep] = useState<string[]>([]);
  const old = idle(models, months);
  const going = old.filter((m) => !keep.includes(m.id));
  return (
    <Dialog help="tidy" title="Remove old models" onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-error" disabled={!going.length} onClick={() => { onRemove(going.map((m) => m.id)); onClose(); }}>{going.length === 1 ? "Remove 1 model" : `Remove ${going.length} models`}</button></>}>
      <p>The app sees syncs and saves, not models that were only opened. Removing deletes the history, and you can't undo it. The models themselves are not touched.</p>
      <label className="flex items-center gap-3">No new counts for<select className="select select-sm w-36" value={months} onChange={(e) => setMonths(+e.target.value)}>{[3, 6, 12, 24].map((n) => <option key={n} value={n}>{n} months</option>)}</select></label>
      {!old.length ? <p>No model has been quiet for that long.</p> : (
        <ul className="max-h-72 divide-y divide-base-300 overflow-y-auto">
          {old.map((m) => <li key={m.id}><label className="flex items-center gap-3 py-2 pl-1"><input type="checkbox" className="checkbox checkbox-sm" checked={!keep.includes(m.id)} onChange={(e) => setKeep(e.target.checked ? keep.filter((k) => k !== m.id) : [...keep, m.id])} /><span className="min-w-0 flex-1 break-words">{m.name}</span><span className="text-secondary">{date(Date.parse(m.points.at(-1)!.at), true)}</span></label></li>)}
        </ul>
      )}
    </Dialog>
  );
}

function Detail({ model, days, onRemove }: { model: ModelHistory; days: number; onRemove(): void }) {
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const { points } = model;
  const last = points.at(-1)!;
  const now = Date.now();
  const quiet = isQuiet(model, days);
  // The one point before the range only sets the starting value.
  const from = days ? Math.max(now - days * 86_400_000, Date.parse(points[0].at)) : Date.parse(points[0].at);
  return (
    <section aria-label={model.name} className="min-w-0 rounded-box bg-base-100 p-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="mr-auto min-w-0"><h2 className="text-2xl break-words">{model.name}</h2><p className="mt-1 text-sm text-secondary">Last checked {when(last.at)}{last.revit && `, Revit ${shortVersion(last.revit)}`}</p></div>
        <button className="btn btn-sm" aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Show charts" : "Show table"}</button>
        <button className="btn btn-ghost btn-sm" aria-label={`Remove ${model.name}`} onClick={onRemove}><Trash2 size={15} aria-hidden /> Remove</button>
      </div>
      {quiet && !table && <p className="alert mt-4 text-sm">No counts in the last {days} days. These are its last numbers. Choose All to see its history.</p>}
      {table ? (
        <div className="mt-5 max-h-[34rem] overflow-auto"><table className="table table-sm table-pin-rows tabular-nums">
          <thead><tr><th>Date</th>{measures.map((m) => <th key={m.id} className="text-right">{m.name}</th>)}</tr></thead>
          <tbody>{[...points].reverse().map((p) => <tr key={p.at}><td className="whitespace-nowrap">{date(Date.parse(p.at), true)}</td>{measures.map((m) => <td key={m.id} className="text-right">{p[m.id] == null ? "Not known" : show(m.id, p[m.id]!)}</td>)}</tr>)}</tbody>
        </table></div>
      ) : (
        <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))] gap-x-6 gap-y-8">
          {measures.map((m) => {
            const d = dots(points, m.id);
            const end = d.at(-1);
            const by = end ? end.v - d[0].v : 0;
            const big = d.length > 2 ? jump(d, m.small) : null;
            return (
              <article key={m.id} className="min-w-0">
                <h3 className="text-sm" title={m.why}>{m.name}</h3>
                {!end ? <p className="mt-1 text-sm text-secondary">{m.id === "size" ? "Not known for cloud models." : "Not known."}</p> : (
                  <>
                    <p className="mt-0.5 mb-2 flex flex-wrap items-baseline gap-x-3">
                      <span className="font-head text-3xl">{show(m.id, end.v)}</span>
                      {!quiet && <span className="flex items-center gap-1 text-sm">{by === 0 ? "No change" : <>{by > 0 ? <ArrowUp size={14} aria-hidden /> : <ArrowDown size={14} aria-hidden />}{show(m.id, Math.abs(by))} {by > 0 ? "more" : m.id === "size" ? "less" : "fewer"} since {date(d[0].t)}</>}</span>}
                    </p>
                    {d.length > 1 ? <Chart measure={m.id} name={m.name} dots={d} from={from} to={Date.parse(last.at)} at={at} onAt={setAt} /> : !quiet && <p className="text-sm text-secondary">The line starts at the second check.</p>}
                    {big && <p className="mt-1 text-xs text-secondary">Biggest jump: {show(m.id, big.by)} on {date(big.t)}</p>}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
