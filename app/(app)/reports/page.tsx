import { requirePageUser } from "@/lib/session";
import {
  loadAnalyticsData,
  monthlyStats,
  projectReport,
  quarterlyStats,
  statusDistribution,
  summarize,
  taskReport,
  yearEndReport,
} from "@/lib/analytics";
import { buildReportTables } from "@/lib/report-export";
import { ReportsView } from "@/components/reports/reports-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports & Analytics" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ year?: string; tab?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const y = Number(sp.year);
  const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : user.timelineYear;
  const [data, { tables, summary }] = await Promise.all([loadAnalyticsData(user), buildReportTables(user, year)]);

  return (
    <ReportsView
      year={year}
      initialTab={sp.tab}
      today={data.today}
      summary={summarize(data)}
      projects={projectReport(data)}
      tasks={taskReport(data)}
      statusDist={statusDistribution(data.tasks)}
      monthly={monthlyStats(data, year)}
      quarterly={quarterlyStats(data, year)}
      yearEnd={yearEndReport(data, year)}
      tables={tables}
      summaryRows={summary}
      userName={user.name}
    />
  );
}
