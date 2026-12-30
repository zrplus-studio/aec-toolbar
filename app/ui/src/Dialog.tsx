import { useEffect, useRef, type ReactNode } from "react";

export function Dialog({ title, wide, onClose, children, actions }: { title: string; wide?: boolean; onClose(): void; children: ReactNode; actions: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-label={title}>
      <div className={`modal-box max-h-[calc(100vh-4rem)] ${wide ? "max-w-4xl" : "max-w-xl"}`}>
        <h2 className="text-xl">{title}</h2>
        <div className="mt-3 space-y-3 text-sm">{children}</div>
        <div className="modal-action">{actions}</div>
      </div>
      <form method="dialog" className="modal-backdrop"><button>Close</button></form>
    </dialog>
  );
}
