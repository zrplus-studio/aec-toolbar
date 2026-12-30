export interface Product {
  id: string;
  name: string;
  summary: string;
  url?: string;
  image?: string;
}

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
function https(v: unknown): string | undefined {
  try {
    const u = new URL(String(v));
    return u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** Keeps only text, images and https links. Anything else in the online list is ignored. */
export function readProducts(json: unknown): Product[] {
  const list = (json as { products?: unknown } | null)?.products;
  if (!Array.isArray(list)) return [];
  return list.flatMap((p: Record<string, unknown> | null) => {
    const id = text(p?.id, 60);
    const name = text(p?.name, 60);
    const summary = text(p?.summary, 240);
    return id && name && summary ? [{ id, name, summary, url: https(p?.url), image: https(p?.image) }] : [];
  });
}
