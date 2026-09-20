import { useCallback, useSyncExternalStore } from "react";

/** Subscribes to a CSS media query, so one component tree can pick between two presentations. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tailwind's `sm`. Below it the app is a phone-width, single-column layout. */
export const SM_BREAKPOINT = "(min-width: 40rem)";
