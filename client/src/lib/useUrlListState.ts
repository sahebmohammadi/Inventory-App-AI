import { useCallback } from "react";
import { useSearchParams } from "react-router";

type ParamChanges = Record<string, string | undefined>;

/** A URL value accepted only when the contract's own enum schema accepts it. */
export function enumParam<T extends string>(
  value: string | null,
  schema: { safeParse: (input: unknown) => { success: boolean } },
): T | undefined {
  return value && schema.safeParse(value).success ? (value as T) : undefined;
}

/**
 * The plumbing every list page keeps in the URL (PRD §7), so a refresh or a shared link shows
 * the same page: an empty value is dropped rather than written, history is replaced rather than
 * pushed, and anything that changes what's listed goes back to page 1.
 */
export function useUrlListState() {
  const [searchParams, setSearchParams] = useSearchParams();

  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1;

  // Stable across renders: search inputs debounce on a timer keyed to `setSearch`, and a fresh
  // closure each render would restart that timer whenever anything else re-rendered.
  const update = useCallback(
    (changes: ParamChanges) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  /** Sets these params and goes back to page 1. */
  const refilter = useCallback(
    (changes: ParamChanges) => update({ ...changes, page: undefined }),
    [update],
  );

  const setSearch = useCallback(
    (next: string) => refilter({ search: next.trim() || undefined }),
    [refilter],
  );

  return {
    searchParams,
    page,
    search: searchParams.get("search") ?? "",
    update,
    refilter,
    setPage: (next: number) => update({ page: next > 1 ? String(next) : undefined }),
    setSearch,
    /** Removes every one of `keys` and goes back to page 1. */
    clear: (keys: readonly string[]) =>
      refilter(Object.fromEntries(keys.map((key) => [key, undefined]))),
  };
}
