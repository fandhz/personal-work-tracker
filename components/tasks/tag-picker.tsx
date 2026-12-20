"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { useApp } from "../app-context";
import { api, errorMessage } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import { COLOR_SWATCHES } from "@/lib/constants";
import type { TagDTO } from "@/lib/types";

/** Toggle chips for tags with inline "create tag". */
export function TagPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { tags, refresh } = useApp();
  const [extra, setExtra] = React.useState<TagDTO[]>([]);
  const [newTag, setNewTag] = React.useState("");
  const all = [...tags, ...extra.filter((e) => !tags.some((t) => t.id === e.id))];

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  async function create(e: React.FormEvent | React.KeyboardEvent) {
    e.preventDefault();
    const name = newTag.trim().toLowerCase();
    if (!name) return;
    try {
      const tag = await api<TagDTO>("/api/tags", {
        method: "POST",
        body: { name, color: COLOR_SWATCHES[Math.floor(Math.random() * COLOR_SWATCHES.length)] },
      });
      setExtra((x) => [...x, tag]);
      onChange([...value, tag.id]);
      setNewTag("");
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {all.map((t) => {
        const on = value.includes(t.id);
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => toggle(t.id)}
            className={cn(
              "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition",
              on ? "border-primary/50 bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-accent",
            )}
            aria-pressed={on}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: t.color }} />
            {t.name}
          </button>
        );
      })}
      <div className="inline-flex items-center gap-1">
        <input
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") create(e);
          }}
          placeholder="new tag"
          maxLength={40}
          className="h-6 w-24 rounded-md border border-dashed bg-transparent px-2 text-xs outline-none focus:border-ring"
          aria-label="New tag name"
        />
        <button type="button" onClick={create} className="rounded p-0.5 text-muted-foreground hover:bg-accent" aria-label="Create tag">
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
