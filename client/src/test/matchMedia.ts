let matches = true;

/**
 * jsdom has no `matchMedia`, so `useMediaQuery` needs one. Tests run at the desktop breakpoint
 * unless they say otherwise; `setMockMediaMatches(false)` switches to the phone-width layout.
 */
export function installMockMatchMedia(): void {
  window.matchMedia = (query: string) =>
    ({
      media: query,
      matches,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

export function setMockMediaMatches(next: boolean): void {
  matches = next;
}
