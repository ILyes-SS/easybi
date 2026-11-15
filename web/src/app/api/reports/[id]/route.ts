import { findReport } from "@/lib/db/automation";
import { errorResponse, UserError } from "@/lib/errors";
import { readStoredFile } from "@/lib/storage";

/** GET /api/reports/:id — open a saved report (a standalone HTML page). */
export async function GET(_request: Request, context: RouteContext<"/api/reports/[id]">) {
  try {
    const { id } = await context.params;
    const report = await findReport(id);
    if (!report) throw new UserError("This report no longer exists.");
    return new Response(new Uint8Array(await readStoredFile(report.storageKey)), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  } catch (error) {
    return errorResponse(error);
  }
}
