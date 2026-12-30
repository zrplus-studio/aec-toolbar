import { useEffect, useRef, useState } from "react";
import { date, scale, show, type Dot, type Measure } from "./health";

const high = 132;
const pad = { top: 10, right: 12, bottom: 22, left: 52 };

/** One measure over time. The date line is shared, so pointing at one chart shows the same day on all of them. */
export function Chart({ measure, name, dots, from, to, at, onAt }: { measure: Measure; name: string; dots: Dot[]; from: number; to: number; at: number | null; onAt(t: number | null): void }) {
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(360);
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => setWide(e.contentRect.width));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  const { min, max, ticks } = scale(dots.map((d) => d.v), measure === "size" ? 1024 * 1024 : 1);
  const right = wide - pad.right;
  const x = (t: number) => pad.left + ((Math.max(t, from) - from) / (to - from || 1)) * (right - pad.left);
  const y = (v: number) => high - pad.bottom - ((v - min) / (max - min || 1)) * (high - pad.bottom - pad.top);
  const near = (t: number) => dots.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  const shown = at === null ? null : near(at);
  const last = dots.at(-1)!;
  const move = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = dots.indexOf(shown ?? last) + (shown ? step : 0);
    onAt(dots[Math.min(dots.length - 1, Math.max(0, i))].t);
  };
  return (
    <div ref={box} className="relative" onPointerLeave={() => onAt(null)}>
      <svg width={wide} height={high} role="img" tabIndex={0} className="block rounded-field"
        aria-label={`${name}, ${dots.length} checks from ${date(dots[0].t, true)} to ${date(last.t, true)}. ${show(measure, dots[0].v)} to ${show(measure, last.v)}. Use the arrow keys to read each one.`}
        onKeyDown={move} onBlur={() => onAt(null)}
        onPointerMove={(e) => { const left = e.currentTarget.getBoundingClientRect().left; onAt(near(from + ((e.clientX - left - pad.left) / (right - pad.left)) * (to - from)).t); }}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.left} x2={right} y1={y(v)} y2={y(v)} className="stroke-base-300" strokeWidth={1} />
            <text x={pad.left - 8} y={y(v) + 4} textAnchor="end" className="fill-secondary text-[11px]">{show(measure, v)}</text>
          </g>
        ))}
        <text x={pad.left} y={high - 4} className="fill-secondary text-[11px]">{date(from)}</text>
        <text x={right} y={high - 4} textAnchor="end" className="fill-secondary text-[11px]">{date(to)}</text>
        {shown && <line x1={x(shown.t)} x2={x(shown.t)} y1={pad.top} y2={high - pad.bottom} className="stroke-base-content" strokeWidth={1} />}
        <polyline points={dots.map((d) => `${x(d.t)},${y(d.v)}`).join(" ")} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x((shown ?? last).t)} cy={y((shown ?? last).v)} r={4} className="fill-primary stroke-base-100" strokeWidth={2} />
      </svg>
      {shown && (
        <p className="pointer-events-none absolute -top-3 z-10 rounded-field border border-base-300 bg-base-100 px-2 py-1 text-xs whitespace-nowrap shadow-sm" style={x(shown.t) > wide / 2 ? { right: wide - x(shown.t) + 8 } : { left: x(shown.t) + 8 }}>
          <strong>{show(measure, shown.v)}</strong> <span className="text-secondary">{date(shown.t)}</span>
        </p>
      )}
    </div>
  );
}

/** A line with no axis, for the list. The words beside it carry the numbers. */
export function Spark({ dots }: { dots: Dot[] }) {
  if (dots.length < 2) return <svg width={72} height={24} aria-hidden />;
  const { min, max } = scale(dots.map((d) => d.v));
  const [a, b] = [dots[0].t, dots.at(-1)!.t];
  const at = (d: Dot) => [2 + ((d.t - a) / (b - a || 1)) * 66, 21 - ((d.v - min) / (max - min || 1)) * 18];
  const [cx, cy] = at(dots.at(-1)!);
  return (
    <svg width={72} height={24} aria-hidden className="shrink-0">
      <polyline points={dots.map((d) => at(d).join(",")).join(" ")} fill="none" className="stroke-primary" strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={cx} cy={cy} r={2.5} className="fill-primary" />
    </svg>
  );
}
