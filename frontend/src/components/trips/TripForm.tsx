"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { ApiError } from "@/lib/api";
import type { TripInput } from "@/types/api";

interface TripFormProps {
  initial?: Partial<TripInput>;
  submitLabel: string;
  onSubmit: (input: TripInput) => Promise<void>;
  onCancel?: () => void;
}

export function TripForm({ initial, submitLabel, onSubmit, onCancel }: TripFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [startDate, setStartDate] = useState(initial?.start_date ?? "");
  const [endDate, setEndDate] = useState(initial?.end_date ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) return setError("Please give your trip a name.");
    if (startDate && endDate && endDate < startDate) return setError("The end date can't be before the start date.");

    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || null,
        start_date: startDate || null,
        end_date: endDate || null,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Input label="Trip name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Goa Trip" required autoFocus />
      <Textarea label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} placeholder="Who's coming, where you're staying…" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Start date (optional)" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <Input label="End date (optional)" type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
