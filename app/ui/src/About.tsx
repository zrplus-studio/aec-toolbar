import { useState } from "react";
import logo from "./assets/logo.svg";
import type { Started } from "./bridge";
import { version } from "./changelog";
import { Dialog } from "./Dialog";
import { features } from "./featureList";
import { licenceText, parts, type Part } from "./licences";

/** The addresses come from app/links.json. An empty one is left out. */
export function About({ links, onNews, onFeatures, onStored, onLicences, onClose }: { links: Started["links"]; onNews(): void; onFeatures(): void; onStored(): void; onLicences(): void; onClose(): void }) {
  const pages = [["Website", links.website], ["Source code on GitHub", links.github]].filter(([, url]) => url);
  return (
    <Dialog title="About AEC Toolbar" onClose={onClose} actions={<><button className="btn" onClick={onFeatures}>All features</button><button className="btn" onClick={onNews}>What's new</button><button className="btn mr-auto" onClick={onStored}>What this app stores</button><button className="btn" onClick={onClose}>Close</button></>}>
      <div className="flex items-center gap-4">
        <img src={logo} alt="" width={56} height={56} />
        <div><p className="text-base font-semibold">Version {version}</p><p>Made by ZRPlus Studio, who also make AEC Folio.</p></div>
      </div>
      <p>A free app for offices to edit, publish and roll back their own pyRevit toolbars.</p>
      {pages.length > 0 && <ul className="space-y-1">{pages.map(([name, url]) => <li key={name}><a className="link" href={url} target="_blank" rel="noreferrer">{name}</a></li>)}</ul>}
      <p>It is open source under the GPL-3.0 licence. You can use, change and share it, and shared versions must stay open source.</p>
      <p>It also uses open source work by other people. <button className="link" onClick={onLicences}>See their licences</button></p>
      <p className="text-secondary">Autodesk and Revit are registered trademarks of Autodesk, Inc. This app is independent of Autodesk and of the pyRevit team.</p>
    </Dialog>
  );
}

export function Features({ onClose }: { onClose(): void }) {
  return (
    <Dialog wide title="All features" onClose={onClose} actions={<button className="btn" onClick={onClose}>Close</button>}>
      <div className="gap-x-10 sm:columns-2">
        {features.map((g) => (
          <section key={g.title} className="mb-6 break-inside-avoid">
            <h3 className="text-base">{g.title}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">{g.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

export function Licences({ onClose }: { onClose(): void }) {
  return (
    <Dialog wide title="Open source licences" onClose={onClose} actions={<button className="btn" onClick={onClose}>Close</button>}>
      <p>AEC Toolbar is built with these. Thank you to the people who made them. The same texts are in the <span className="font-semibold">licences</span> folder next to the app.</p>
      <ul className="space-y-2">{parts.map((p) => <li key={p.file}><Licence part={p} /></li>)}</ul>
    </Dialog>
  );
}

function Licence({ part }: { part: Part }) {
  // The .NET text is very long, so it is only drawn once opened.
  const [open, setOpen] = useState(false);
  return (
    <details className="collapse collapse-arrow border border-base-300" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="collapse-title"><span className="block text-base font-semibold">{part.name}</span><span className="block text-secondary">{part.use}. {part.licence}.</span></summary>
      <div className="collapse-content space-y-2">
        <a className="link" href={part.url} target="_blank" rel="noreferrer">{part.name} website</a>
        {open && <pre tabIndex={0} aria-label={`${part.name} licence`} className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-field bg-base-200 p-3 text-xs">{licenceText(part.file)}</pre>}
      </div>
    </details>
  );
}
