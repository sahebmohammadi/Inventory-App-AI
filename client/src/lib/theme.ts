import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";
const TRANSITION_CLASS = "theme-transition";
const TRANSITION_MS = 300;

const listeners = new Set<() => void>();
let transitionTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * The inline script in `index.html` resolves the first theme (stored choice, else the OS
 * preference) before paint, so the `dark` class on `<html>` is the single source of truth.
 */
function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function setTheme(next: Theme): void {
  const root = document.documentElement;

  // Colors fade only for the duration of the switch, so ordinary hover transitions stay snappy.
  if (!prefersReducedMotion()) {
    root.classList.add(TRANSITION_CLASS);
    clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => root.classList.remove(TRANSITION_CLASS), TRANSITION_MS);
  }

  root.classList.toggle("dark", next === "dark");
  root.style.colorScheme = next;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Storage can be unavailable (private mode); the theme still applies for this visit.
  }
  listeners.forEach((listener) => listener());
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, (): Theme => "light");
  return {
    theme,
    toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
  };
}
