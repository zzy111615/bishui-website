"use client";

import { useEffect, useRef, useState } from "react";
import { DemoStorageClient } from "../lib/demo-storage-client";
import type { DemoState } from "../lib/demo";

export function useDemoStorage() {
  const clientRef = useRef<DemoStorageClient | null>(null);
  if (!clientRef.current) clientRef.current = new DemoStorageClient({ fetch: (...args) => fetch(...args), storage: () => localStorage, session: () => sessionStorage, uuid: () => crypto.randomUUID() });
  const client = clientRef.current;
  const [snapshot, setSnapshot] = useState(client.snapshot);
  const setState = useRef((next: DemoState | ((state: DemoState) => DemoState)) => client.update(next)).current;
  useEffect(() => {
    const unsubscribe = client.subscribe(setSnapshot);
    void client.start();
    return () => { unsubscribe(); client.pause(); };
  }, [client]);
  useEffect(() => {
    if (!snapshot.hasPending) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [snapshot.hasPending]);
  return { ...snapshot, setState, retry: () => client.retry(), loadDatabaseVersion: () => client.loadDatabaseVersion(), exportBackup: () => client.exportBackup() };
}
