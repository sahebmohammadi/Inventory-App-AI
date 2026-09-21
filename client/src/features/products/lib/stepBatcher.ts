import type { ProductListItem } from "@inventory/shared";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import * as productsApi from "../api";
import type { ProductPage } from "../api";
import { productsQueryKey } from "../hooks/queryKeys";
import { onHandOf } from "./productErrors";

/** Clicks within this window of each other become one movement. */
export const STEPPER_DEBOUNCE_MS = 500;

interface Pending {
  net: number;
  title: string;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Lives outside React on purpose: the products table rebuilds its cells whenever the list
 * changes, which remounts a row's stepper, and a click's pending change must survive that (and
 * navigating away). Keyed by product, so two rows batch independently.
 */
const pending = new Map<string, Pending>();

function applyToCachedLists(queryClient: QueryClient, productId: string, direction: 1 | -1): void {
  queryClient.setQueriesData<ProductPage>({ queryKey: productsQueryKey }, (page) =>
    page && Array.isArray(page.items)
      ? {
          ...page,
          items: page.items.map((item) =>
            item._id === productId ? { ...item, quantity: item.quantity + direction } : item,
          ),
        }
      : page,
  );
}

async function send(queryClient: QueryClient, productId: string, entry: Pending): Promise<void> {
  const { net, title } = entry;
  try {
    if (net !== 0) {
      await productsApi.recordMovement({
        productId,
        type: net > 0 ? "RECEIVE" : "SHIP",
        quantity: Math.abs(net),
      });
    }
  } catch (error) {
    const onHand = onHandOf(error);
    toast.error(
      onHand === undefined
        ? `Could not update stock for “${title}”.`
        : `Not enough “${title}” in stock: ${onHand} on hand.`,
    );
  }
  // Landing or failing, the refetch puts the server's quantity back: that is the rollback.
  await queryClient.invalidateQueries({ queryKey: productsQueryKey });
}

/** One click of the stepper: shows it at once, and sends the row's net change after a pause. */
export function stepStock(queryClient: QueryClient, product: ProductListItem, direction: 1 | -1): void {
  const existing = pending.get(product._id);
  if (existing) clearTimeout(existing.timer);
  const entry: Pending = {
    net: (existing?.net ?? 0) + direction,
    title: product.title,
    timer: setTimeout(() => {
      pending.delete(product._id);
      void send(queryClient, product._id, entry);
    }, STEPPER_DEBOUNCE_MS),
  };
  pending.set(product._id, entry);
  applyToCachedLists(queryClient, product._id, direction);
}
