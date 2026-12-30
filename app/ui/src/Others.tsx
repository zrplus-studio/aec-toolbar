import { Users } from "lucide-react";
import type { Colleague } from "./bridge";
import { HelpLink } from "./Help";

export function whoIsHere(others: Colleague[]): string {
  if (!others.length) return "";
  const each = others.map((o) => o.me
    ? o.unsaved ? `You have unsaved changes to this toolbar on ${o.pc}.` : `You also have this toolbar open on ${o.pc}.`
    : o.unsaved ? `${o.name} is changing this toolbar on ${o.pc} and has not saved.` : `${o.name} has this toolbar open on ${o.pc}.`);
  return [...each, others.some((o) => !o.me) ? "Agree who is editing before you save." : "Finish there first."].join(" ");
}

/** A notice, not a lock: both people can carry on. */
export function Others({ others }: { others: Colleague[] }) {
  return (
    <div role="status">
      {others.length > 0 && (
        <p className="flex items-center gap-2 border-b border-base-300 bg-info px-6 py-2 text-sm text-info-content">
          <Users size={16} className="shrink-0" aria-hidden /> <span>{whoIsHere(others)}</span> <HelpLink topic="together" />
        </p>
      )}
    </div>
  );
}
