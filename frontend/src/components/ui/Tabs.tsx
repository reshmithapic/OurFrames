"use client";

import type { ReactNode } from "react";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
}

/** Segmented control: an inset track with an accent pill on the active tab. Pair with `role="tabpanel"` and `aria-labelledby={tabId(prefix, id)}`. */
export function Tabs<T extends string>({ tabs, value, onChange, label, prefix = "tab", className = "" }: { tabs: TabItem<T>[]; value: T; onChange: (id: T) => void; label: string; prefix?: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={`inset inline-flex max-w-full flex-wrap gap-1 rounded-full p-1.5 ${className}`}>
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            role="tab"
            id={tabId(prefix, tab.id)}
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full px-5 text-sm font-bold transition-[box-shadow,background-color,color] duration-200 ${
              active ? "bg-accent text-white shadow-raised-sm" : "bg-transparent text-ink-muted hover:text-accent"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export const tabId = (prefix: string, id: string) => `${prefix}-${id}`;
