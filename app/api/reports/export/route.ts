import { HttpError, withAuth } from "@/lib/api";
import { DATASETS, buildReportTables, tableToCsv, tablesToXlsx, type Dataset } from "@/lib/report-export";

export const dynamic = "force-dynamic";

/** GET /api/reports/export?format=csv|xlsx&dataset=projects|tasks|...&year=2027 */
export const GET = withAuth(async (req, { user }) => {
  const sp = new URL(req.url).searchParams;
  const format = sp.get("format") ?? "xlsx";
  const year = Number(sp.get("year") ?? user.timelineYear);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new HttpError(400, "Invalid year");
  const { tables, summary } = await buildReportTables(user, year);
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "csv") {
    const dataset = (sp.get("dataset") ?? "tasks") as Dataset;
    if (!DATASETS.includes(dataset)) throw new HttpError(400, "Unknown dataset");
    return new Response(tableToCsv(tables[dataset]), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="work-tracker-${dataset}-${year}-${stamp}.csv"`,
      },
    });
  }
  if (format === "xlsx") {
    const buf = await tablesToXlsx(tables, summary);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="work-tracker-report-${year}-${stamp}.xlsx"`,
      },
    });
  }
  throw new HttpError(400, "Unsupported format (use csv or xlsx)");
});
