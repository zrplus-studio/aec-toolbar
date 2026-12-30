export interface Line {
  type: "same" | "added" | "removed";
  text: string;
  /** Line number in the version it belongs to. */
  n: number;
}

/** Beyond this, finding the smallest difference is slow, so the whole middle part shows as replaced. */
const most = 4_000_000;

export function lines(before: string, after: string): Line[] {
  const split = (s: string) => (s ? s.replace(/\n$/, "").split("\n") : []);
  const [a, b] = [split(before), split(after)];
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let end = 0;
  while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const [m, n] = [a.length - top - end, b.length - top - end];
  const out: Line[] = b.slice(0, top).map((text, i) => ({ type: "same", text, n: i + 1 }));
  const gone = (i: number): Line => ({ type: "removed", text: a[top + i], n: top + i + 1 });
  const come = (j: number): Line => ({ type: "added", text: b[top + j], n: top + j + 1 });
  if (m * n > most) {
    for (let i = 0; i < m; i++) out.push(gone(i));
    for (let j = 0; j < n; j++) out.push(come(j));
  } else {
    // How many lines match from here to the end, for every pair of places.
    const w = n + 1;
    const len = new Uint32Array((m + 1) * w);
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) len[i * w + j] = a[top + i] === b[top + j] ? len[(i + 1) * w + j + 1] + 1 : Math.max(len[(i + 1) * w + j], len[i * w + j + 1]);
    let [i, j] = [0, 0];
    while (i < m || j < n) {
      if (i < m && j < n && a[top + i] === b[top + j]) { out.push({ type: "same", text: b[top + j], n: top + j + 1 }); i++; j++; }
      else if (i < m && (j === n || len[(i + 1) * w + j] >= len[i * w + j + 1])) out.push(gone(i++));
      else out.push(come(j++));
    }
  }
  for (let i = b.length - end; i < b.length; i++) out.push({ type: "same", text: b[i], n: i + 1 });
  return out;
}

/** Only the changed parts, with a few lines around each. */
export function parts(all: Line[], around = 3): Line[][] {
  const near = all.map(() => false);
  all.forEach((l, i) => { if (l.type !== "same") for (let k = Math.max(0, i - around); k <= Math.min(all.length - 1, i + around); k++) near[k] = true; });
  const out: Line[][] = [];
  all.forEach((l, i) => {
    if (!near[i]) return;
    if (!near[i - 1]) out.push([]);
    out.at(-1)!.push(l);
  });
  return out;
}
