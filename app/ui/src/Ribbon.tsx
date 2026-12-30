import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { canPlace, canStack, find, isGroup, isSlideout, menuFor, oneLine, type Badge, type Panel, type PanelItem, type Place, type RibbonGroup, type RibbonItem, type Toolbar } from "./toolbar";
import { Picture } from "./icons";
import { tip } from "./Tips";

interface Props {
  path: string;
  toolbars: { path: string; name: string }[];
  onToolbar(path: string): void;
  toolbar: Toolbar;
  /** The office tab being shown. */
  tab: string;
  onTab(id: string): void;
  selected: string;
  dragging: string;
  dark: boolean;
  badges: Map<string, Badge>;
  onSelect(id: string): void;
  onDrag(id: string): void;
  onMove(id: string, to: Place): void;
  onStack(id: string, onto: string, below: boolean): void;
  onAddPanel(): void;
}
/** With `onto`, the drop makes a new stack: index 0 is above that button and 1 is below. */
type Hint = Place & { onto?: string };

const line = "pointer-events-none absolute z-10 rounded-full bg-error";

/** A pulldown's menu, below its panel and in line with its button. It floats over the page, so nothing below moves. */
function Menu({ id, hidden, children }: { id: string; hidden: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(0);
  useLayoutEffect(() => {
    const place = () => {
      const menu = box.current;
      const button = menu?.closest("section")?.querySelector(`[data-item="${CSS.escape(id)}"]`);
      if (!menu?.parentElement || !button) return;
      const room = menu.parentElement.getBoundingClientRect();
      setLeft(Math.round(Math.max(8, Math.min(button.getBoundingClientRect().left - room.left, room.width - menu.offsetWidth - 8))));
    };
    place();
    // Capture, because the row of panels scrolls sideways on its own and scrolling doesn't bubble.
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  });
  return <div ref={box} hidden={hidden} style={{ left }} className="absolute top-full z-20 -mt-1 w-max max-w-80 min-w-44 rounded-field border border-secondary bg-base-100 p-1 shadow-lg">{children}</div>;
}

export function Ribbon({ path, toolbars, onToolbar, toolbar, tab, onTab, selected, dragging, dark, badges, onSelect, onDrag, onMove, onStack, onAddPanel }: Props) {
  const [hint, setHint] = useState<Hint | null>(null);
  const [open, setOpen] = useState(() => menuFor(toolbar, selected));
  const [followed, setFollowed] = useState(selected);
  if (followed !== selected) {
    setFollowed(selected);
    setOpen(menuFor(toolbar, selected));
  }
  const ribbon = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ribbon.current?.contains(e.target as Node)) setOpen(""); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(""); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", escape); };
  }, [open]);
  const waiting = useRef({ id: "", since: 0 });
  const dragged = dragging ? find(toolbar, dragging)?.item : undefined;

  const accept = (e: DragEvent, h: Hint) => {
    e.preventDefault();
    e.stopPropagation();
    if (hint?.parentId !== h.parentId || hint.index !== h.index || hint.onto !== h.onto) setHint(h);
  };
  const offer = (e: DragEvent, place: Place) => {
    if (dragged && canPlace(toolbar, dragged, place.parentId)) accept(e, place);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (hint?.onto) onStack(dragging, hint.onto, hint.index === 1);
    else if (hint) onMove(dragging, hint);
    setHint(null);
    onDrag("");
  };
  /** Holding a button over a pulldown opens it. The short wait stops menus flashing open as the mouse passes. */
  const hold = (id: string) => {
    if (waiting.current.id !== id) waiting.current = { id, since: Date.now() };
    else if (id && open !== id && Date.now() - waiting.current.since > 300) setOpen(id);
  };
  const press = (item: RibbonItem) => {
    if (item.kind === "pulldown" && selected === item.id) setOpen(open === item.id ? "" : item.id);
    else onSelect(item.id);
  };
  const dragProps = (id: string) => ({
    "data-item": id,
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.stopPropagation();
      e.dataTransfer.setData("text/plain", id);
      e.dataTransfer.effectAllowed = "move";
      onDrag(id);
    },
    onDragEnd: () => {
      setHint(null);
      onDrag("");
    },
  });
  const at = (parentId: string, index: number) => !!dragging && !hint?.onto && hint?.parentId === parentId && hint.index === index;

  /** Edges: beside this item. Middle: inside a group, or stacked with a button. */
  const overItem = (e: DragEvent, panel: Panel, item: PanelItem, index: number) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const middle = x > 0.22 && x < 0.78;
    const opens = middle && item.kind === "pulldown" && !!dragged && canPlace(toolbar, dragged, item.id);
    hold(opens ? item.id : "");
    if (middle && isGroup(item) && dragged && canPlace(toolbar, dragged, item.id))
      return offer(e, { parentId: item.id, index: item.kind === "pulldown" ? item.items.length : Math.min(item.items.length, Math.round((e.clientY - r.top) / 28)) });
    if (middle && canStack(toolbar, dragging, item.id)) return accept(e, { parentId: panel.id, onto: item.id, index: y > 0.5 ? 1 : 0 });
    offer(e, { parentId: panel.id, index: index + (x > 0.5 ? 1 : 0) });
  };

  const look = (id: string) =>
    `${selected === id ? "bg-accent text-accent-content" : "hover:bg-base-200"} ${dragging === id ? "opacity-40" : ""} cursor-grab rounded-field`;
  const about = (item: RibbonItem) => tip(isGroup(item) ? `${item.items.filter((i) => i.kind !== "separator").length} buttons inside. Click to open it, then drag buttons in, out or into order.` : item.tip || "No description yet. Select it to add one.", oneLine(item.name));
  const badge = (id: string) => badges.has(id) && <span className="rounded-selector bg-primary px-1 text-[0.6rem] leading-4 text-primary-content">{badges.get(id)}</span>;
  const icon = (item: RibbonItem, size: number) => <Picture item={item} size={size} dark={dark} />;

  const into = (item: RibbonItem) => (dragging && item.kind === "pulldown" && hint?.parentId === item.id ? "outline-2 outline-error" : "");

  const small = (item: RibbonItem, parentId: string, index: number) => (
    <div key={item.id} className="relative" onDragOver={(e) => {
      if (item.kind !== "pulldown" || !dragged || !canPlace(toolbar, dragged, item.id)) return;
      // The top and bottom of the row still mean above and below it in the stack.
      const r = e.currentTarget.getBoundingClientRect();
      const y = (e.clientY - r.top) / r.height;
      if (y < 0.25 || y > 0.75) return;
      hold(item.id);
      offer(e, { parentId: item.id, index: item.items.length });
    }}>
      {at(parentId, index) && <i className={`${line} -top-px right-0 left-0 h-0.5`} />}
      <button {...dragProps(item.id)} {...about(item)} onClick={() => press(item)} aria-pressed={selected === item.id} aria-expanded={item.kind === "pulldown" ? open === item.id : undefined} className={`flex h-7 w-full items-center gap-1.5 px-1.5 text-left text-xs whitespace-nowrap ${look(item.id)} ${into(item)}`}>
        {icon(item, 16)}
        {oneLine(item.name)}
        {isGroup(item) && <ChevronDown size={11} aria-hidden />}
        {badge(item.id)}
      </button>
    </div>
  );

  const top = (panel: Panel, item: PanelItem, index: number) => (
    <div key={item.id} className="relative flex" onDragOver={(e) => overItem(e, panel, item, index)}>
      {at(panel.id, index) && <i className={`${line} top-0 bottom-0 -left-0.5 w-0.5`} />}
      {hint?.onto === item.id && dragging && (
        <span className="pointer-events-none absolute inset-0 z-10 grid grid-rows-2 overflow-hidden rounded-field text-center text-[0.65rem] font-semibold outline-2 outline-error">
          {[0, 1].map((n) => <span key={n} className={`grid place-items-center ${hint.index === n ? "bg-error text-error-content" : ""}`}>{hint.index === n && (n ? "Stack below" : "Stack above")}</span>)}
        </span>
      )}
      {item.kind === "separator" ? (
        <button {...dragProps(item.id)} {...tip(isSlideout(item) ? "Buttons after this sit in the part that slides out below the panel." : "Drag to move it, or select it to delete it.", isSlideout(item) ? "Slide-out" : "Separator")} aria-label={isSlideout(item) ? "Slide-out" : "Separator"} aria-pressed={selected === item.id} onClick={() => onSelect(item.id)} className={`flex w-3 justify-center py-1 ${look(item.id)}`}>
          <span className={isSlideout(item) ? "h-full border-l-2 border-dashed border-secondary" : "h-full w-px bg-base-300"} />
        </button>
      ) : item.kind === "stack" ? (
        <div className={`flex flex-col justify-start rounded-field ${!hint?.onto && hint?.parentId === item.id && dragging ? "outline-2 outline-error" : ""}`}>
          {item.items.map((c, i) => c.kind === "separator" ? null : small(c, item.id, i))}
          <div className="relative">{at(item.id, item.items.length) && <i className={`${line} -top-px right-0 left-0 h-0.5`} />}</div>
        </div>
      ) : (
        <button {...dragProps(item.id)} {...about(item)} onClick={() => press(item)} aria-pressed={selected === item.id} aria-expanded={item.kind === "pulldown" ? open === item.id : undefined} className={`flex w-[4.5rem] flex-col items-center gap-1 px-1 pt-1.5 text-xs leading-tight ${look(item.id)} ${into(item)}`}>
          {icon(item, 30)}
          <span className="max-w-full text-center break-words whitespace-pre-line">{item.name}</span>
          {isGroup(item) && <ChevronDown size={12} aria-hidden />}
          {badge(item.id)}
        </button>
      )}
    </div>
  );

  /** While a button is dragged out of a menu, that menu stays in the page even when another opens. Without it the browser never says the drag ended. */
  const menus = [...new Set([open, dragging && menuFor(toolbar, dragging)])].flatMap((id) => {
    const f = id ? find(toolbar, id) : undefined;
    return f && f.item.kind === "pulldown" && !f.hidden && f.panel.tab === tab ? [f.item] : [];
  });
  const menu = (group: RibbonGroup) => (
    <Menu key={group.id} id={group.id} hidden={group.id !== open}>
      <div role="group" aria-label={`Buttons in ${oneLine(group.name)}`} onDragOver={(e) => offer(e, { parentId: group.id, index: group.items.length })} onDrop={drop}>
        {group.items.map((c, i) => (
          <div key={c.id} onDragOver={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            offer(e, { parentId: group.id, index: i + (e.clientY - r.top > r.height / 2 ? 1 : 0) });
          }}>
            {c.kind !== "separator" ? small(c, group.id, i) : (
              <div className="relative">
                {at(group.id, i) && <i className={`${line} -top-px right-0 left-0 h-0.5`} />}
                <button {...dragProps(c.id)} {...tip("Drag to move it, or select it to delete it.", "Separator")} aria-label="Separator" aria-pressed={selected === c.id} onClick={() => onSelect(c.id)} className={`flex h-3 w-full items-center px-1 ${look(c.id)}`}><span className="h-px w-full bg-base-300" /></button>
              </div>
            )}
          </div>
        ))}
        {!group.items.length && <p className={`rounded-field border border-dashed px-3 py-4 text-center text-xs text-secondary ${at(group.id, 0) ? "border-error" : "border-base-300"}`}>Drag buttons here</p>}
        <div className="relative h-1">{group.items.length > 0 && at(group.id, group.items.length) && <i className={`${line} top-0 right-0 left-0 h-0.5`} />}</div>
      </div>
    </Menu>
  );

  return (
    <section data-theme={dark ? "folio-dark" : "folio"} aria-label="Your toolbar as it appears in Revit" ref={ribbon} className="relative border-y border-base-300 bg-base-100 text-base-content">
      <div className="flex items-end gap-1 overflow-x-auto bg-neutral px-4 pt-2 text-xs text-neutral-content/70">
        {/* By name, so the tabs stay where they are when another toolbar is opened. */}
        {[...toolbars.filter((t) => t.path !== path), { path, name: oneLine(toolbar.tabs[0]?.name ?? "") }].sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path)).map((bar) => bar.path !== path ? (
          <button key={bar.path} {...tip(bar.path, "Open this toolbar")} onClick={() => onToolbar(bar.path)} className="rounded-t-field px-3.5 py-1.5 font-semibold whitespace-nowrap hover:text-neutral-content">
            {oneLine(bar.name)}
          </button>
        ) : toolbar.tabs.map((t) => (
          <button key={t.id} {...tip("Select it to rename your office tab.")} onClick={() => { onTab(t.id); onSelect(t.id); }} aria-pressed={selected === t.id} className={`rounded-t-field px-3.5 py-1.5 font-semibold whitespace-nowrap ${selected === t.id ? "bg-accent text-accent-content" : t.id === tab ? "bg-base-100 text-base-content" : ""}`}>
            {oneLine(t.name)}
          </button>
)))}
      </div>
      <div className="flex min-h-36 items-stretch overflow-x-auto px-3">
        {toolbar.panels.filter((p) => p.tab === tab && !p.off).map((p) => (
            <div key={p.id} className="flex shrink-0 flex-col border-r border-base-300 px-2 pt-2" onDragOver={(e) => offer(e, { parentId: p.id, index: p.items.length })} onDrop={drop}>
              <div className="relative flex flex-1 items-stretch gap-0.5">
                {p.items.map((i, n) => top(p, i, n))}
                {!p.items.length && <span className="self-center rounded-field border border-dashed border-base-300 px-3 py-6 text-xs text-secondary">Drag buttons here</span>}
                <span className="relative">{at(p.id, p.items.length) && <i className={`${line} top-0 bottom-0 left-0 w-0.5`} />}</span>
              </div>
              <button {...tip("Select it to rename, move or delete this panel.")} onClick={() => onSelect(p.id)} aria-pressed={selected === p.id} className={`mt-1 mb-0.5 rounded-field px-2 py-0.5 text-center text-[0.7rem] ${selected === p.id ? "bg-accent text-accent-content" : "text-secondary hover:bg-base-200"}`}>
                {oneLine(p.name)}
              </button>
            </div>
        ))}
        <button {...tip("A panel is a named group of buttons on your tab.")} onClick={onAddPanel} className="btn btn-ghost btn-sm mx-3 shrink-0 self-center font-normal">
          <Plus size={14} aria-hidden /> Add panel
        </button>
      </div>
      {menus.map(menu)}
    </section>
  );
}
