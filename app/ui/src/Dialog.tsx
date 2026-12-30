import { useContext, useEffect, useRef, type ReactNode } from "react";
import { HelpContext, HelpLink, type Topic } from "./Help";

export function Dialog({ title, help, wide, onClose, children, actions }: { title: string; help?: Topic; wide?: boolean; onClose(): void; children: ReactNode; actions: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { leave } = useContext(HelpContext);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    // The first control gets the focus, but the ? beside the title is not what people came for.
    if (document.activeElement?.matches("h2 button")) ([...d.querySelectorAll<HTMLElement>(".scroll-body :is(input, textarea, select, button, summary, a), .modal-action button")].find((e) => !e.matches(":disabled, [aria-label^='Help:']")) ?? d).focus({ preventScroll: true });
    return () => leave(d);
  }, []);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-label={title}>
      <div className={`modal-box flex max-h-[calc(100vh-10rem)] flex-col overflow-hidden [@media(max-height:600px)]:max-h-[calc(100vh-3rem)] ${wide ? "max-w-4xl" : "max-w-xl"}`}>
        <h2 className="text-xl">{title}{help && <> <HelpLink topic={help} /></>}</h2>
        {/* Only this part scrolls, so the title and buttons stay in view. */}
        <div className="scroll-body -mx-6 mt-2 min-h-0 space-y-3 overflow-y-auto px-6 py-1 text-sm">{children}</div>
        <div className="modal-action mt-4 shrink-0">{actions}</div>
      </div>
      <form method="dialog" className="modal-backdrop"><button>Close</button></form>
    </dialog>
  );
}
