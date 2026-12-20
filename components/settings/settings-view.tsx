"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  Check,
  Database,
  Download,
  FlaskConical,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  Sun,
  Tags,
  Trash2,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { useApp } from "../app-context";
import { Button } from "../ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, PageHeader } from "../ui/card";
import { Field, Input, NativeSelect } from "../ui/input";
import { Segmented } from "../ui/misc";
import { api, errorMessage } from "@/lib/client-api";
import { COLOR_SWATCHES } from "@/lib/constants";
import type { CategoryDTO, TagDTO, UserSettingsDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

const COMMON_TZ = [
  "Asia/Jakarta",
  "Asia/Makassar",
  "Asia/Jayapura",
  "Asia/Singapore",
  "Asia/Kuala_Lumpur",
  "Asia/Bangkok",
  "Asia/Tokyo",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Australia/Sydney",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];

export function SettingsView({
  settings,
  categories,
  tags,
  sample,
  maxUploadMb,
}: {
  settings: UserSettingsDTO;
  categories: CategoryDTO[];
  tags: TagDTO[];
  sample: { projects: number; tasks: number; milestones: number; notes: number };
  maxUploadMb: number;
}) {
  const router = useRouter();
  const { confirm } = useApp();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const allTz = React.useMemo(() => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const list = (Intl as any).supportedValuesOf?.("timeZone") as string[] | undefined;
      return list?.length ? list : COMMON_TZ;
    } catch {
      return COMMON_TZ;
    }
  }, []);

  // ── profile & preferences ──
  const [form, setForm] = React.useState(settings);
  const [saving, setSaving] = React.useState(false);
  const [emailPassword, setEmailPassword] = React.useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);
  const emailChanged = form.email.trim().toLowerCase() !== settings.email.toLowerCase();
  React.useEffect(() => setForm(settings), [settings]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/api/settings", {
        method: "PATCH",
        body: {
          name: form.name,
          email: form.email,
          ...(emailChanged ? { currentPassword: emailPassword } : {}),
          timezone: form.timezone,
          timelineYear: Number(form.timelineYear),
          weekStartsOn: Number(form.weekStartsOn),
          weeklyCapacityHours: Number(form.weeklyCapacityHours),
          maxActiveTasks: Number(form.maxActiveTasks),
        },
      });
      toast.success("Settings saved");
      setEmailPassword("");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ── password ──
  const [pw, setPw] = React.useState({ currentPassword: "", newPassword: "", confirm: "" });
  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.error("New passwords do not match");
    try {
      await api("/api/account/password", { method: "POST", body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
      toast.success("Password changed");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  // ── sample data ──
  const [sampleBusy, setSampleBusy] = React.useState(false);
  const hasSample = sample.projects + sample.notes > 0;
  async function removeSample() {
    const ok = await confirm({
      title: "Remove all sample data?",
      description: `Deletes ${sample.projects} SAMPLE projects with ${sample.tasks} tasks, ${sample.milestones} milestones and ${sample.notes} sample notes. Your own data is not touched.`,
      confirmLabel: "Remove sample data",
      destructive: true,
    });
    if (!ok) return;
    setSampleBusy(true);
    try {
      await api("/api/sample-data", { method: "DELETE" });
      toast.success("Sample data removed");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSampleBusy(false);
    }
  }
  async function loadSample() {
    setSampleBusy(true);
    try {
      await api("/api/sample-data", { method: "POST" });
      toast.success("Sample data loaded");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSampleBusy(false);
    }
  }

  // ── import ──
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = React.useState<"merge" | "replace">("merge");
  const [importing, setImporting] = React.useState(false);
  async function onImportFile(file: File) {
    // Must stay below the reverse proxy's client_max_body_size (25 MB in deploy/nginx).
    if (file.size > 20 * 1024 * 1024) return toast.error("File too large (max 20 MB)");
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      return toast.error("This is not a valid JSON export file");
    }
    if (importMode === "replace") {
      const ok = await confirm({
        title: "Replace ALL data?",
        description: "Every project, task, milestone, note, category and tag in your account will be deleted and replaced by the file's contents. Export a backup first if unsure.",
        confirmLabel: "Replace everything",
        destructive: true,
      });
      if (!ok) return;
    }
    setImporting(true);
    try {
      const res = await api<{ projects: number; tasks: number; notes: number }>("/api/data/import", { method: "POST", body: { mode: importMode, data } });
      toast.success(`Imported ${res.projects} projects, ${res.tasks} tasks, ${res.notes} notes`);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.href = "/login";
  }

  return (
    <div className="max-w-4xl">
      <PageHeader title="Settings" description="Profile, preferences, categories, data management and security" />
      <div className="space-y-5">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="h-4 w-4" /> Profile & preferences
              </CardTitle>
              <CardDescription>Timezone controls what “today” means for deadlines, reminders and the calendar.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveSettings} className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={100} />
              </Field>
              <Field label="Login email">
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required maxLength={200} />
              </Field>
              {emailChanged && (
                <Field label="Current password" hint="Sign-in codes go to this email, so changing it needs your password.">
                  <Input
                    type="password"
                    autoComplete="current-password"
                    value={emailPassword}
                    onChange={(e) => setEmailPassword(e.target.value)}
                    required
                  />
                </Field>
              )}
              <Field label="Timezone">
                <NativeSelect value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
                  {(allTz.includes(form.timezone) ? allTz : [form.timezone, ...allTz]).map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Default timeline year">
                <Input type="number" min={2000} max={2100} value={form.timelineYear} onChange={(e) => setForm({ ...form, timelineYear: Number(e.target.value) })} />
              </Field>
              <Field label="Week starts on">
                <NativeSelect value={form.weekStartsOn} onChange={(e) => setForm({ ...form, weekStartsOn: Number(e.target.value) })}>
                  <option value={1}>Monday</option>
                  <option value={0}>Sunday</option>
                </NativeSelect>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Weekly capacity (h)">
                  <Input type="number" min={1} max={168} value={form.weeklyCapacityHours} onChange={(e) => setForm({ ...form, weeklyCapacityHours: Number(e.target.value) })} />
                </Field>
                <Field label="Max active tasks">
                  <Input type="number" min={1} max={200} value={form.maxActiveTasks} onChange={(e) => setForm({ ...form, maxActiveTasks: Number(e.target.value) })} />
                </Field>
              </div>
              <div className="flex items-center gap-2 sm:col-span-2">
                <Button type="submit" disabled={!dirty || saving}>
                  <Check /> {saving ? "Saving…" : "Save changes"}
                </Button>
                {dirty ? (
                  <Button type="button" variant="ghost" onClick={() => setForm(settings)}>
                    Reset
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Palette className="h-4 w-4" /> Appearance
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {mounted ? (
              <Segmented
                value={(theme ?? "system") as "light" | "dark" | "system"}
                onChange={setTheme}
                options={[
                  { value: "light", label: <span className="flex items-center gap-1.5"><Sun className="h-3.5 w-3.5" /> Light</span> },
                  { value: "dark", label: <span className="flex items-center gap-1.5"><Moon className="h-3.5 w-3.5" /> Dark</span> },
                  { value: "system", label: <span className="flex items-center gap-1.5"><Monitor className="h-3.5 w-3.5" /> System</span> },
                ]}
              />
            ) : null}
          </CardContent>
        </Card>

        <CategoriesCard categories={categories} />
        <TagsCard tags={tags} />

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4" /> Sample data
              </CardTitle>
              <CardDescription>Example projects labelled SAMPLE help you explore the app. Remove them in one click when you are ready.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted-foreground">
              {hasSample
                ? `${sample.projects} sample projects · ${sample.tasks} tasks · ${sample.milestones} milestones · ${sample.notes} notes`
                : "No sample data present."}
            </p>
            <div className="ml-auto flex gap-2">
              {hasSample ? (
                <Button variant="destructive" onClick={removeSample} disabled={sampleBusy}>
                  <Trash2 /> Remove all sample data
                </Button>
              ) : null}
              {sample.projects < 5 ? (
                <Button variant="outline" onClick={loadSample} disabled={sampleBusy}>
                  <Plus /> {hasSample ? "Restore missing samples" : "Load sample data"}
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4" /> Data export, import & backup
              </CardTitle>
              <CardDescription>All data lives in PostgreSQL. Use JSON export/import to move data between installs; use the server backup scripts for full database + files backups.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" asChild>
                <a href="/api/data/export" download>
                  <Download /> Export all data (JSON)
                </a>
              </Button>
              <Button variant="outline" asChild>
                <a href="/api/reports/export?format=xlsx" download>
                  <Download /> Export report (XLSX)
                </a>
              </Button>
            </div>
            <div className="rounded-lg border p-3">
              <p className="mb-2 text-sm font-medium">Import from JSON export</p>
              <div className="flex flex-wrap items-center gap-2">
                <Segmented
                  value={importMode}
                  onChange={setImportMode}
                  options={[
                    { value: "merge", label: "Merge (add alongside)" },
                    { value: "replace", label: "Replace everything" },
                  ]}
                />
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void onImportFile(f);
                  }}
                />
                <Button onClick={() => fileRef.current?.click()} disabled={importing}>
                  <Upload /> {importing ? "Importing…" : "Choose file…"}
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Merge keeps existing data and adds imported projects (codes are de-duplicated). Replace wipes your current data first. Uploaded attachment files are not part of the JSON export.
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">Server backups (Docker)</p>
              <p>
                The <code>db-backup</code> service writes automatic PostgreSQL dumps to <code>./backups</code>. Manual:{" "}
                <code>./scripts/backup.sh</code> (database + uploaded files) and <code>./scripts/restore.sh &lt;file&gt;</code>. Max upload size: {maxUploadMb} MB. See README → Backup & Restore.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4" /> Security
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="grid gap-3 sm:grid-cols-3">
              <Field label="Current password">
                <Input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
              </Field>
              <Field label="New password (min 8)">
                <Input type="password" autoComplete="new-password" minLength={12} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
              </Field>
              <Field label="Confirm new password">
                <Input type="password" autoComplete="new-password" minLength={12} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required />
              </Field>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
                <Button type="submit" disabled={!pw.currentPassword || pw.newPassword.length < 8}>
                  Change password
                </Button>
                <Button type="button" variant="outline" className="ml-auto" onClick={logout}>
                  <LogOut /> Log out
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {COLOR_SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={cn("h-5 w-5 rounded-full border-2", value.toLowerCase() === c.toLowerCase() ? "border-foreground" : "border-transparent")}
          style={{ background: c }}
          aria-label={`Color ${c}`}
        />
      ))}
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-6 w-8 cursor-pointer rounded border bg-transparent" aria-label="Custom color" />
    </div>
  );
}

function CategoriesCard({ categories }: { categories: CategoryDTO[] }) {
  const router = useRouter();
  const { confirm } = useApp();
  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState({ name: "", color: COLOR_SWATCHES[0] as string });
  const [adding, setAdding] = React.useState(false);

  async function save(id: string | null) {
    try {
      if (id) await api(`/api/categories/${id}`, { method: "PATCH", body: draft });
      else await api("/api/categories", { method: "POST", body: draft });
      toast.success(id ? "Category updated" : "Category added");
      setEditing(null);
      setAdding(false);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function remove(c: CategoryDTO) {
    const ok = await confirm({
      title: `Delete category “${c.name}”?`,
      description: c.projectCount ? `${c.projectCount} project(s) use it; they will become uncategorised.` : "No projects use it.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/categories/${c.id}`, { method: "DELETE" });
      toast.success("Category deleted");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const editor = (id: string | null) => (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-2">
      <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Category name" className="h-8 w-48" maxLength={60} autoFocus />
      <ColorPicker value={draft.color} onChange={(c) => setDraft({ ...draft, color: c })} />
      <div className="ml-auto flex gap-1">
        <Button size="sm" onClick={() => save(id)} disabled={!draft.name.trim()}>
          <Check /> Save
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setEditing(null);
            setAdding(false);
          }}
        >
          <X />
        </Button>
      </div>
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4" /> Project categories
          </CardTitle>
          <CardDescription>Category colours are used for timeline bars unless a project has its own colour.</CardDescription>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setDraft({ name: "", color: COLOR_SWATCHES[categories.length % COLOR_SWATCHES.length] as string });
            setAdding(true);
            setEditing(null);
          }}
        >
          <Plus /> Add
        </Button>
      </CardHeader>
      <CardContent className="space-y-1.5">
        {adding ? editor(null) : null}
        {categories.map((c) =>
          editing === c.id ? (
            <React.Fragment key={c.id}>{editor(c.id)}</React.Fragment>
          ) : (
            <div key={c.id} className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent/40">
              <span className="h-3 w-3 rounded" style={{ background: c.color }} />
              <span className="text-sm">{c.name}</span>
              <span className="text-xs text-muted-foreground">{c.projectCount ?? 0} projects</span>
              <div className="ml-auto flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  onClick={() => {
                    setDraft({ name: c.name, color: c.color });
                    setEditing(c.id);
                    setAdding(false);
                  }}
                  aria-label={`Edit ${c.name}`}
                >
                  <Pencil />
                </Button>
                <Button size="icon-xs" variant="ghost" onClick={() => remove(c)} aria-label={`Delete ${c.name}`}>
                  <Trash2 />
                </Button>
              </div>
            </div>
          ),
        )}
        {categories.length === 0 && !adding ? <p className="text-sm text-muted-foreground">No categories yet.</p> : null}
      </CardContent>
    </Card>
  );
}

function TagsCard({ tags }: { tags: TagDTO[] }) {
  const router = useRouter();
  const { confirm } = useApp();
  const [name, setName] = React.useState("");
  const [color, setColor] = React.useState<string>(COLOR_SWATCHES[4] as string);
  const [editing, setEditing] = React.useState<{ id: string; name: string; color: string } | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/tags", { method: "POST", body: { name, color } });
      setName("");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function saveEdit() {
    if (!editing) return;
    try {
      await api(`/api/tags/${editing.id}`, { method: "PATCH", body: { name: editing.name, color: editing.color } });
      setEditing(null);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function remove(t: TagDTO) {
    const ok = await confirm({ title: `Delete tag “${t.name}”?`, description: `It will be removed from ${t.taskCount ?? 0} task(s).`, confirmLabel: "Delete", destructive: true });
    if (!ok) return;
    try {
      await api(`/api/tags/${t.id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Tags className="h-4 w-4" /> Task tags
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={add} className="flex flex-wrap items-center gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New tag" className="h-8 w-44" maxLength={40} />
          <ColorPicker value={color} onChange={setColor} />
          <Button size="sm" type="submit" disabled={!name.trim()}>
            <Plus /> Add tag
          </Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {tags.map((t) =>
            editing?.id === t.id ? (
              <div key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
                <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="h-7 w-32" maxLength={40} />
                <ColorPicker value={editing.color} onChange={(c) => setEditing({ ...editing, color: c })} />
                <Button size="icon-xs" onClick={saveEdit} aria-label="Save tag">
                  <Check />
                </Button>
                <Button size="icon-xs" variant="ghost" onClick={() => setEditing(null)} aria-label="Cancel">
                  <X />
                </Button>
              </div>
            ) : (
              <span key={t.id} className="group inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs">
                <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />#{t.name}
                <span className="text-muted-foreground">{t.taskCount ?? 0}</span>
                <button type="button" onClick={() => setEditing({ id: t.id, name: t.name, color: t.color })} className="text-muted-foreground hover:text-foreground" aria-label={`Edit tag ${t.name}`}>
                  <Pencil className="h-3 w-3" />
                </button>
                <button type="button" onClick={() => remove(t)} className="text-muted-foreground hover:text-red-600" aria-label={`Delete tag ${t.name}`}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            ),
          )}
          {tags.length === 0 ? <p className="text-sm text-muted-foreground">No tags yet. Tags can also be created from the task drawer.</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}
