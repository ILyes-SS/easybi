import { errorResponse, UserError } from "@/lib/errors";
import { watchFile } from "@/lib/services/automation";
import { moveToFolder, removeDataset } from "@/lib/services/datasets";

/**
 * PATCH /api/datasets/:id — file the dataset under a folder and/or make it watch a file of the inbox.
 * Body: { folder?, watchFile? } (null = no folder / stop watching).
 */
export async function PATCH(request: Request, context: RouteContext<"/api/datasets/[id]">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const isText = (value: unknown) => value === null || typeof value === "string";
    if (!body || (body.folder !== undefined && !isText(body.folder)) || (body.watchFile !== undefined && !isText(body.watchFile))) {
      throw new UserError("These changes are not valid.");
    }
    if (body.folder !== undefined) await moveToFolder(id, body.folder);
    if (body.watchFile !== undefined) await watchFile(id, body.watchFile);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** DELETE /api/datasets/:id — delete a dataset and its file. */
export async function DELETE(_request: Request, context: RouteContext<"/api/datasets/[id]">) {
  try {
    const { id } = await context.params;
    await removeDataset(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
