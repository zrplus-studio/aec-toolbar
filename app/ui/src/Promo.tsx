import { ExternalLink } from "lucide-react";
import aecFolio from "./assets/aec-folio.svg";
import type { Product } from "./products";

/** Shipped with the app, so our own logo shows offline too. */
const shipped: Record<string, string> = { "aec-folio": aecFolio };

export function ProductLogo({ product, size }: { product: Product; size: number }) {
  const logo = product.image ?? shipped[product.id];
  return logo ? <img src={logo} alt="" width={size} height={size} className="shrink-0 object-contain" /> : null;
}

/** Used on Home and on the More tools page. */
export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="rounded-box bg-base-100 p-5">
      <div className="flex items-center gap-3">
        <ProductLogo product={product} size={48} />
        <h3 className="text-xl">{product.name}</h3>
      </div>
      <p className="mt-3 text-sm">{product.summary}</p>
      {product.url ? (
        <a className="btn btn-sm mt-4" href={product.url} target="_blank" rel="noreferrer">See {product.name} <ExternalLink size={14} aria-hidden /></a>
      ) : (
        <p className="mt-3 text-sm font-semibold">Coming soon</p>
      )}
    </article>
  );
}
