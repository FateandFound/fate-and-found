"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "ff-bag";
const SYNC_EVENT = "ff-shopping-bag-updated";

function readBag(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];
    return [...new Set(stored.filter((id): id is string => typeof id === "string"))];
  } catch {
    return [];
  }
}

function sameItems(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

/**
 * Shared browser shopping-bag state for the homepage and bag page.
 * Updates are persisted and synchronised between mounted pages and tabs.
 */
export function useShoppingBag() {
  const [bag, setBag] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const syncFromStorage = () => {
      const next = readBag();
      setBag((current) => sameItems(current, next) ? current : next);
    };

    syncFromStorage();
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener(SYNC_EVENT, syncFromStorage);
    setLoaded(true);

    return () => {
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener(SYNC_EVENT, syncFromStorage);
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bag));
    window.dispatchEvent(new Event(SYNC_EVENT));
  }, [bag, loaded]);

  return { bag, setBag, bagLoaded: loaded };
}
