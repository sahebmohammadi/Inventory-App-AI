/**
 * How code outside React (the axios instance) moves the person to another screen. Defaults to a
 * full page load; the app router swaps in an in-app navigation so the query cache survives.
 */
type Navigator = (path: string) => void;

let navigator: Navigator = (path) => window.location.assign(path);

export function setNavigator(next: Navigator): void {
  navigator = next;
}

export function navigateTo(path: string): void {
  navigator(path);
}
