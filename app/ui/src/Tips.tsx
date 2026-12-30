import { useEffect, useRef, useState } from "react";

interface Tip {
  text: string;
  title?: string;
  x: number;
  y: number;
  above: boolean;
}

/**
 * One tooltip for the whole app. Any element with data-tip gets it on hover or keyboard focus.
 * It is drawn on top of everything, so the scrolling ribbon cannot cut it off.
 */
export function Tips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef(0);
  useEffect(() => {
    const hide = () => {
      clearTimeout(timer.current);
      setTip(null);
    };
    const show = (e: Event) => {
      const el = (e.target as Element).closest?.<HTMLElement>("[data-tip]");
      if (e.type === "focusin" && !el?.matches(":focus-visible")) return;
      hide();
      if (!el?.dataset.tip) return;
      const wait = e.type === "focusin" ? 0 : 450;
      timer.current = window.setTimeout(() => {
        if (!el.isConnected) return;
        const r = el.getBoundingClientRect();
        const above = r.bottom + 110 > innerHeight;
        setTip({ text: el.dataset.tip!, title: el.dataset.tipTitle, x: Math.min(Math.max(8, r.left), Math.max(8, innerWidth - 272)), y: above ? r.top - 6 : r.bottom + 6, above });
      }, wait);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && hide();
    const hiders = ["mousedown", "dragstart", "focusout"] as const;
    document.addEventListener("mouseover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", hide, true);
    hiders.forEach((h) => document.addEventListener(h, hide));
    return () => {
      hide();
      document.removeEventListener("mouseover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("keydown", key);
      document.removeEventListener("scroll", hide, true);
      hiders.forEach((h) => document.removeEventListener(h, hide));
    };
  }, []);
  if (!tip) return null;
  return (
    <div role="tooltip" style={{ left: tip.x, top: tip.y, transform: tip.above ? "translateY(-100%)" : undefined }} className="pointer-events-none fixed z-50 max-w-64 rounded-field border border-base-300 bg-base-100 px-3 py-2 text-xs leading-relaxed text-base-content shadow-lg">
      {tip.title && <strong className="block text-sm">{tip.title}</strong>}
      {tip.text}
    </div>
  );
}

/** Adds the tooltip and the same text for screen readers. */
export const tip = (text: string, title?: string) => ({ "data-tip": text, "data-tip-title": title, "aria-description": text });
