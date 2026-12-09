"use client";

import { useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { CalendarDays, Check, Folder, FolderPlus, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { ApiError } from "@/lib/api";
import { formatDateRange } from "@/lib/format";
import type { TripInput } from "@/types/api";

const SUGGESTIONS = ["Day 1", "Day 2", "Ceremony", "Reception", "Group photos", "Candid"];
const MAX_FOLDERS = 20;

/**
 * Creates an event folder. Sub-folders can be added right away (optional) or later from inside the event.
 * A live preview on the right shows what is being created.
 */
export function EventCreator({
  onCreate,
  onCancel,
}: {
  onCreate: (input: TripInput, subFolders: string[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [folders, setFolders] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const has = (name: string) => folders.some((f) => f.toLowerCase() === name.toLowerCase());

  function add(raw: string) {
    const name = raw.replace(/\s+/g, " ").trim();
    if (!name || has(name) || folders.length >= MAX_FOLDERS) return;
    setFolders((current) => [...current, name]);
    setDraft("");
  }

  function onDraftKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault(); // Enter adds the folder instead of submitting the whole form
      add(draft);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) return setError("Please give your event a name.");
    if (startDate && endDate && endDate < startDate) return setError("The end date can't be before the start date.");
    const all = draft.trim() && !has(draft.trim()) ? [...folders, draft.replace(/\s+/g, " ").trim()] : folders; // keep a half-typed folder name
    setSaving(true);
    try {
      await onCreate(
        { title: title.trim(), description: description.trim() || null, start_date: startDate || null, end_date: endDate || null },
        all,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setSaving(false);
    }
  }

  const dates = formatDateRange(startDate || null, endDate || null);
  const pending = draft.trim() && !has(draft.trim()) ? 1 : 0;
  const count = folders.length + pending;

  const stepBadge = "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white";

  return (
    <form onSubmit={submit} noValidate className="grid items-start gap-6 lg:grid-cols-5">
      <div className="space-y-6 lg:col-span-3">
        <section className="space-y-4 rounded-3xl border border-stone-200/70 bg-white p-6 shadow-soft">
          <h2 className="flex items-center gap-3 font-display text-xl font-semibold text-stone-900">
            <span className={stepBadge}>1</span> Event details
          </h2>
          <Input label="Event name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Diwali Celebration 2026" required autoFocus />
          <Textarea label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} placeholder="Who's coming, where it happens…" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Start date (optional)" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <Input label="End date (optional)" type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </section>

        <section className="space-y-4 rounded-3xl border border-stone-200/70 bg-white p-6 shadow-soft">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-3 font-display text-xl font-semibold text-stone-900">
                <span className={stepBadge}>2</span> Sub-folders
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-500">Optional</span>
              </h2>
              <p className="mt-1 text-sm text-stone-600">Organise photos into folders like days or moments. You can add or change them any time.</p>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <FolderPlus className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden />
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onDraftKey}
                maxLength={100}
                placeholder="Type a folder name and press Enter"
                aria-label="Sub-folder name"
                className="block w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
            <Button type="button" variant="secondary" onClick={() => add(draft)} disabled={!draft.trim() || folders.length >= MAX_FOLDERS}>
              <Plus className="h-4 w-4" aria-hidden /> Add
            </Button>
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-stone-500">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Quick add
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((name) => {
                const added = has(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => add(name)}
                    disabled={added}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
                      added ? "border-sage-600/30 bg-sage-100 text-sage-600" : "border-stone-300 bg-white text-stone-700 hover:border-brand-300 hover:bg-brand-50"
                    }`}
                  >
                    {added ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />} {name}
                  </button>
                );
              })}
            </div>
          </div>

          {folders.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Sub-folders to create">
              {folders.map((name) => (
                <li key={name} className="inline-flex items-center gap-2 rounded-full bg-brand-100 py-1.5 pl-3 pr-1.5 text-sm font-medium text-brand-700">
                  <Folder className="h-3.5 w-3.5" aria-hidden /> {name}
                  <button
                    type="button"
                    onClick={() => setFolders((current) => current.filter((f) => f !== name))}
                    aria-label={`Remove ${name}`}
                    className="rounded-full p-1 hover:bg-brand-200/70"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {folders.length >= MAX_FOLDERS && <p className="text-xs text-stone-500">That&apos;s the maximum of {MAX_FOLDERS} here. You can add more later.</p>}
        </section>

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} className="px-6">
            Create event{count > 0 ? ` & ${count} ${count === 1 ? "folder" : "folders"}` : ""}
          </Button>
        </div>
      </div>

      <aside aria-label="Preview" className="lg:sticky lg:top-24 lg:col-span-2">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">Live preview</p>
        <div className="overflow-hidden rounded-3xl border border-stone-200/70 bg-white shadow-lift">
          <div className="flex h-36 items-end bg-gradient-to-br from-orange-300 via-rose-300 to-amber-200 p-5">
            <h3 className="font-display text-2xl font-semibold text-white drop-shadow">{title.trim() || "Your event name"}</h3>
          </div>
          <div className="space-y-4 p-5">
            {dates ? (
              <p className="flex items-center gap-2 text-sm text-stone-600">
                <CalendarDays className="h-4 w-4" aria-hidden /> {dates}
              </p>
            ) : (
              <p className="text-sm text-stone-400">No dates set</p>
            )}
            {description.trim() && <p className="line-clamp-3 whitespace-pre-line text-sm text-stone-600">{description.trim()}</p>}
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">Folder structure</p>
              <ul className="space-y-1 text-sm text-stone-800">
                <li className="flex items-center gap-2 font-medium">
                  <Folder className="h-4 w-4 text-brand-600" aria-hidden /> {title.trim() || "Event folder"}
                </li>
                {[...folders, ...(pending ? [draft.replace(/\s+/g, " ").trim()] : [])].map((name, i, all) => (
                  <li key={name} className={`flex items-center gap-2 pl-4 text-stone-700 ${pending && i === all.length - 1 ? "opacity-50" : ""}`}>
                    <span aria-hidden className="text-stone-300">{i === all.length - 1 ? "└" : "├"}</span>
                    <Folder className="h-4 w-4 text-brand-500" aria-hidden /> {name}
                  </li>
                ))}
                {count === 0 && <li className="pl-4 text-stone-400">No sub-folders yet. Photos go straight into the event.</li>}
              </ul>
            </div>
          </div>
        </div>
      </aside>
    </form>
  );
}
