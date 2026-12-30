import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, ChevronRight, CircleQuestionMark, X } from "lucide-react";
import { groups, onPage, search, topic as topicOf, type HelpTopic, type Page, type Topic } from "./helpTopics";
import { tip } from "./Tips";

export type { Topic } from "./helpTopics";
/** A pop-up covers the page and blocks clicks outside it, so help asked for in one opens inside it. */
export const HelpContext = createContext<{ show(topic: Topic, inside: HTMLElement | null): void; leave(dialog: HTMLElement): void }>({ show: () => {}, leave: () => {} });

/** The small question mark beside a heading. */
export function HelpLink({ topic }: { topic: Topic }) {
  const { show } = useContext(HelpContext);
  const title = topicOf(topic).title;
  return (
    <button type="button" className="btn btn-ghost btn-circle btn-xs align-middle" aria-label={`Help: ${title}`} {...tip(title)} onClick={(e) => { e.preventDefault(); show(topic, e.currentTarget.closest("dialog")); }}>
      <CircleQuestionMark size={16} />
    </button>
  );
}

const pageNames: Record<Page, string> = { home: "Home", editor: "Edit", rules: "Rules", publish: "Publish", office: "Office PCs", models: "Models", log: "Log" };
const placeNames = { ...pageNames, settings: "Settings", stored: "What this app stores" };

interface Props {
  topic?: Topic;
  /** The pop-up it was opened from. */
  inside?: HTMLElement | null;
  page: Page;
  /** Edit, Publish and the rest need an open toolbar. */
  hasToolbar: boolean;
  onTopic(topic?: Topic): void;
  onGo(to: Page | "settings" | "stored"): void;
  onClose(): void;
}

/** Sits beside the work, so people can follow the steps as they go. */
export function HelpPanel({ topic, inside, page, hasToolbar, onTopic, onGo, onClose }: Props) {
  const [query, setQuery] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
    (topic ? title : box).current?.focus();
  }, [topic]);
  const found = search(query);
  const shown = topic && topicOf(topic);
  const panel = (
    <aside aria-label="Help" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } }} className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-base-300 bg-base-100 shadow-xl">
      <div className="flex items-center justify-between gap-2 border-b border-base-300 py-2 pr-3 pl-5">
        {shown
          ? <button className="btn btn-ghost btn-sm -ml-3" onClick={() => onTopic()}><ArrowLeft size={16} aria-hidden /> {query.trim() ? "Search results" : "All help"}</button>
          : <h2 className="text-xl">Help</h2>}
        <button className="btn btn-ghost btn-square btn-sm" aria-label="Close help" onClick={onClose}><X size={18} /></button>
      </div>
      <div ref={body} className="flex-1 overflow-y-auto px-5 py-4">
        {shown ? (
          <Article topic={shown} titleRef={title} page={page} hasToolbar={hasToolbar} onTopic={onTopic} onGo={onGo} here={inside?.getAttribute("aria-label") ?? ""} />
        ) : (
          <>
            <input ref={box} type="search" className="input w-full" placeholder="Search help, such as undo" aria-label="Search help" value={query} onChange={(e) => setQuery(e.target.value)} />
            {query.trim() ? (
              <div className="mt-3" aria-live="polite">
                {found.length > 0
                  ? <List items={found} onTopic={onTopic} />
                  : <p className="text-sm">No help matches "{query.trim()}". Try a simpler word, such as "stack" or "publish".</p>}
              </div>
            ) : (
              <>
                <section aria-label="For this page" className="mt-4 rounded-box bg-base-200 px-3 pt-3 pb-1">
                  <h3 className="px-2 text-sm">For the {pageNames[page]} page</h3>
                  <List items={onPage[page].map((id) => ({ topic: topicOf(id) }))} onTopic={onTopic} />
                </section>
                {groups.map((g) => (
                  <section key={g.title} aria-label={g.title} className="mt-5">
                    <h3 className="px-2 text-sm">{g.title}</h3>
                    <List items={g.topics.map((t) => ({ topic: t }))} onTopic={onTopic} />
                  </section>
                ))}
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
  return inside ? createPortal(panel, inside) : panel;
}

function List({ items, onTopic }: { items: readonly { topic: HelpTopic; line?: string }[]; onTopic(topic: Topic): void }) {
  return (
    <ul className="menu w-full px-0 py-1">
      {items.map(({ topic: t, line }) => (
        <li key={t.id}>
          <button className="px-2" onClick={() => onTopic(t.id as Topic)}>
            <span className="min-w-0">{t.title}{line && <span className="mt-0.5 line-clamp-2 text-xs text-secondary">{line}</span>}</span>
            <ChevronRight size={15} className="ml-auto text-secondary" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Article({ topic: t, here, titleRef, page, hasToolbar, onTopic, onGo }: { topic: HelpTopic; here: string; titleRef: React.RefObject<HTMLHeadingElement | null> } & Pick<Props, "page" | "hasToolbar" | "onTopic" | "onGo">) {
  const { at } = t;
  const needsToolbar = !!at && !hasToolbar && !["home", "log", "settings", "stored"].includes(at);
  return (
    <article className="text-sm leading-relaxed">
      <h2 ref={titleRef} tabIndex={-1} className="text-2xl">{t.title}</h2>
      {t.steps && (
        <ol className="mt-4 space-y-3">
          {t.steps.map((s, i) => (
            <li key={s} className="flex gap-3">
              <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-info text-xs font-semibold text-info-content">{i + 1}</span>
              <span className="pt-0.5">{s}</span>
            </li>
          ))}
        </ol>
      )}
      {t.terms && (
        <dl className="mt-5 divide-y divide-base-300 border-y border-base-300">
          {t.terms.map(([name, text]) => <div key={name} className="py-2.5"><dt className="font-semibold">{name}</dt><dd>{text}</dd></div>)}
        </dl>
      )}
      {at && at !== page && placeNames[at] !== here && (needsToolbar
        ? <p className="mt-4 text-secondary">To do this, open a toolbar on Home first.</p>
        : <button className="btn btn-sm mt-4" onClick={() => onGo(at)}>{at === "settings" || at === "stored" ? "Open" : "Go to"} {placeNames[at]} <ArrowRight size={15} aria-hidden /></button>)}
      {t.notes && (
        <section className="mt-6">
          {(t.steps || t.terms) && <h3>Good to know</h3>}
          <ul className="mt-2 list-disc space-y-2 pl-5">{t.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </section>
      )}
      {t.related && (
        <section className="mt-6 border-t border-base-300 pt-4">
          <h3>Related help</h3>
          <List items={t.related.map((id) => ({ topic: topicOf(id) }))} onTopic={onTopic} />
        </section>
      )}
    </article>
  );
}
