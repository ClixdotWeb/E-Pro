"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { DesignCards, type DesignCard } from "./DesignCards";

const KEY = "epro:recently-viewed";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function parse(raw: string): DesignCard[] {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((c) => c?.key && c?.href) : [];
  } catch {
    return [];
  }
}

export function RecentlyViewed({ current }: { current: DesignCard }) {
  // Read once on the client; the server has no history to show.
  const raw = useSyncExternalStore(() => () => {}, read, () => "[]");
  const others = useMemo(
    () => parse(raw).filter((c) => c.key !== current.key),
    [raw, current.key],
  );

  useEffect(() => {
    try {
      const rest = parse(read()).filter((c) => c.key !== current.key);
      localStorage.setItem(KEY, JSON.stringify([current, ...rest].slice(0, 12)));
    } catch {}
  }, [current]);

  return <DesignCards title="Recently viewed" cards={others.slice(0, 6)} />;
}
