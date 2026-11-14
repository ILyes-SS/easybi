import { errorResponse } from "@/lib/errors";
import { exportDataset } from "@/lib/services/preparation";

/** GET /api/datasets/:id/export?format=csv|xlsx&step= — download the data at one step (default: the end of the pipeline). */
export async function GET(request: Request, context: RouteContext<"/api/datasets/[id]/export">) {
  try {
    const { id } = await context.params;
    const query = new URL(request.url).searchParams;
    const format = query.get("format") === "xlsx" ? "xlsx" : "csv";
    const { fileName, content } = await exportDataset(id, format, query.get("step") ?? undefined);
    return new Response(content, {
      headers: {
        "Content-Type": format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv",
        // encodeURIComponent: file names may contain accents or spaces.
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
