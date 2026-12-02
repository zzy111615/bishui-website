"use client";

import { useEffect, useRef, useState } from "react";
import { BrowserDemoStore } from "../lib/browser-demo-store";
import type { DemoState } from "../lib/demo";

export function useBrowserDemoStorage(initialState: DemoState) {
  const storeRef = useRef<BrowserDemoStore | null>(null);
  if (!storeRef.current) storeRef.current = new BrowserDemoStore(initialState, () => localStorage);
  const store = storeRef.current;
  const [snapshot, setSnapshot] = useState(store.snapshot);
  const setState = useRef((next: DemoState | ((state: DemoState) => DemoState)) => store.update(next)).current;

  useEffect(() => {
    const unsubscribe = store.subscribe(setSnapshot);
    store.start();
    return unsubscribe;
  }, [store]);

  useEffect(() => {
    if (!snapshot.hasPending) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [snapshot.hasPending]);

  return { ...snapshot, setState, retry: () => store.retry(), loadDatabaseVersion: () => store.loadDatabaseVersion(), exportBackup: () => store.exportBackup() };
}
