"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChevronsLeft,
  ChevronsRight,
  Flag,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  ListChecks,
  NotebookPen,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "../ui/misc";

export const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/timeline", label: "Master Timeline", icon: CalendarRange },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/milestones", label: "Milestones", icon: Flag },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/workload", label: "Workload", icon: Gauge },
  { href: "/reports", label: "Reports & Analytics", icon: BarChart3 },
  { href: "/notes", label: "Notes", icon: NotebookPen },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function Sidebar({
  collapsed,
  onToggle,
  mobileOpen,
  onNavigate,
  year,
}: {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onNavigate: () => void;
  year: number;
}) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <>
      {mobileOpen ? <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={onNavigate} aria-hidden /> : null}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r bg-sidebar transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          collapsed ? "lg:w-[60px]" : "lg:w-60",
          mobileOpen ? "w-60 translate-x-0" : "w-60 -translate-x-full",
        )}
        aria-label="Main navigation"
      >
        <div className={cn("flex h-14 items-center gap-2.5 border-b px-4", collapsed && "lg:justify-center lg:px-0")}>
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
              <rect x="3" y="5" width="11" height="3" rx="1.5" />
              <rect x="7" y="10.5" width="14" height="3" rx="1.5" opacity=".7" />
              <rect x="5" y="16" width="8" height="3" rx="1.5" />
            </svg>
          </div>
          <div className={cn("min-w-0 leading-tight", collapsed && "lg:hidden")}>
            <p className="truncate text-sm font-semibold">Work Timeline</p>
            <p className="text-[11px] text-muted-foreground">Personal tracker {year}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2 scrollbar-thin">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const link = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                  active && "bg-accent font-medium text-foreground",
                  collapsed && "lg:justify-center lg:px-0",
                )}
                aria-current={active ? "page" : undefined}
              >
                <item.icon className={cn("h-4 w-4 shrink-0", active && "text-primary")} />
                <span className={cn("truncate", collapsed && "lg:hidden")}>{item.label}</span>
              </Link>
            );
            return collapsed ? (
              <Tooltip key={item.href} content={item.label} side="right">
                {link}
              </Tooltip>
            ) : (
              link
            );
          })}
        </nav>
        <div className="hidden border-t p-2 lg:block">
          <button
            type="button"
            onClick={onToggle}
            className={cn(
              "flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            {!collapsed ? "Collapse" : null}
          </button>
        </div>
      </aside>
    </>
  );
}
