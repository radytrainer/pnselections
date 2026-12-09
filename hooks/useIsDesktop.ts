"use client";

import { useSyncExternalStore } from "react";

/** Tailwind's `lg` breakpoint: tables on computers, cards on phones/tablets. */
const QUERY = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/**
 * True at the `lg` breakpoint and up. Lists use it to render only the
 * layout that is on screen (table or cards) instead of both with one hidden
 * by CSS, which doubled the work for long lists. The server renders the
 * desktop layout.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => true);
}
