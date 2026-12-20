"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  AlarmClock,
  Bell,
  Flag,
  FolderPlus,
  ListPlus,
  LogOut,
  Menu,
  Monitor,
  Moon,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { Button } from "../ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { useApp } from "../app-context";
import type { ReminderDTO } from "@/lib/types";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function Topbar({ onMenu, onSearch, reminders }: { onMenu: () => void; onSearch: () => void; reminders: ReminderDTO[] }) {
  const { user, newProject, newTask, newMilestone, openTask, today } = useApp();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    toast.success("Signed out");
    router.replace("/login");
    router.refresh();
  }

  const overdue = reminders.filter((r) => r.kind === "overdue").length;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur sm:px-5">
      <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu />
      </Button>
      <button
        type="button"
        onClick={onSearch}
        className="flex h-8 w-full max-w-sm items-center gap-2 rounded-md border bg-muted/40 px-2.5 text-sm text-muted-foreground transition hover:bg-muted"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1 truncate text-left">Search projects, tasks, notes…</span>
        <kbd className="hidden rounded border bg-background px-1.5 text-[10px] font-medium sm:inline">Ctrl K</kbd>
      </button>
      <div className="ml-auto flex items-center gap-1">
        <span className="mr-2 hidden text-xs text-muted-foreground md:inline" title={user.timezone}>
          Today · {formatDate(today, "long")}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm">
              <Plus /> <span className="hidden sm:inline">New</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-48">
            <DropdownMenuItem onSelect={() => newProject()}>
              <FolderPlus /> Project
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => newTask({ openAfterCreate: true })}>
              <ListPlus /> Task
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => newMilestone()}>
              <Flag /> Milestone
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push("/notes?new=1")}>
              <NotebookPen /> Note
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="relative" aria-label={`Reminders (${reminders.length})`}>
              <Bell />
              {reminders.length ? (
                <span
                  className={cn(
                    "absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white",
                    overdue ? "bg-red-500" : "bg-primary",
                  )}
                >
                  {reminders.length > 99 ? "99+" : reminders.length}
                </span>
              ) : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0">
            <div className="border-b px-3 py-2">
              <p className="text-sm font-semibold">Deadline reminders</p>
              <p className="text-[11px] text-muted-foreground">Overdue tasks and deadlines inside their reminder window</p>
            </div>
            {reminders.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">Nothing needs attention. 🎉</p>
            ) : (
              <ul className="max-h-80 overflow-y-auto py-1 scrollbar-thin">
                {reminders.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => openTask(r.id)} className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-accent">
                      <AlarmClock
                        className={cn(
                          "mt-0.5 h-4 w-4 shrink-0",
                          r.kind === "overdue" ? "text-red-500" : r.kind === "due-today" ? "text-amber-500" : "text-primary",
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{r.name}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {r.projectName} · {formatDate(r.dueDate)} ·{" "}
                          {r.kind === "overdue" ? `${-r.daysLeft}d overdue` : r.kind === "due-today" ? "due today" : `in ${r.daysLeft}d`}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PopoverContent>
        </Popover>

        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Toggle theme"
          onClick={() => setTheme(theme === "dark" ? "light" : theme === "light" ? "system" : "dark")}
          title={mounted ? `Theme: ${theme}` : "Theme"}
        >
          {!mounted ? <Sun /> : theme === "dark" ? <Moon /> : theme === "light" ? <Sun /> : <Monitor />}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-1 ring-primary/20"
              aria-label="Account menu"
            >
              {user.name.slice(0, 1).toUpperCase()}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <DropdownMenuLabel>
              <span className="block text-sm font-medium text-foreground">{user.name}</span>
              <span className="block truncate font-normal">{user.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <Settings /> Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={logout}>
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
