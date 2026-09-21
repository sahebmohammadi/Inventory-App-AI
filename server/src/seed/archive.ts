export interface ArchiveCandidate {
  id: string;
  quantity: number;
  supplier: string | null;
}

export interface ArchivePlan {
  /** Products to archive, in order. */
  archive: string[];
  /** Set when nothing sits at zero: this product's remaining stock is shipped out first. */
  sellOut?: { id: string; quantity: number };
}

/**
 * Five products to archive, so /archived has a page's worth. The first two cover both cases: one
 * still holding stock and unassigned to a supplier, and one at zero; the rest are the next
 * products in the given order. Chosen from the state the ledger produced, first match in the
 * given order, so a re-seed picks the same ones. When the movements left nothing at zero, the
 * lowest-stock product is sold out (a real SHIP) so the zero case exists.
 */
export const SEED_ARCHIVE_COUNT = 5;

export function planArchive(products: readonly ArchiveCandidate[]): ArchivePlan {
  const plan = planFirstTwo(products);
  const chosen = new Set(plan.archive);
  const fill = products.filter((product) => !chosen.has(product.id)).map((product) => product.id);
  return { ...plan, archive: [...plan.archive, ...fill].slice(0, SEED_ARCHIVE_COUNT) };
}

function planFirstTwo(products: readonly ArchiveCandidate[]): ArchivePlan {
  const withStock = products.find((product) => product.quantity > 0 && product.supplier === null);
  const others = products.filter((product) => product.id !== withStock?.id);
  const atZero = others.find((product) => product.quantity === 0);
  const archive = withStock ? [withStock.id] : [];
  if (atZero) return { archive: [...archive, atZero.id] };

  const lowest = others.reduce<ArchiveCandidate | undefined>(
    (best, product) => (best === undefined || product.quantity < best.quantity ? product : best),
    undefined,
  );
  if (!lowest) return { archive };
  return { archive: [...archive, lowest.id], sellOut: { id: lowest.id, quantity: lowest.quantity } };
}
