// lib/session.ts
// Small external store for the chat session id, read via useSyncExternalStore.
// Keeping the read out of an effect avoids the set-state-in-effect lint rule and
// the server snapshot (null) prevents a hydration mismatch.

const STORAGE_KEY = "chat_session_id";

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeSession(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

export function getSessionSnapshot(): string {
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

export function getServerSessionSnapshot(): string | null {
  return null;
}

export function resetSession() {
  localStorage.setItem(STORAGE_KEY, crypto.randomUUID());
  emit();
}
