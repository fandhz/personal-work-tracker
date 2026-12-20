"use client";

import * as React from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { CommandPalette } from "./command-palette";
import { AppProvider, type AppData } from "../app-context";
import type { ReminderDTO } from "@/lib/types";

export function AppShell({ data, reminders, children }: { data: AppData; reminders: ReminderDTO[]; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    setCollapsed(localStorage.getItem("pwt:sidebar-collapsed") === "1");
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem("pwt:sidebar-collapsed", c ? "0" : "1");
      return !c;
    });

  return (
    <AppProvider data={data}>
      <div className="flex min-h-screen">
        <Sidebar
          collapsed={collapsed}
          onToggle={toggle}
          mobileOpen={mobileOpen}
          onNavigate={() => setMobileOpen(false)}
          year={data.user.timelineYear}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onMenu={() => setMobileOpen(true)} onSearch={() => setSearchOpen(true)} reminders={reminders} />
          <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </AppProvider>
  );
}
