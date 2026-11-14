import type { Filter } from "@/lib/dashboard/types";
import { errorResponse } from "@/lib/errors";
import { exportDashboard } from "@/lib/services/dashboards";

/**
 * GET /api/dashboards/:id/export — the dashboard as a standalone HTML page.
 * ?filters=<JSON> applies the filters currently on screen.
 * ?print=1 shows the page and opens the print dialog (Save as PDF) instead of downloading it.
 */
export async function GET(request: Request, context: RouteContext<"/api/dashboards/[id]/export">) {
  try {
    const { id } = await context.params;
    const query = new URL(request.url).searchParams;
    let filters: Filter[] = [];
    try {
      const parsed = JSON.parse(query.get("filters") ?? "[]");
      if (Array.isArray(parsed)) filters = parsed;
    } catch {
      // An unreadable filter list is ignored: the export is simply unfiltered.
    }
    const print = query.get("print") === "1";
    const { fileName, html } = await exportDashboard(id, filters, print);
    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `${print ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
