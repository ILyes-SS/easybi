import { errorResponse } from "@/lib/errors";
import { exportDataset } from "@/lib/services/preparation";

/** GET /api/datasets/:id/export?format=csv|xlsx — download the prepared data. */
export async function GET(request: Request, context: RouteContext<"/api/datasets/[id]/export">) {
  try {
    const { id } = await context.params;
    const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
    const { fileName, content } = await exportDataset(id, format);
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
