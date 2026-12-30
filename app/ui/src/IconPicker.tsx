import { useState } from "react";
import { Icon, iconGroups, iconLabel, iconMatches } from "./icons";
import { tip } from "./Tips";

export function IconPicker({ onPick, onOwn }: { onPick(name: string): void; onOwn(): void }) {
  const [picked, setPicked] = useState("");
  const [query, setQuery] = useState("");
  const groups = iconGroups
    .map((g) => ({ title: g.title, names: Object.keys(g.icons).filter((n) => iconMatches(n, g.title, query.trim())) }))
    .filter((g) => g.names.length);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <input type="search" className="input input-sm flex-1" placeholder="Search icons, such as door or warning" aria-label="Search icons" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="btn btn-sm font-normal" {...tip("A square PNG of 96 by 96 pixels looks best.")} onClick={() => { setPicked(""); onOwn(); }}>Use your own PNG</button>
      </div>
      <div className="mt-2 max-h-56 overflow-y-auto rounded-field border border-base-300 p-3">
        {groups.map((g) => (
          <section key={g.title} className="mb-3 last:mb-0">
            <h3 className="mb-1 text-xs">{g.title}</h3>
            <div className="flex flex-wrap gap-1">
              {g.names.map((n) => (
                <button key={n} type="button" aria-label={iconLabel(n)} aria-pressed={picked === n} {...tip(iconLabel(n))} onClick={() => { setPicked(n); onPick(n); }} className={`btn btn-ghost btn-square btn-sm ${picked === n ? "btn-active" : ""}`}><Icon name={n} size={18} /></button>
              ))}
            </div>
          </section>
        ))}
        {!groups.length && <p className="text-sm">No icon matches "{query}". Try another word.</p>}
      </div>
    </div>
  );
}
