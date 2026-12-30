import { Check, FolderOpen, Plus, TriangleAlert, X } from "lucide-react";
import type { Product } from "./products";
import { ProductCard } from "./Promo";
import type { Settings } from "./bridge";
import { isOlder, neededPyrevit, pyrevitState, shortVersion } from "./pcs";
import { HelpLink } from "./Help";
import { tip } from "./Tips";

export interface Update {
  version: string;
  url: string;
  notes: string;
}
interface Props {
  recent: Settings["recent"];
  current?: { path: string; revision: number; changes: number };
  products: Product[];
  /** The version on this PC, empty when it is not installed, or undefined while looking. */
  pyrevit?: string;
  /** The newest pyRevit online, when known. */
  newest?: string;
  /** Revit versions that load a pyRevit older than this app needs, while another loads a newer one. */
  behind?: string[];
  update?: Update;
  onManage(): void;
  onOpen(): void;
  onOpenPath(path: string): void;
  onForget(path: string): void;
  onNew(): void;
}

export function Home({ recent, current, products, pyrevit, newest, behind, update, onManage, onOpen, onOpenPath, onForget, onNew }: Props) {
  const state = pyrevit === undefined ? "looking" : pyrevitState(pyrevit);
  return (
    <main className="mx-auto grid max-w-6xl gap-10 px-6 py-10 lg:grid-cols-[1fr_19rem]">
      <div>
        <h1 className="text-3xl">Your toolbars <HelpLink topic="start" /></h1>
        <p className="mt-2 max-w-prose">Open a pyRevit toolbar to change it. The app edits the toolbar folder itself, so your scripts stay where they are.</p>
        {update && (
          <details className="mt-5 rounded-box bg-info p-4 text-sm text-info-content">
            <summary className="cursor-pointer font-semibold">Version {update.version} of AEC Toolbar is out</summary>
            {update.notes && <p className="mt-2 max-h-48 overflow-y-auto whitespace-pre-line">{update.notes}</p>}
            <a className="btn btn-sm mt-3" href={update.url} target="_blank" rel="noreferrer">Open the download page</a>
          </details>
        )}
        {state === "looking" ? <p className="mt-3 text-sm text-secondary">Checking pyRevit on this PC.</p> : state === "ok" ? (
          <>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-secondary"><Check size={16} aria-hidden /> pyRevit {shortVersion(pyrevit!)} is installed on this PC. {newest && isOlder(pyrevit!, newest) && <span className="text-base-content">Version {shortVersion(newest)} is out.</span>} <button className="link" onClick={onManage}>Manage</button><HelpLink topic="pyrevit" /></p>
          {!!behind?.length && <p role="alert" className="alert alert-warning mt-3 text-sm"><TriangleAlert size={16} aria-hidden /> Revit {behind.join(", ")} still uses a pyRevit older than {neededPyrevit}, so your toolbar may look different there.</p>}
          </>
        ) : (
          <div role="alert" className="mt-5 flex items-start gap-3 rounded-box bg-warning p-4 text-sm text-warning-content">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
            <div>
              <strong>{state === "missing" ? "pyRevit is not installed on this PC" : `This PC has pyRevit ${shortVersion(pyrevit!)}. You need ${neededPyrevit} or later`}</strong>
              <p className="mt-1">You can still edit toolbars. {state === "missing" ? "To see them in Revit, install pyRevit." : "Update it so Revit shows the toolbar the same way as this app."}</p>
              <button className="btn btn-neutral btn-sm mt-3" onClick={onManage}>{state === "missing" ? "Install pyRevit" : "Update pyRevit"}</button>
            </div>
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <button className="btn btn-primary" {...tip("Choose a folder that ends in .extension.")} onClick={() => onOpen()}><FolderOpen size={16} aria-hidden /> Open a toolbar folder</button>
          <button className="btn bg-base-100" onClick={() => onNew()}><Plus size={16} aria-hidden /> New toolbar</button>
        </div>
        <h2 className="mt-10 text-lg">Recent</h2>
        {!recent.length && <p className="mt-3 text-sm">Toolbars you open appear here.</p>}
        <ul className="mt-3 space-y-3">
          {recent.map((r) => {
            const now = current?.path === r.path ? current : undefined;
            return (
              <li key={r.path} className="flex items-start rounded-box bg-base-100 hover:outline-2 hover:outline-primary">
                <button onClick={() => onOpenPath(r.path)} className="grid flex-1 gap-1 p-5 text-left sm:grid-cols-[1fr_auto]">
                  <span className="text-lg font-semibold">{r.name}</span>
                  <span className="text-sm sm:text-right">{now ? (now.revision ? `Revision ${now.revision} is live` : "Open now") : ""}</span>
                  <span className="text-sm break-all text-secondary">{r.path}</span>
                  <span className="text-sm sm:text-right">{!now ? "" : !r.office ? "Not published yet" : now.changes ? `${now.changes} ${now.changes === 1 ? "change" : "changes"} not published` : "Everything is published"}</span>
                </button>
                {!now && <button className="btn btn-ghost btn-square btn-sm m-2" aria-label={`Take ${r.name} off this list`} {...tip("Takes it off this list. The toolbar itself is not touched.")} onClick={() => onForget(r.path)}><X size={16} /></button>}
              </li>
            );
          })}
        </ul>
      </div>
      <aside aria-label="Supported by">
        <p className="mb-3 text-sm">AEC Toolbar is free. It is supported by our products:</p>
        <div className="space-y-4">{products.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      </aside>
    </main>
  );
}
