import { listRefreshes } from "@/lib/db/automation";
import { errorResponse } from "@/lib/errors";
import { requireDataset } from "@/lib/services/datasets";
import { listInbox } from "@/lib/storage";

/** GET /api/datasets/:id/history — the dataset's file changes, the file it watches and the files waiting in the inbox. */
export async function GET(_request: Request, context: RouteContext<"/api/datasets/[id]/history">) {
  try {
    const { id } = await context.params;
    const dataset = await requireDataset(id);
    return Response.json({ watchFile: dataset.watchFile, inbox: await listInbox(), runs: await listRefreshes(id) });
  } catch (error) {
    return errorResponse(error);
  }
}
