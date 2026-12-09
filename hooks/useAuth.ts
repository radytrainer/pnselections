"use client";

import { useSyncExternalStore } from "react";
import { onIdTokenChanged, type User } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";

type AuthState = { user: User | null; loading: boolean };

/**
 * One app-wide Firebase listener, shared by every useAuth() caller.
 *
 * useAuth() is called from many components (every RoleGate, via useRole),
 * including one per table row. A listener per caller meant every mount
 * re-posted /api/auth/session: a 200-row table sent 200+ posts at once and
 * tripped the API's per-IP rate limit, so the user's own actions got 429s.
 */
const SERVER_STATE: AuthState = { user: null, loading: true };
let state: AuthState = SERVER_STATE;
const subscribers = new Set<() => void>();
let started = false;
/** Last token sent to /api/auth/session; null = cookie cleared; undefined = never synced. */
let syncedToken: string | null | undefined;

function start() {
  if (started) return;
  started = true;

  onIdTokenChanged(getFirebaseAuth(), async (current) => {
    // Firebase mutates the same User instance in place (e.g. updateProfile
    // after an /account edit), so cloning it here is what makes React
    // actually re-render — the same reference would be a no-op. Object.create
    // + property descriptors preserves the prototype (so methods like
    // getIdToken still work) while forcing a new identity.
    state = {
      user: current
        ? (Object.create(Object.getPrototypeOf(current), Object.getOwnPropertyDescriptors(current)) as User)
        : null,
      loading: false,
    };
    subscribers.forEach((notify) => notify());

    // Keep the server-session cookie in sync, but only when it actually changes.
    if (current) {
      const idToken = await current.getIdToken();
      if (idToken === syncedToken) return;
      syncedToken = idToken;
      fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }).catch(() => {});
    } else if (syncedToken !== null) {
      syncedToken = null;
      fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    }
  });
}

function subscribe(notify: () => void) {
  start();
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
}

/**
 * Tracks the current Firebase user and keeps the server-side session cookie
 * (set by /api/auth/session) in sync on every sign-in/sign-out/token refresh.
 */
export function useAuth(): AuthState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  );
}
