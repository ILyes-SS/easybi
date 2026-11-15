import { errorResponse, UserError } from "@/lib/errors";
import { replaceFile } from "@/lib/services/automation";

/** POST /api/datasets/:id/file — give the dataset a new version of its file (form field "file"). Its pipeline runs again on it. */
export async function POST(request: Request, context: RouteContext<"/api/datasets/[id]/file">) {
  try {
    const { id } = await context.params;
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new UserError("No file was received.");
    if (file.size > 50 * 1024 * 1024) throw new UserError("This file is larger than the 50 MB limit.");
    return Response.json(await replaceFile(id, new Uint8Array(await file.arrayBuffer()), file.name, "uploaded by hand"));
  } catch (error) {
    return errorResponse(error);
  }
}
