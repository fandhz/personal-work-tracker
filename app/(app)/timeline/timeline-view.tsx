"use client";

import { useRouter } from "next/navigation";
import { Gantt } from "@/components/gantt/gantt";
import type { CategoryDTO, GanttDependency, GanttProject } from "@/lib/types";

export function TimelineView({
  projects,
  dependencies,
  year,
  categories,
}: {
  projects: GanttProject[];
  dependencies: GanttDependency[];
  year: number;
  categories: CategoryDTO[];
}) {
  const router = useRouter();
  return (
    <Gantt
      key={year}
      projects={projects}
      dependencies={dependencies}
      year={year}
      categories={categories}
      storageKey="master"
      onYearChange={(y) => router.push(`/timeline?year=${y}`)}
    />
  );
}
