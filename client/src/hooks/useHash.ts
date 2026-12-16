import { useSyncExternalStore } from "react";

// wouter signale ses changements d'adresse avec des événements « pushState » et « replaceState »
const EVENTS = ["hashchange", "popstate", "pushState", "replaceState"];

function subscribe(onChange: () => void) {
  EVENTS.forEach(name => window.addEventListener(name, onChange));
  return () => EVENTS.forEach(name => window.removeEventListener(name, onChange));
}

/** Partie de l'adresse après le « # », sans le signe. */
export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash.slice(1));
}

/** Onglet mémorisé dans l'adresse : on peut y revenir, l'actualiser ou le partager. */
export function useHashTab<T extends string>(tabs: readonly T[], fallback: T): [T, (tab: string) => void] {
  const hash = useHash();
  const tab = (tabs as readonly string[]).includes(hash) ? (hash as T) : fallback;
  return [tab, next => { window.location.hash = next; }];
}
