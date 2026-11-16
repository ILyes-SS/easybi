import { errorResponse, UserError } from "@/lib/errors";
import { uploadToFileNode } from "@/lib/services/preparation";

/** POST /api/datasets/:id/uploads — put a file in a file node. Form fields: "file", "stepId". */
export async function POST(request: Request, context: RouteContext<"/api/datasets/[id]/uploads">) {
  try {
    const { id } = await context.params;
    const form = await request.formData();
    const file = form.get("file");
    const stepId = form.get("stepId");
    if (!(file instanceof File) || typeof stepId !== "string") throw new UserError("No file was received.");
    await uploadToFileNode(id, stepId, file);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
